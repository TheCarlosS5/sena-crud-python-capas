from rest_framework import serializers
from rest_framework.validators import UniqueValidator
from .models import Aprendiz, Programa


class ProgramaSerializer(serializers.ModelSerializer):
    """Convierte registros de Programa entre Python/BD y JSON, validando reglas básicas."""

    class Meta:
        model = Programa
        fields = ["id", "nombre", "codigo", "nivel", "duracion", "estado"]
        extra_kwargs = {
            "nombre": {"error_messages": {"blank": "El nombre del programa es obligatorio."}},
            "codigo": {
                "error_messages": {"blank": "El código es obligatorio."},
                "validators": [
                    UniqueValidator(
                        queryset=Programa.objects.all(),
                        message="Ya existe un programa con este código.",
                    )
                ],
            },
            "nivel": {"error_messages": {"blank": "El nivel de formación es obligatorio."}},
            "duracion": {
                "min_value": 1,
                "error_messages": {"min_value": "La duración debe ser mayor a 0 meses."},
            },
        }


class AprendizSerializer(serializers.ModelSerializer):
    """Convierte registros de Aprendiz entre Python/BD y JSON, validando reglas básicas."""

    # El front-end usa camelCase (fechaNacimiento) y la tabla en PostgreSQL usa snake_case
    fechaNacimiento = serializers.DateField(source="fecha_nacimiento")

    class Meta:
        model = Aprendiz
        fields = [
            "id",
            "documento",
            "nombres",
            "apellidos",
            "correo",
            "telefono",
            "fechaNacimiento",
            "ciudad",
            "estado",
        ]
        extra_kwargs = {
            "documento": {
                "error_messages": {"blank": "El documento es obligatorio."},
                "validators": [
                    UniqueValidator(
                        queryset=Aprendiz.objects.all(),
                        message="Este número de documento ya está registrado.",
                    )
                ],
            },
            "correo": {
                "error_messages": {"blank": "El correo es obligatorio."},
                "validators": [
                    UniqueValidator(
                        queryset=Aprendiz.objects.all(),
                        lookup="iexact",
                        message="Este correo ya está registrado.",
                    )
                ],
            },
            "nombres": {"error_messages": {"blank": "Los nombres son obligatorios."}},
            "apellidos": {"error_messages": {"blank": "Los apellidos son obligatorios."}},
            "telefono": {"error_messages": {"blank": "El teléfono es obligatorio."}},
            "ciudad": {"error_messages": {"blank": "La ciudad es obligatoria."}},
        }
