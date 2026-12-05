import logging
import re
from datetime import datetime, timezone
from django.db import DatabaseError, connection, transaction
from django.db.models import Q, Value
from django.db.models.functions import Concat
from django.shortcuts import get_object_or_404
from rest_framework import status
from rest_framework.decorators import api_view
from rest_framework.exceptions import ValidationError
from rest_framework.response import Response
from .models import Aprendiz, Programa
from .serializers import AprendizSerializer, ProgramaSerializer
from .validation import normalizar_texto

logger = logging.getLogger(__name__)
MAX_SEARCH_CHARS = 200


def obtener_id(pk):
    if not re.fullmatch(r"[0-9]{1,19}", pk) or not 0 < int(pk) <= 2**63 - 1:
        raise ValidationError("El identificador enviado en la URL no es válido.")
    return int(pk)


def texto_busqueda(request):
    texto = normalizar_texto(request.query_params.get("texto", ""))
    if len(texto) > MAX_SEARCH_CHARS:
        raise ValidationError({"texto": f"La búsqueda admite hasta {MAX_SEARCH_CHARS} caracteres."})
    return texto


@api_view(["GET"])
def health_check(request):
    """Verifica que el backend y PostgreSQL estén respondiendo."""
    timestamp = datetime.now(timezone.utc).isoformat()
    try:
        with connection.cursor() as cursor:
            cursor.execute("SELECT 1")
            cursor.fetchone()
        return Response(
            {
                "status": "UP",
                "servicio": "Backend Django REST - Gestión Académica SENA",
                "baseDeDatos": "PostgreSQL conectado",
                "timestamp": timestamp,
            }
        )
    except DatabaseError:
        logger.exception("La verificación de PostgreSQL falló.")
        return Response(
            {
                "status": "DOWN",
                "message": "No hay conexión con PostgreSQL.",
                "timestamp": timestamp,
            },
            status=status.HTTP_500_INTERNAL_SERVER_ERROR,
        )


# ==================== APRENDICES ====================

@api_view(["GET", "POST"])
def aprendices_list(request):
    """Lista todos los aprendices o crea uno nuevo."""
    if request.method == "GET":
        aprendices = Aprendiz.objects.all().order_by("id")
        return Response(AprendizSerializer(aprendices, many=True).data)

    serializer = AprendizSerializer(data=request.data)
    serializer.is_valid(raise_exception=True)
    serializer.save()
    return Response(serializer.data, status=status.HTTP_201_CREATED)


@api_view(["GET"])
def aprendices_buscar(request):
    """Busca aprendices por nombre, apellido, nombre completo o documento."""
    texto = texto_busqueda(request)
    if not texto:
        aprendices = Aprendiz.objects.all().order_by("id")
    else:
        aprendices = (
            Aprendiz.objects.annotate(
                nombre_completo=Concat("nombres", Value(" "), "apellidos")
            )
            .filter(
                Q(nombres__icontains=texto)
                | Q(apellidos__icontains=texto)
                | Q(nombre_completo__icontains=texto)
                | Q(documento__icontains=texto)
            )
            .order_by("id")
        )
    return Response(AprendizSerializer(aprendices, many=True).data)


@api_view(["GET", "PUT", "PATCH", "DELETE"])
@transaction.atomic
def aprendices_detail(request, pk):
    """Consulta, actualiza o elimina un aprendiz por su ID."""
    pk = obtener_id(pk)
    registros = Aprendiz.objects if request.method == "GET" else Aprendiz.objects.select_for_update()
    aprendiz = get_object_or_404(registros, pk=pk)

    if request.method == "GET":
        return Response(AprendizSerializer(aprendiz).data)

    if request.method in ("PUT", "PATCH"):
        serializer = AprendizSerializer(
            aprendiz,
            data=request.data,
            partial=(request.method == "PATCH"),
        )
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response(serializer.data)

    aprendiz.delete()
    return Response({"message": "Aprendiz eliminado correctamente.", "id": pk})


# ==================== PROGRAMAS ====================

@api_view(["GET", "POST"])
def programas_list(request):
    """Lista todos los programas o crea uno nuevo."""
    if request.method == "GET":
        programas = Programa.objects.all().order_by("id")
        return Response(ProgramaSerializer(programas, many=True).data)

    serializer = ProgramaSerializer(data=request.data)
    serializer.is_valid(raise_exception=True)
    serializer.save()
    return Response(serializer.data, status=status.HTTP_201_CREATED)


@api_view(["GET"])
def programas_buscar(request):
    """Busca programas por nombre, código o nivel."""
    texto = texto_busqueda(request)
    if not texto:
        programas = Programa.objects.all().order_by("id")
    else:
        programas = Programa.objects.filter(
            Q(nombre__icontains=texto)
            | Q(codigo__icontains=texto)
            | Q(nivel__icontains=texto)
        ).order_by("id")
    return Response(ProgramaSerializer(programas, many=True).data)


@api_view(["GET", "PUT", "PATCH", "DELETE"])
@transaction.atomic
def programas_detail(request, pk):
    """Consulta, actualiza o elimina un programa por su ID."""
    pk = obtener_id(pk)
    registros = Programa.objects if request.method == "GET" else Programa.objects.select_for_update()
    programa = get_object_or_404(registros, pk=pk)

    if request.method == "GET":
        return Response(ProgramaSerializer(programa).data)

    if request.method in ("PUT", "PATCH"):
        serializer = ProgramaSerializer(
            programa,
            data=request.data,
            partial=(request.method == "PATCH"),
        )
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response(serializer.data)

    programa.delete()
    return Response({"message": "Programa eliminado correctamente.", "id": pk})
