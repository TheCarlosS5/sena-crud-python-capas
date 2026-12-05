from datetime import datetime, timezone
from django.db import connection
from django.db.models import Q, Value
from django.db.models.functions import Concat
from django.shortcuts import get_object_or_404
from rest_framework import status
from rest_framework.decorators import api_view
from rest_framework.response import Response
from .models import Aprendiz, Programa
from .serializers import AprendizSerializer, ProgramaSerializer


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
    except Exception as exc:
        return Response(
            {
                "status": "DOWN",
                "message": f"No hay conexión con PostgreSQL: {exc}",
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
    texto = (request.query_params.get("texto") or "").strip()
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
def aprendices_detail(request, pk):
    """Consulta, actualiza o elimina un aprendiz por su ID."""
    aprendiz = get_object_or_404(Aprendiz, pk=pk)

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
    texto = (request.query_params.get("texto") or "").strip()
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
def programas_detail(request, pk):
    """Consulta, actualiza o elimina un programa por su ID."""
    programa = get_object_or_404(Programa, pk=pk)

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
