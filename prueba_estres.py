"""Prueba HTTP de carga para una instancia local del CRUD con datos descartables."""

import argparse
import json
from collections import Counter
from concurrent.futures import ThreadPoolExecutor
from http.client import HTTPConnection
from math import ceil
from secrets import randbelow
from threading import Lock, local
from time import perf_counter
from urllib.parse import urlencode

APRENDICES = "/api/aprendices"
PROGRAMAS = "/api/programas"


def verificar(condicion, mensaje):
    if not condicion:
        raise RuntimeError(mensaje)


class PruebaHTTP:
    def __init__(self, puerto):
        self.puerto = puerto
        self.lock = Lock()
        self.hilo = local()
        self.conexiones = []
        self.creados = set()
        self.estados = Counter()
        self.latencias = []

    def conexion(self):
        if not hasattr(self.hilo, "conexion"):
            self.hilo.conexion = HTTPConnection("127.0.0.1", self.puerto, timeout=15)
            with self.lock:
                self.conexiones.append(self.hilo.conexion)
        return self.hilo.conexion

    def solicitar(self, metodo, ruta, payload=None, *, esperado):
        conexion = self.conexion()
        cuerpo = None if payload is None else json.dumps(payload, ensure_ascii=False).encode("utf-8")
        headers = {"Accept": "application/json"}
        if cuerpo is not None:
            headers["Content-Type"] = "application/json; charset=utf-8"

        inicio = perf_counter()
        codigo = "transporte"
        try:
            conexion.request(metodo, ruta, body=cuerpo, headers=headers)
            respuesta = conexion.getresponse()
            codigo = respuesta.status
            contenido = respuesta.read()
            datos = json.loads(contenido)
            with self.lock:
                if metodo == "POST" and codigo == 201:
                    self.creados.add(f"{ruta}/{datos['id']}")
                elif metodo == "DELETE" and codigo in (200, 404):
                    self.creados.discard(ruta)
            verificar(codigo in esperado, f"{metodo} {ruta} devolvió HTTP {codigo}, se esperaba {esperado}")
            return codigo, datos
        except Exception:
            conexion.close()
            raise
        finally:
            with self.lock:
                self.estados[codigo] += 1
                self.latencias.append((perf_counter() - inicio) * 1000)

    def limpiar(self):
        for ruta in sorted(self.creados.copy()):
            try:
                self.solicitar("DELETE", ruta, esperado=(200, 404))
            except Exception as exc:
                print(f"Error al limpiar {ruta}: {exc}")

    def cerrar(self):
        for conexion in self.conexiones:
            conexion.close()

    def resumir(self, segundos):
        tiempos = sorted(self.latencias)
        if tiempos:
            def percentil(p):
                return tiempos[ceil(len(tiempos) * p) - 1]

            print(
                f"{len(tiempos)} solicitudes en {segundos:.2f} s "
                f"({len(tiempos) / segundos:.1f} solicitudes/s), "
                f"p50={percentil(0.50):.1f} ms, p95={percentil(0.95):.1f} ms, "
                f"p99={percentil(0.99):.1f} ms"
            )
        print("Resultados HTTP:", dict(self.estados))


def datos(numero, recurso):
    if recurso == APRENDICES:
        return {
            "documento": str(numero), "nombres": "Lucía Elena", "apellidos": "Rojas Castro",
            "correo": f"aprendiz{numero}@example.com", "telefono": "+573000000001",
            "fechaNacimiento": "2000-04-15", "ciudad": "Neiva", "estado": "Inactivo",
        }
    return {
        "nombre": "Programa de prueba", "codigo": str(numero), "nivel": "Tecnólogo",
        "duracion": 24, "estado": False,
    }


def ciclo(api, numero):
    solicit = api.solicitar
    recurso = APRENDICES if numero % 2 else PROGRAMAS
    payload = datos(numero, recurso)
    _, creado = solicit("POST", recurso, payload, esperado=(201,))
    identificador = creado["id"]
    ruta = f"{recurso}/{identificador}"
    _, detalle = solicit("GET", ruta, esperado=(200,))
    verificar(all(detalle.get(campo) == valor for campo, valor in payload.items()), f"Detalle distinto en {ruta}")

    consulta = urlencode({"texto": str(numero)})
    _, encontrados = solicit("GET", f"{recurso}/buscar?{consulta}", esperado=(200,))
    verificar([item["id"] for item in encontrados] == [identificador], f"Búsqueda incorrecta en {recurso}")

    campo, cambio, invalido = ("ciudad", "Bogotá", "") if recurso == APRENDICES else ("duracion", 48, 49)
    _, actualizado = solicit("PUT", ruta, {**payload, campo: cambio}, esperado=(200,))
    verificar(actualizado[campo] == cambio, f"PUT no guardó el cambio en {ruta}")
    _, error = solicit("PATCH", ruta, {campo: invalido}, esperado=(400,))
    verificar(campo in error.get("fields", {}), f"El error omitió {campo} en {ruta}")
    _, parcial = solicit("PATCH", ruta, {campo: payload[campo]}, esperado=(200,))
    verificar(
        parcial[campo] == payload[campo] and parcial["estado"] == payload["estado"],
        f"PATCH cambió incorrectamente el registro {ruta}",
    )
    solicit("DELETE", ruta, esperado=(200,))
    solicit("GET", ruta, esperado=(404,))


def probar_duplicados(api, pool, base, intentos):
    for indice, (recurso, campo) in enumerate((
        (PROGRAMAS, "codigo"), (APRENDICES, "documento"), (APRENDICES, "correo"),
    )):
        numero = base + indice * 100
        repetido = datos(numero, recurso)[campo]
        solicitudes = []
        for intento in range(intentos):
            payload = datos(numero + intento, recurso)
            payload[campo] = repetido.upper() if campo == "correo" and intento % 2 else repetido
            solicitudes.append(pool.submit(api.solicitar, "POST", recurso, payload, esperado=(201, 400)))

        respuestas = [tarea.result() for tarea in solicitudes]
        creados = [item for codigo, item in respuestas if codigo == 201]
        verificar(len(creados) == 1, f"La colisión de {campo} creó {len(creados)} registros")
        print(f"Colisión de {campo}: 1 alta y {intentos - 1} rechazos esperados.")


def probar_patch_concurrente(api, pool, numero):
    _, creado = api.solicitar("POST", PROGRAMAS, datos(numero, PROGRAMAS), esperado=(201,))
    ruta = f"{PROGRAMAS}/{creado['id']}"
    cambios = {"nombre": "Programa editado", "duracion": 48}
    tareas = [
        pool.submit(api.solicitar, "PATCH", ruta, {campo: valor}, esperado=(200,))
        for campo, valor in cambios.items()
    ]
    for tarea in tareas:
        tarea.result()
    _, detalle = api.solicitar("GET", ruta, esperado=(200,))
    verificar(all(detalle[campo] == valor for campo, valor in cambios.items()), "Se perdió un cambio concurrente")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--puerto", type=int, required=True)
    parser.add_argument("--ciclos", type=int, default=500)
    parser.add_argument("--trabajadores", type=int, default=24)
    args = parser.parse_args()
    if not 1 <= args.puerto <= 65535:
        parser.error("Usa un puerto entre 1 y 65535.")
    if not 1 <= args.ciclos <= 5000 or not 1 <= args.trabajadores <= 64:
        parser.error("Usa 1–5000 ciclos y 1–64 trabajadores.")

    api = PruebaHTTP(args.puerto)
    base = (10000000 + randbelow(90000000)) * 10000
    errores = []
    inicio = perf_counter()
    try:
        _, salud = api.solicitar("GET", "/health", esperado=(200,))
        verificar(salud.get("status") == "UP", "La API no reportó una conexión sana.")
        with ThreadPoolExecutor(max_workers=args.trabajadores) as pool:
            tareas = [pool.submit(ciclo, api, base + i) for i in range(args.ciclos)]
            for tarea in tareas:
                try:
                    tarea.result()
                except Exception as exc:
                    errores.append(str(exc))
            probar_duplicados(api, pool, base + 6000, args.trabajadores)
            probar_patch_concurrente(api, pool, base + 6900)
        api.solicitar("GET", "/health", esperado=(200,))
    except Exception as exc:
        errores.append(str(exc))
    finally:
        api.limpiar()
        api.cerrar()

    api.resumir(perf_counter() - inicio)
    if api.creados:
        errores.append(f"Quedaron {len(api.creados)} registros de la prueba pendientes de limpiar.")
    for error in errores[:10]:
        print(error)
    print(f"{args.ciclos} ciclos programados, {len(errores)} fallos.")
    return int(bool(errores))


if __name__ == "__main__":
    raise SystemExit(main())
