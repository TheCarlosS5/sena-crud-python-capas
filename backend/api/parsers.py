import codecs

from django.conf import settings
from rest_framework.exceptions import ParseError
from rest_framework.parsers import JSONParser
from rest_framework.utils import json


def pares_sin_duplicados(pares):
    objeto = {}
    for clave, valor in pares:
        if clave in objeto:
            raise ValueError("El JSON contiene una clave repetida.")
        objeto[clave] = valor
    return objeto


class RegistroJSONParser(JSONParser):
    def parse(self, stream, media_type=None, parser_context=None):
        contexto = parser_context or {}
        encoding = contexto.get("encoding", settings.DEFAULT_CHARSET)
        try:
            return json.load(
                codecs.getreader(encoding)(stream),
                parse_constant=json.strict_constant if self.strict else None,
                object_pairs_hook=pares_sin_duplicados,
            )
        except (ValueError, LookupError, RecursionError) as exc:
            raise ParseError("Envía un objeto JSON válido con claves únicas.") from exc
