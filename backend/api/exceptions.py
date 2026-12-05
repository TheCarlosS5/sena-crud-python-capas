import logging

from django.db import IntegrityError, OperationalError
from rest_framework import exceptions, status
from rest_framework.response import Response
from rest_framework.views import exception_handler

logger = logging.getLogger(__name__)
UNIQUE_FIELDS = {
    "aprendices_documento_key": ("documento", "Este número de documento ya está registrado."),
    "aprendices_correo_key": ("correo", "Este correo ya está registrado."),
    "aprendices_correo_ci_uniq": ("correo", "Este correo ya está registrado."),
    "programas_codigo_key": ("codigo", "Ya existe un programa con este código."),
}


def custom_exception_handler(exc, context):
    if isinstance(exc, OperationalError):
        return Response(
            {"message": "La base de datos está temporalmente ocupada o sin conexión."},
            status=status.HTTP_503_SERVICE_UNAVAILABLE,
            headers={"Retry-After": "1", "Cache-Control": "no-store"},
        )

    if isinstance(exc, IntegrityError) and getattr(exc.__cause__, "sqlstate", None) == "23505":
        constraint = exc.__cause__.diag.constraint_name
        if constraint in UNIQUE_FIELDS:
            field, message = UNIQUE_FIELDS[constraint]
            exc = exceptions.ValidationError({field: message})
        else:
            exc = exceptions.ValidationError("Ya existe un registro con ese dato único.")

    response = exception_handler(exc, context)
    if response is None:
        logger.exception("Error al procesar la solicitud de la API.")
        return Response(
            {"message": "Error interno en el servidor."},
            status=status.HTTP_500_INTERNAL_SERVER_ERROR,
        )

    if response.status_code == status.HTTP_404_NOT_FOUND:
        response.data = {"message": "El recurso solicitado no existe."}
    elif isinstance(response.data, dict) and "detail" in response.data:
        response.data = {"message": str(response.data["detail"])}
    elif isinstance(response.data, dict):
        fields = {
            key: str(value[0]) if isinstance(value, list) and value else str(value)
            for key, value in response.data.items()
        }
        response.data = {"message": next(iter(fields.values()), "Datos inválidos."), "fields": fields}
    elif isinstance(response.data, list) and response.data:
        response.data = {"message": str(response.data[0])}

    return response
