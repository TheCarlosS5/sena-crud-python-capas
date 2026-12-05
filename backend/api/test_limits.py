import json
from concurrent.futures import ThreadPoolExecutor

from django.http import HttpResponse
from django.test import RequestFactory, SimpleTestCase, override_settings
from rest_framework.test import APITestCase

from .limits import ApiLimitsMiddleware, ApiRateLimiter
from .tests import APRENDICES, PROGRAMA, PROGRAMAS

TEST_LIMITS = {
    "window_seconds": 60,
    "reads_per_client": 2,
    "writes_per_client": 1,
    "reads_global": 3,
    "writes_global": 2,
    "health_per_client": 1,
    "health_global": 2,
    "max_in_flight": 1,
}


class ApiRateLimiterTest(SimpleTestCase):
    def test_reinicio_de_la_ventana_y_redondeo_de_la_espera(self):
        now = [0]
        limiter = ApiRateLimiter(TEST_LIMITS, clock=lambda: now[0])
        self.assertEqual(limiter.retry_after("a", "writes"), 0)
        self.assertEqual(limiter.retry_after("a", "writes"), 60)
        now[0] = 59.5
        self.assertEqual(limiter.retry_after("a", "writes"), 1)
        now[0] = 60
        self.assertEqual(limiter.retry_after("a", "writes"), 0)

    def test_escrituras_simultaneas_respetan_la_cuota(self):
        limiter = ApiRateLimiter({**TEST_LIMITS, "writes_per_client": 5, "writes_global": 10})
        with ThreadPoolExecutor(max_workers=8) as pool:
            resultados = list(pool.map(lambda _: limiter.retry_after("a", "writes"), range(32)))
        self.assertEqual(resultados.count(0), 5)


@override_settings(API_LIMITS=TEST_LIMITS, DATA_UPLOAD_MAX_MEMORY_SIZE=512)
class ApiLimitsEndpointsTest(APITestCase):
    def test_rechaza_falta_de_cupo_y_libera_tras_un_error(self):
        factory = RequestFactory()

        def downstream(request):
            if request.path_info == APRENDICES:
                raise RuntimeError("Prueba")
            return HttpResponse("ok")

        middleware = ApiLimitsMiddleware(downstream)
        self.assertTrue(middleware.active.acquire(blocking=False))
        try:
            respuesta = middleware(factory.get(PROGRAMAS, REMOTE_ADDR="192.0.2.10"))
            self.assertEqual(respuesta.status_code, 503)
            self.assertEqual(respuesta["Retry-After"], "1")
            self.assertEqual(middleware(factory.get("/health")).status_code, 200)
        finally:
            middleware.active.release()

        with self.assertRaises(RuntimeError):
            middleware(factory.get(APRENDICES, REMOTE_ADDR="192.0.2.11"))
        self.assertEqual(middleware(factory.get(PROGRAMAS, REMOTE_ADDR="192.0.2.12")).status_code, 200)

    def test_cuotas_por_cliente_globales_y_por_metodo(self):
        a = {"REMOTE_ADDR": "192.0.2.10"}
        b = {"REMOTE_ADDR": "192.0.2.11"}
        c = {"REMOTE_ADDR": "192.0.2.12"}
        self.assertEqual(self.client.get(PROGRAMAS, **a).status_code, 200)
        self.assertEqual(self.client.get(APRENDICES, **a).status_code, 200)
        respuesta = self.client.get(
            PROGRAMAS, **a, HTTP_X_FORWARDED_FOR="192.0.2.99", HTTP_ORIGIN="http://localhost:5501"
        )
        self.assertEqual(respuesta.status_code, 429)
        self.assertGreater(int(respuesta["Retry-After"]), 0)
        self.assertEqual(respuesta["Cache-Control"], "no-store")
        self.assertEqual(respuesta["Access-Control-Allow-Origin"], "http://localhost:5501")
        self.assertIn("retry-after", respuesta["Access-Control-Expose-Headers"].lower())
        self.assertIn("message", respuesta.json())

        self.assertEqual(self.client.get(PROGRAMAS, **b).status_code, 200)
        self.assertEqual(self.client.get(PROGRAMAS, **c).status_code, 429)
        self.assertEqual(self.client.post(PROGRAMAS, PROGRAMA, format="json", **a).status_code, 201)
        self.assertEqual(self.client.post(PROGRAMAS, {}, format="json", **a).status_code, 429)
        self.assertEqual(self.client.post(PROGRAMAS, {}, format="json", **b).status_code, 400)
        self.assertEqual(self.client.post(PROGRAMAS, {}, format="json", **c).status_code, 429)
        self.assertEqual(self.client.get("/health", **a).status_code, 200)
        self.assertEqual(self.client.get("/health", **a).status_code, 429)
        self.assertEqual(self.client.get("/health", **b).status_code, 200)
        self.assertEqual(self.client.get("/health", **c).status_code, 429)
        self.assertEqual(
            self.client.options(
                PROGRAMAS, **a, HTTP_ORIGIN="http://localhost:5501",
                HTTP_ACCESS_CONTROL_REQUEST_METHOD="POST",
            ).status_code,
            200,
        )

    def test_tamanio_del_cuerpo_en_el_limite_y_por_encima(self):
        contenido = json.dumps(PROGRAMA).encode("utf-8").ljust(512)
        rechazado = self.client.post(
            PROGRAMAS, contenido + b" ", content_type="application/json", REMOTE_ADDR="192.0.2.10"
        )
        self.assertEqual(rechazado.status_code, 413)
        self.assertIn("message", rechazado.json())
        aceptado = self.client.post(
            PROGRAMAS, contenido, content_type="application/json", REMOTE_ADDR="192.0.2.11"
        )
        self.assertEqual(aceptado.status_code, 201)

    def test_busqueda_mide_caracteres_y_rechaza_el_exceso(self):
        self.assertEqual(self.client.get(PROGRAMAS + "/buscar", {"texto": "ñ" * 200}).status_code, 200)
        respuesta = self.client.get(APRENDICES + "/buscar", {"texto": "ñ" * 201})
        self.assertEqual(respuesta.status_code, 400)
        self.assertIn("texto", respuesta.json()["fields"])
