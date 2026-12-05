import json
from datetime import timedelta
from unittest.mock import patch
from urllib.parse import urlencode

from django.db import DatabaseError, IntegrityError, OperationalError, connection, transaction
from django.utils.timezone import localdate
from rest_framework.test import APITestCase

from .models import Aprendiz, Programa
from .validation import restar_anios

APRENDICES = "/api/aprendices"
PROGRAMAS = "/api/programas"
APRENDIZ = {
    "documento": "9900000101",
    "nombres": "Lucía Elena",
    "apellidos": "Rojas Castro",
    "correo": "lucia@example.com",
    "telefono": "+573000000001",
    "fechaNacimiento": "2000-04-15",
    "ciudad": "Neiva",
}
PROGRAMA = {
    "nombre": "Análisis de Software",
    "codigo": "9101",
    "nivel": "Tecnólogo",
    "duracion": 24,
}


class ApiEndpointsTest(APITestCase):
    def crear(self, ruta, payload):
        response = self.client.post(ruta, payload, format="json")
        self.assertEqual(response.status_code, 201, response.data)
        self.assertGreater(response.data["id"], 0)
        return response.data

    def assert_error_campo(self, response, campo):
        self.assertEqual(response.status_code, 400, response.data)
        self.assertIsInstance(response.data["message"], str)
        self.assertIn(campo, response.data["fields"])

    def test_salud_y_fallo_de_base_sin_detalles_internos(self):
        response = self.client.get("/health")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["status"], "UP")
        with patch("api.views.connection.cursor", side_effect=DatabaseError("detalle privado")):
            with self.assertLogs("api.views", level="ERROR"):
                response = self.client.get("/health")
        self.assertEqual(response.status_code, 500)
        self.assertEqual(response.data["status"], "DOWN")
        self.assertNotIn("detalle privado", response.data["message"])

    def test_crud_aprendiz_y_busqueda_por_nombre_completo(self):
        item = self.crear(
            APRENDICES, {**APRENDIZ, "nombres": "  Luci\u0301a Elena  ", "id": 999999}
        )
        self.assertNotEqual(item["id"], 999999)
        self.assertEqual(item["nombres"], "Lucía Elena")
        self.assertEqual(item["estado"], "Activo")
        ruta = f"{APRENDICES}/{item['id']}"
        self.assertEqual(self.client.get(APRENDICES).data, [item])
        self.assertEqual(self.client.get(ruta).data, item)
        for texto in ("  LUCÍA ELENA ROJAS  ", "LUCI\u0301A ELENA", "9900000101", ""):
            with self.subTest(texto=texto):
                self.assertEqual(self.client.get(f"{APRENDICES}/buscar", {"texto": texto}).data, [item])

        response = self.client.put(ruta, {**APRENDIZ, "estado": "Inactivo"}, format="json")
        self.assertEqual(response.status_code, 200, response.data)
        response = self.client.patch(ruta, {"ciudad": "Armenia"}, format="json")
        self.assertEqual(response.data["estado"], "Inactivo")
        self.assertEqual(response.data["ciudad"], "Armenia")
        self.assertEqual(response.data["documento"], APRENDIZ["documento"])
        self.assertEqual(self.client.delete(ruta).status_code, 200)
        self.assertEqual(self.client.get(ruta).status_code, 404)

    def test_crud_programa_y_busqueda_literal(self):
        item = self.crear(PROGRAMAS, {**PROGRAMA, "nombre": "Software 100%", "estado": False})
        ruta = f"{PROGRAMAS}/{item['id']}"
        self.assertEqual(self.client.get(PROGRAMAS).data, [item])
        self.assertEqual(self.client.get(ruta).data, item)
        for texto, esperado in ((" % ", [item]), ("_", []), ("9101", [item]), ("TECNÓLOGO", [item])):
            with self.subTest(texto=texto):
                self.assertEqual(self.client.get(f"{PROGRAMAS}/buscar", {"texto": texto}).data, esperado)

        response = self.client.patch(ruta, {"duracion": 48}, format="json")
        self.assertEqual(response.status_code, 200, response.data)
        self.assertEqual(response.data["duracion"], 48)
        self.assertIs(response.data["estado"], False)
        response = self.client.put(ruta, {**PROGRAMA, "duracion": 1}, format="json")
        self.assertEqual(response.status_code, 200, response.data)
        self.assertEqual(response.data["duracion"], 1)
        self.assertIs(response.data["estado"], False)
        self.assertEqual(self.client.delete(ruta).status_code, 200)
        self.assertEqual(self.client.delete(ruta).status_code, 404)
        self.assertIs(self.crear(PROGRAMAS, PROGRAMA)["estado"], True)

    def test_valida_campos_de_aprendiz(self):
        casos = [
            ("documento", "00000"), ("documento", 9900000101), ("documento", "1234"),
            ("nombres", " "), ("nombres", "Ana2"), ("nombres", "A" * 61),
            ("apellidos", "Rojas\u200b"), ("correo", "lucia@localhost"),
            ("correo", "a" * 65 + "@example.com"), ("correo", '"lucia"@example.com'), ("correo", "lucia..rojas@example.com"),
            ("telefono", "+0000000"), ("telefono", "300-1234567"),
            ("ciudad", "1Neiva"), ("ciudad", "Neiva\u0000"),
            ("fechaNacimiento", "2001-02-29"), ("fechaNacimiento", "2000-4-15"),
            ("fechaNacimiento", [2000, 4, 15]), ("estado", "Suspendido"),
        ]
        for campo, value in casos:
            with self.subTest(campo=campo, value=value):
                self.assert_error_campo(
                    self.client.post(APRENDICES, {**APRENDIZ, campo: value}, format="json"), campo
                )
        self.assertFalse(Aprendiz.objects.exists())

    def test_fecha_de_nacimiento_en_limites_de_edad(self):
        hoy = localdate()
        minimo = restar_anios(hoy, 121) + timedelta(days=1)
        maximo = restar_anios(hoy, 14)
        for fecha in (minimo - timedelta(days=1), maximo + timedelta(days=1), hoy + timedelta(days=1)):
            with self.subTest(fecha=fecha):
                response = self.client.post(
                    APRENDICES, {**APRENDIZ, "fechaNacimiento": str(fecha)}, format="json"
                )
                self.assert_error_campo(response, "fechaNacimiento")
        item = self.crear(APRENDICES, {**APRENDIZ, "fechaNacimiento": str(minimo)})
        response = self.client.patch(
            f"{APRENDICES}/{item['id']}", {"fechaNacimiento": str(maximo)}, format="json"
        )
        self.assertEqual(response.status_code, 200, response.data)
        self.assertEqual(response.data["fechaNacimiento"], str(maximo))

    def test_valida_campos_de_programa(self):
        casos = [
            ("nombre", "   "), ("nombre", "_Software"), ("nombre", "X" * 121),
            ("codigo", "1"), ("codigo", "99X"), ("nivel", "Profesional"),
            ("duracion", 0), ("duracion", 49), ("duracion", 1.0), ("duracion", "12"),
            ("duracion", True), ("duracion", 10**30), ("estado", "false"), ("estado", 0),
        ]
        for campo, value in casos:
            with self.subTest(campo=campo, value=value):
                response = self.client.post(PROGRAMAS, {**PROGRAMA, campo: value}, format="json")
                self.assert_error_campo(response, campo)
        self.assertFalse(Programa.objects.exists())

    def test_put_incompleto_y_patch_invalido_no_cambian_el_registro(self):
        for ruta, payload, campo in ((APRENDICES, APRENDIZ, "nombres"), (PROGRAMAS, PROGRAMA, "nombre")):
            with self.subTest(ruta=ruta):
                item = self.crear(ruta, payload)
                detalle = f"{ruta}/{item['id']}"
                self.assert_error_campo(self.client.put(detalle, {}, format="json"), campo)
                self.assert_error_campo(self.client.patch(detalle, {campo: None}, format="json"), campo)
                self.assert_error_campo(self.client.patch(detalle, {"estado": None}, format="json"), "estado")
                self.assertEqual(self.client.get(detalle).data, item)

    def test_duplicados_en_altas_y_ediciones(self):
        item = self.crear(APRENDICES, APRENDIZ)
        self.assert_error_campo(
            self.client.post(APRENDICES, {**APRENDIZ, "correo": "otro@example.com"}, format="json"),
            "documento",
        )
        self.assert_error_campo(
            self.client.post(
                APRENDICES, {**APRENDIZ, "documento": "9900000102", "correo": "LUCIA@EXAMPLE.COM"},
                format="json",
            ),
            "correo",
        )
        otro = self.crear(APRENDICES, {**APRENDIZ, "documento": "9900000102", "correo": "otro@example.com"})
        self.assert_error_campo(
            self.client.patch(f"{APRENDICES}/{otro['id']}", {"correo": APRENDIZ["correo"]}, format="json"),
            "correo",
        )
        response = self.client.put(f"{APRENDICES}/{item['id']}", APRENDIZ, format="json")
        self.assertEqual(response.status_code, 200, response.data)

        programa = self.crear(PROGRAMAS, PROGRAMA)
        self.assert_error_campo(self.client.post(PROGRAMAS, PROGRAMA, format="json"), "codigo")
        otro = self.crear(PROGRAMAS, {**PROGRAMA, "codigo": "9102"})
        self.assert_error_campo(
            self.client.patch(f"{PROGRAMAS}/{otro['id']}", {"codigo": programa["codigo"]}, format="json"),
            "codigo",
        )

    def test_postgres_rechaza_correo_con_distinto_uso_de_mayusculas(self):
        item = self.crear(APRENDICES, APRENDIZ)
        with self.assertRaises(IntegrityError), transaction.atomic():
            aprendiz = Aprendiz.objects.get(pk=item["id"])
            aprendiz.pk = None
            aprendiz.documento = "9900000199"
            aprendiz.correo = aprendiz.correo.upper()
            aprendiz.save(force_insert=True)
        self.assertEqual(Aprendiz.objects.count(), 1)

    def test_patch_conserva_un_dato_previo_fuera_de_los_limites_nuevos(self):
        programa = Programa.objects.create(**{**PROGRAMA, "duracion": 60})
        response = self.client.patch(f"{PROGRAMAS}/{programa.id}", {"estado": False}, format="json")
        self.assertEqual(response.status_code, 200, response.data)
        self.assertEqual(response.data["duracion"], 60)

    def test_rechaza_claves_duplicadas(self):
        for ruta, payload, campo in ((PROGRAMAS, PROGRAMA, "nombre"), (APRENDICES, APRENDIZ, "nombres")):
            with self.subTest(ruta=ruta):
                cuerpo = json.dumps(payload)[:-1] + f', "{campo}": "Valor repetido"' + "}"
                response = self.client.post(ruta, cuerpo, content_type="application/json")
                self.assertEqual(response.status_code, 400, response.data)
                self.assertIsInstance(response.data["message"], str)
                self.assertEqual(self.client.get(ruta).data, [])

    def test_rechaza_campos_desconocidos_sin_cambiar_el_registro(self):
        for ruta, payload, campo, cambio in (
            (PROGRAMAS, PROGRAMA, "duracion", 12),
            (APRENDICES, APRENDIZ, "ciudad", "Bogotá"),
        ):
            with self.subTest(ruta=ruta):
                creado = self.crear(ruta, payload)
                detalle = f"{ruta}/{creado['id']}"
                response = self.client.patch(detalle, {campo: cambio, "campoInexistente": "x"}, format="json")
                self.assert_error_campo(response, "campoInexistente")
                self.assertEqual(self.client.get(detalle).data, creado)

    def test_conserva_la_entrada_de_formularios_http(self):
        response = self.client.post(
            PROGRAMAS,
            urlencode({**PROGRAMA, "estado": "false"}),
            content_type="application/x-www-form-urlencoded",
        )
        self.assertEqual(response.status_code, 201, response.data)
        self.assertIs(response.data["estado"], False)
        self.assertEqual(response.data["nombre"], PROGRAMA["nombre"])

    def test_errores_de_ruta_metodo_y_json(self):
        for ruta in (APRENDICES, PROGRAMAS):
            for identificador in ("texto", "0", "-1", "9223372036854775808"):
                with self.subTest(ruta=ruta, identificador=identificador):
                    self.assertEqual(self.client.get(f"{ruta}/{identificador}").status_code, 400)
            self.assertEqual(self.client.get(f"{ruta}/9223372036854775807").status_code, 404)
            for payload in ("{", "[]", "null", "{} {}"):
                response = self.client.post(ruta, payload, content_type="application/json")
                self.assertEqual(response.status_code, 400, response.data)
                self.assertIn("message", response.data)
            response = self.client.post(ruta, "texto", content_type="text/plain")
            self.assertEqual(response.status_code, 415)
            response = self.client.delete(ruta)
            self.assertEqual(response.status_code, 405)
            self.assertIn("GET", response["Allow"])

    def test_postgres_tiene_limites_y_la_api_devuelve_503_si_falla(self):
        with connection.cursor() as cursor:
            cursor.execute("SHOW statement_timeout")
            self.assertEqual(cursor.fetchone()[0], "5s")
            cursor.execute("SHOW lock_timeout")
            self.assertEqual(cursor.fetchone()[0], "2s")

        with patch("api.views.Programa.objects.all", side_effect=OperationalError("detalle privado")):
            respuesta = self.client.get(PROGRAMAS)
        self.assertEqual(respuesta.status_code, 503)
        self.assertEqual(respuesta["Retry-After"], "1")
        self.assertNotIn("detalle privado", respuesta.data["message"])

    def test_pagina_listados_y_busquedas_con_limites_estrictos(self):
        Programa.objects.bulk_create([
            Programa(**{**PROGRAMA, "nombre": "Programa de prueba", "codigo": str(1000 + i)})
            for i in range(1, 103)
        ])
        Aprendiz.objects.bulk_create([
            Aprendiz(
                documento=str(99000 + i), nombres="Lucía", apellidos="Prueba",
                correo=f"persona{i}@example.com", telefono="3000000001",
                fecha_nacimiento=APRENDIZ["fechaNacimiento"], ciudad="Neiva",
            )
            for i in range(1, 103)
        ])
        for ruta in (APRENDICES, PROGRAMAS):
            with self.subTest(ruta=ruta):
                primera = self.client.get(ruta, HTTP_ORIGIN="http://localhost:5501")
                self.assertEqual(len(primera.data), 100)
                siguiente = primera["X-Siguiente-Id"]
                self.assertEqual(siguiente, str(primera.data[-1]["id"]))
                self.assertIn("x-siguiente-id", primera["Access-Control-Expose-Headers"].lower())
                segunda = self.client.get(ruta, {"despuesDe": siguiente})
                self.assertEqual(len(segunda.data), 2)
                self.assertGreater(segunda.data[0]["id"], int(siguiente))
                self.assertNotIn("X-Siguiente-Id", segunda)

                buscar = self.client.get(ruta + "/buscar", {
                    "texto": "prueba", "limite": "1", "despuesDe": siguiente,
                })
                self.assertEqual(len(buscar.data), 1)
                self.assertEqual(buscar.data[0]["id"], segunda.data[0]["id"])
                self.assertEqual(buscar["X-Siguiente-Id"], str(buscar.data[0]["id"]))
                self.assert_error_campo(self.client.get(ruta, {"limite": "101"}), "limite")
                self.assert_error_campo(self.client.get(ruta, {"despuesDe": "-1"}), "despuesDe")

    def test_cors_para_el_frontend_local(self):
        response = self.client.options(
            PROGRAMAS,
            HTTP_ORIGIN="http://127.0.0.1:5501",
            HTTP_ACCESS_CONTROL_REQUEST_METHOD="PATCH",
        )
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response["Access-Control-Allow-Origin"], "http://127.0.0.1:5501")
