import re

from django.db.models import Value
from django.db.models.functions import Lower
from rest_framework import serializers
from rest_framework.utils.html import is_html_input
from rest_framework.validators import UniqueValidator

from .models import Aprendiz, Programa
from .validation import (
    CODIGO,
    DOCUMENTO,
    ESTADOS_APRENDIZ,
    NIVELES,
    TELEFONO,
    normalizar_texto,
    validar_ciudad,
    validar_correo,
    validar_fecha_nacimiento,
    validar_nombre_persona,
    validar_patron,
)

FECHA_ISO = re.compile(r"[0-9]{4}-[0-9]{2}-[0-9]{2}")


class CorreoUnicoValidator(UniqueValidator):
    def filter_queryset(self, value, queryset, field_name):
        return queryset.alias(correo_normalizado=Lower(field_name)).filter(
            correo_normalizado=Lower(Value(value))
        )


class RegistroSerializer(serializers.ModelSerializer):
    def to_internal_value(self, data):
        if not isinstance(data, dict):
            return super().to_internal_value(data)

        datos = data.copy()
        es_formulario = is_html_input(data)
        errores = {}
        if not es_formulario:
            errores = {
                name: ["Este campo no está definido para el recurso."]
                for name in data
                if name not in self.fields
            }
        for name, field in self.fields.items():
            if field.read_only or name not in data or data[name] is None:
                continue

            value = data[name]
            try:
                if isinstance(field, (serializers.CharField, serializers.DateField)):
                    if not isinstance(value, str):
                        raise serializers.ValidationError("Ingresa un texto válido.")
                    if isinstance(field, serializers.DateField):
                        validar_patron(value, FECHA_ISO, "Usa una fecha con formato AAAA-MM-DD.")
                    else:
                        datos[name] = normalizar_texto(value)
                elif not es_formulario:
                    if isinstance(field, serializers.IntegerField) and type(value) is not int:
                        raise serializers.ValidationError("Ingresa un número entero.")
                    if isinstance(field, serializers.BooleanField) and type(value) is not bool:
                        raise serializers.ValidationError("Envía true o false.")
            except serializers.ValidationError as exc:
                errores[name] = exc.detail

        if errores:
            raise serializers.ValidationError(errores)
        return super().to_internal_value(datos)


class ProgramaSerializer(RegistroSerializer):
    class Meta:
        model = Programa
        fields = ["id", "nombre", "codigo", "nivel", "duracion", "estado"]
        extra_kwargs = {
            "nombre": {"min_length": 4},
            "codigo": {
                "validators": [
                    UniqueValidator(
                        queryset=Programa.objects.all(),
                        message="Ya existe un programa con este código.",
                    )
                ],
            },
            "duracion": {"min_value": 1, "max_value": 48},
        }

    def validate_nombre(self, value):
        if not value[0].isalnum():
            raise serializers.ValidationError("Empieza con una letra o un número.")
        return value

    def validate_codigo(self, value):
        return validar_patron(value, CODIGO, "El código debe contener entre 2 y 20 dígitos.")

    def validate_nivel(self, value):
        if value not in NIVELES:
            raise serializers.ValidationError("Selecciona un nivel de formación válido.")
        return value


class AprendizSerializer(RegistroSerializer):
    fechaNacimiento = serializers.DateField(
        source="fecha_nacimiento", validators=[validar_fecha_nacimiento]
    )

    class Meta:
        model = Aprendiz
        fields = [
            "id", "documento", "nombres", "apellidos", "correo", "telefono",
            "fechaNacimiento", "ciudad", "estado",
        ]
        extra_kwargs = {
            "documento": {
                "validators": [
                    UniqueValidator(
                        queryset=Aprendiz.objects.all(),
                        message="Este número de documento ya está registrado.",
                    )
                ],
            },
            "correo": {
                "min_length": 5,
                "validators": [
                    validar_correo,
                    CorreoUnicoValidator(
                        queryset=Aprendiz.objects.all(),
                        message="Este correo ya está registrado.",
                    ),
                ],
            },
            "nombres": {"min_length": 2, "max_length": 60, "validators": [validar_nombre_persona]},
            "apellidos": {"min_length": 2, "max_length": 60, "validators": [validar_nombre_persona]},
            "ciudad": {"min_length": 2, "max_length": 60, "validators": [validar_ciudad]},
        }

    def validate_documento(self, value):
        return validar_patron(value, DOCUMENTO, "Usa de 5 a 15 dígitos y evita documentos de solo ceros.")

    def validate_telefono(self, value):
        return validar_patron(value, TELEFONO, "Usa de 7 a 15 dígitos, con prefijo + opcional y algún dígito distinto de cero.")

    def validate_estado(self, value):
        if value not in ESTADOS_APRENDIZ:
            raise serializers.ValidationError("Selecciona un estado académico válido.")
        return value
