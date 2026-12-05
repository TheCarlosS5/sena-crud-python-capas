from rest_framework import serializers
from .models import Aprendiz, Programa


class ProgramaSerializer(serializers.ModelSerializer):
    class Meta:
        model = Programa
        fields = ["id", "nombre", "codigo", "nivel", "duracion", "estado"]

    def validate_nombre(self, value):
        cleaned = value.strip()
        if not cleaned:
            raise serializers.ValidationError("El nombre del programa es obligatorio.")
        return cleaned

    def validate_codigo(self, value):
        cleaned = value.strip()
        if not cleaned:
            raise serializers.ValidationError("El código es obligatorio.")
        qs = Programa.objects.filter(codigo=cleaned)
        if self.instance:
            qs = qs.exclude(pk=self.instance.pk)
        if qs.exists():
            raise serializers.ValidationError("Ya existe un programa con este código.")
        return cleaned

    def validate_nivel(self, value):
        cleaned = value.strip()
        if not cleaned:
            raise serializers.ValidationError("El nivel de formación es obligatorio.")
        return cleaned

    def validate_duracion(self, value):
        if value is None or value <= 0:
            raise serializers.ValidationError("La duración debe ser mayor a 0 meses.")
        return value


class AprendizSerializer(serializers.ModelSerializer):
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

    def validate_documento(self, value):
        cleaned = value.strip()
        if not cleaned:
            raise serializers.ValidationError("El documento es obligatorio.")
        qs = Aprendiz.objects.filter(documento=cleaned)
        if self.instance:
            qs = qs.exclude(pk=self.instance.pk)
        if qs.exists():
            raise serializers.ValidationError("Este número de documento ya está registrado.")
        return cleaned

    def validate_correo(self, value):
        cleaned = value.strip()
        if not cleaned:
            raise serializers.ValidationError("El correo es obligatorio.")
        qs = Aprendiz.objects.filter(correo__iexact=cleaned)
        if self.instance:
            qs = qs.exclude(pk=self.instance.pk)
        if qs.exists():
            raise serializers.ValidationError("Este correo ya está registrado.")
        return cleaned

    def validate_nombres(self, value):
        cleaned = value.strip()
        if not cleaned:
            raise serializers.ValidationError("Los nombres son obligatorios.")
        return cleaned

    def validate_apellidos(self, value):
        cleaned = value.strip()
        if not cleaned:
            raise serializers.ValidationError("Los apellidos son obligatorios.")
        return cleaned

    def validate_telefono(self, value):
        cleaned = value.strip()
        if not cleaned:
            raise serializers.ValidationError("El teléfono es obligatorio.")
        return cleaned

    def validate_ciudad(self, value):
        cleaned = value.strip()
        if not cleaned:
            raise serializers.ValidationError("La ciudad es obligatoria.")
        return cleaned
