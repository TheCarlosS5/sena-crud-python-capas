from datetime import datetime, timezone
from django.db import connection
from django.db.models import Q, Value
from django.db.models.functions import Concat
from rest_framework import status
from rest_framework.decorators import api_view
from rest_framework.response import Response
from .models import Aprendiz, Programa
from .serializers import AprendizSerializer, ProgramaSerializer


@api_view(["GET"])
def health_check(request):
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
            },
            status=status.HTTP_200_OK,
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


def _handle_collection(request, model, serializer_cls):
    if request.method == "GET":
        items = model.objects.all().order_by("id")
        return Response(serializer_cls(items, many=True).data, status=status.HTTP_200_OK)

    serializer = serializer_cls(data=request.data)
    if not serializer.is_valid():
        return _validation_error_response(serializer.errors)
    serializer.save()
    return Response(serializer.data, status=status.HTTP_201_CREATED)


def _handle_detail(request, model, serializer_cls, pk, not_found_msg, deleted_msg):
    try:
        record = model.objects.get(pk=pk)
    except (model.DoesNotExist, ValueError):
        return Response({"message": not_found_msg}, status=status.HTTP_404_NOT_FOUND)

    if request.method == "GET":
        return Response(serializer_cls(record).data, status=status.HTTP_200_OK)

    if request.method in ("PUT", "PATCH"):
        partial = request.method == "PATCH"
        serializer = serializer_cls(record, data=request.data, partial=partial)
        if not serializer.is_valid():
            return _validation_error_response(serializer.errors)
        serializer.save()
        return Response(serializer.data, status=status.HTTP_200_OK)

    record.delete()
    return Response({"message": deleted_msg, "id": pk}, status=status.HTTP_200_OK)


def _validation_error_response(errors):
    fields = {
        key: (str(val[0]) if isinstance(val, list) and val else str(val))
        for key, val in errors.items()
    }
    first_message = next(iter(fields.values()), "Datos inválidos.")
    return Response(
        {"message": first_message, "fields": fields},
        status=status.HTTP_400_BAD_REQUEST,
    )


@api_view(["GET", "POST"])
def aprendices_list(request):
    return _handle_collection(request, Aprendiz, AprendizSerializer)


@api_view(["GET"])
def aprendices_buscar(request):
    texto = (request.query_params.get("texto") or "").strip()
    if not texto:
        items = Aprendiz.objects.all().order_by("id")
    else:
        items = (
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
    return Response(AprendizSerializer(items, many=True).data, status=status.HTTP_200_OK)


@api_view(["GET", "PUT", "PATCH", "DELETE"])
def aprendices_detail(request, pk):
    return _handle_detail(
        request,
        Aprendiz,
        AprendizSerializer,
        pk,
        f"No se encontró el aprendiz con id {pk}.",
        "Aprendiz eliminado correctamente.",
    )


@api_view(["GET", "POST"])
def programas_list(request):
    return _handle_collection(request, Programa, ProgramaSerializer)


@api_view(["GET"])
def programas_buscar(request):
    texto = (request.query_params.get("texto") or "").strip()
    if not texto:
        items = Programa.objects.all().order_by("id")
    else:
        items = Programa.objects.filter(
            Q(nombre__icontains=texto)
            | Q(codigo__icontains=texto)
            | Q(nivel__icontains=texto)
        ).order_by("id")
    return Response(ProgramaSerializer(items, many=True).data, status=status.HTTP_200_OK)


@api_view(["GET", "PUT", "PATCH", "DELETE"])
def programas_detail(request, pk):
    return _handle_detail(
        request,
        Programa,
        ProgramaSerializer,
        pk,
        f"No se encontró el programa con id {pk}.",
        "Programa eliminado correctamente.",
    )
