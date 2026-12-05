"""Comprueba el contrato del punto de entrada en una instancia local de evaluación."""

import argparse
import json
from http.client import HTTPConnection
from time import sleep


def fetch(port, method, path, body=None):
    connection = HTTPConnection("127.0.0.1", port, timeout=7)
    headers = {"Accept": "application/json"}
    if body is not None:
        headers["Content-Type"] = "application/json"

    try:
        connection.request(method, path, body, headers)
        response = connection.getresponse()
        return response.status, response.getheader("Retry-After"), response.read()
    finally:
        connection.close()


def verify(condition, message):
    if not condition:
        raise RuntimeError(message)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--puerto", type=int, required=True, help="Puerto local del modo protegido.")
    args = parser.parse_args()
    port = args.puerto
    if not 1 <= port <= 65535:
        parser.error("El puerto debe estar entre 1 y 65535.")

    status, _, _ = fetch(port, "GET", "/")
    verify(status == 200, f"El cliente web devolvió HTTP {status}.")
    status, _, body = fetch(port, "GET", "/js/api/origen.js")
    verify(status == 200 and b'API_ORIGIN = "";' in body, "El cliente no usa el mismo origen.")
    status, _, body = fetch(port, "GET", "/health")
    verify(status == 200 and json.loads(body)["status"] == "UP", "La API no reportó UP.")

    status, _, body = fetch(port, "POST", "/api/programas", b" " * (16 * 1024 + 1))
    verify(status == 413 and "16 KiB" in json.loads(body)["message"], "El gateway no devolvió el 413 esperado.")

    # Ocho intentos como máximo. El objeto vacío no crea registros.
    for _ in range(8):
        status, retry_after, body = fetch(port, "POST", "/api/programas", b"{}")
        if status == 429:
            verify(retry_after == "1", "El 429 del gateway debe indicar Retry-After: 1.")
            verify("entrada HTTP" in json.loads(body)["message"], "El 429 debe provenir del gateway.")
            break
        verify(status == 400, f"La solicitud inválida devolvió HTTP {status}.")
    else:
        raise RuntimeError("No se observó el 429 en la comprobación local.")

    sleep(1.1)
    status, _, body = fetch(port, "GET", "/health")
    verify(status == 200 and json.loads(body)["status"] == "UP", "La API no respondió tras el rechazo.")
    status, _, _ = fetch(port, "POST", "/api/programas", b"{}")
    verify(status == 400, f"La cuota de escrituras sigue bloqueada con HTTP {status}.")
    print("Modo protegido verificado. Cliente, salud, 413 y 429 con Retry-After correctos.")


if __name__ == "__main__":
    main()
