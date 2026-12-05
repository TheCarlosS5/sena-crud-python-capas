from datetime import date
from django.test import TestCase
from rest_framework import status
from rest_framework.test import APIClient
from .models import Aprendiz, Programa


class ApiEndpointsTest(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.programa = Programa.objects.create(
            nombre="Análisis y Desarrollo de Software",
            codigo="1001",
            nivel="Tecnólogo",
            duracion=24,
            estado=True,
        )
        self.aprendiz = Aprendiz.objects.create(
            documento="1079178510",
            nombres="Carlos Stiven",
            apellidos="Gutierrez Ramirez",
            correo="carlos@sena.edu.co",
            telefono="3502931654",
            fecha_nacimiento=date(2009, 1, 8),
            ciudad="Neiva",
            estado="Activo",
        )

    def test_health_returns_up(self):
        res = self.client.get("/health")
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertEqual(res.json()["status"], "UP")

    def test_crud_and_search_aprendiz(self):
        create_res = self.client.post(
            "/api/aprendices",
            {
                "documento": "1085432198",
                "nombres": "Mateo",
                "apellidos": "Rojas Castro",
                "correo": "mateo.rojas@sena.edu.co",
                "telefono": "3158765432",
                "fechaNacimiento": "2004-04-15",
                "ciudad": "Florencia",
                "estado": "Activo",
            },
            format="json",
        )
        self.assertEqual(create_res.status_code, status.HTTP_201_CREATED)
        created_id = create_res.json()["id"]

        search_res = self.client.get("/api/aprendices/buscar?texto=Mateo")
        self.assertEqual(search_res.status_code, status.HTTP_200_OK)
        self.assertEqual(len(search_res.json()), 1)

        update_res = self.client.put(
            f"/api/aprendices/{created_id}",
            {
                "documento": "1085432198",
                "nombres": "Mateo",
                "apellidos": "Rojas Castro",
                "correo": "mateo.rojas@sena.edu.co",
                "telefono": "3209876543",
                "fechaNacimiento": "2004-04-15",
                "ciudad": "Armenia",
                "estado": "Activo",
            },
            format="json",
        )
        self.assertEqual(update_res.status_code, status.HTTP_200_OK)
        self.assertEqual(update_res.json()["ciudad"], "Armenia")

        not_found_res = self.client.get("/api/aprendices/999999")
        self.assertEqual(not_found_res.status_code, status.HTTP_404_NOT_FOUND)

        delete_res = self.client.delete(f"/api/aprendices/{created_id}")
        self.assertEqual(delete_res.status_code, status.HTTP_200_OK)
