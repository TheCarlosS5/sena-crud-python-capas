import re
from datetime import timedelta
from unicodedata import category, normalize

from django.utils.timezone import localdate
from rest_framework import serializers

NON_PRINTING = {"Cc", "Cf", "Cs", "Zl", "Zp"}
NIVELES = ("Tecnólogo", "Técnico", "Especialización", "Curso Corto")
ESTADOS_APRENDIZ = ("Activo", "Inactivo")
DOCUMENTO = re.compile(r"(?!0+$)[0-9]{5,15}")
TELEFONO = re.compile(r"\+?(?!0+$)[0-9]{7,15}")
CODIGO = re.compile(r"[0-9]{2,20}")
DOMINIO = re.compile(r"(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}", re.I | re.ASCII)
LOCAL_CORREO = re.compile(r"[a-z0-9.!#$%&'*+/=?^_`{|}~-]+", re.I | re.ASCII)
PALABRAS = re.compile(r"[ '’\-]")


def normalizar_texto(value):
    if any(category(char) in NON_PRINTING for char in value):
        raise serializers.ValidationError("El texto contiene caracteres de control o invisibles.")
    return normalize("NFC", value.strip())


def validar_patron(value, patron, message):
    if not patron.fullmatch(value):
        raise serializers.ValidationError(message)
    return value


def validar_nombre_persona(value):
    for palabra in PALABRAS.split(value):
        if not palabra or not palabra[0].isalpha() or any(
            category(char)[0] not in "LM" for char in palabra
        ):
            raise serializers.ValidationError("Usa letras separadas por espacios, guiones o apóstrofos.")
    return value


def validar_ciudad(value):
    if not value[0].isalpha() or sum(char.isalpha() for char in value) < 2 or any(
        category(char)[0] not in "LMN" and char not in " .,'’()-" for char in value
    ):
        raise serializers.ValidationError("Ingresa un nombre de ciudad que empiece con una letra.")
    return value


def validar_correo(value):
    local, _, host = value.rpartition("@")
    if (
        len(local) > 64
        or not LOCAL_CORREO.fullmatch(local)
        or local.startswith(".")
        or local.endswith(".")
        or ".." in local
        or not DOMINIO.fullmatch(host)
    ):
        raise serializers.ValidationError("Ingresa un correo con un dominio válido.")
    return value


def restar_anios(fecha, anios):
    try:
        return fecha.replace(year=fecha.year - anios)
    except ValueError:
        return fecha.replace(year=fecha.year - anios, day=28)


def validar_fecha_nacimiento(value):
    hoy = localdate()
    minimo = restar_anios(hoy, 121) + timedelta(days=1)
    maximo = restar_anios(hoy, 14)
    if not minimo <= value <= maximo:
        raise serializers.ValidationError("El aprendiz debe tener entre 14 y 120 años.")
    return value
