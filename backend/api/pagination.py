import re

from rest_framework.exceptions import ValidationError
from rest_framework.response import Response

PAGE_SIZE = 100
NEXT_ID = "X-Siguiente-Id"


def page_records(request, queryset, serializer):
    size = request.query_params.get("limite", str(PAGE_SIZE))
    after = request.query_params.get("despuesDe", "0")
    if not re.fullmatch(r"[0-9]{1,3}", size) or not 1 <= int(size) <= PAGE_SIZE:
        raise ValidationError({"limite": f"limite debe ser un número entero entre 1 y {PAGE_SIZE}."})
    if not re.fullmatch(r"[0-9]{1,19}", after) or int(after) > 2**63 - 1:
        raise ValidationError({"despuesDe": "despuesDe debe ser 0 o un identificador positivo válido."})

    limit = int(size)
    rows = list(queryset.filter(id__gt=int(after)).order_by("id")[:limit + 1])
    headers = {NEXT_ID: str(rows[limit - 1].id)} if len(rows) > limit else {}
    return Response(serializer(rows[:limit], many=True).data, headers=headers)
