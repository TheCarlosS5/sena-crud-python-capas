from rest_framework import status
from rest_framework.response import Response
from rest_framework.views import exception_handler


def custom_exception_handler(exc, context):
    response = exception_handler(exc, context)
    if response is None:
        return Response(
            {"message": f"Error interno en el servidor: {exc}"},
            status=status.HTTP_500_INTERNAL_SERVER_ERROR,
        )

    if response.status_code == status.HTTP_404_NOT_FOUND:
        return Response(
            {"message": "El recurso solicitado no existe."},
            status=status.HTTP_404_NOT_FOUND,
        )

    if isinstance(response.data, dict):
        if "detail" in response.data:
            return Response(
                {"message": str(response.data["detail"])},
                status=response.status_code,
            )
        fields = {}
        first_msg = "Datos inválidos."
        for key, value in response.data.items():
            msg = str(value[0]) if isinstance(value, list) and value else str(value)
            fields[key] = msg
            if first_msg == "Datos inválidos.":
                first_msg = msg
        return Response(
            {"message": first_msg, "fields": fields},
            status=response.status_code,
        )

    return response
