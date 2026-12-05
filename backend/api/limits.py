from math import ceil
from threading import Lock
from time import monotonic

from django.conf import settings
from django.core.exceptions import RequestDataTooBig
from django.http import JsonResponse

BODY_TOO_LARGE = "El cuerpo de la solicitud supera el tamaño permitido."


class Quota:
    def __init__(self, per_client, global_limit):
        self.per_client = per_client
        self.global_limit = global_limit
        self.accepted = {}
        self.total = 0

    def admit(self, client):
        count = self.accepted.get(client, 0)
        if self.total >= self.global_limit or count >= self.per_client:
            return False
        self.accepted[client] = count + 1
        self.total += 1
        return True

    def reset(self):
        self.accepted.clear()
        self.total = 0


class ApiRateLimiter:
    def __init__(self, limits, clock=monotonic):
        self.clock = clock
        self.window = limits["window_seconds"]
        self.reads = Quota(limits["reads_per_client"], limits["reads_global"])
        self.writes = Quota(limits["writes_per_client"], limits["writes_global"])
        self.window_start = clock()
        self.lock = Lock()

    def retry_after(self, client, write):
        with self.lock:
            now = self.clock()
            elapsed = now - self.window_start
            if elapsed >= self.window:
                self.window_start = now
                elapsed = 0
                self.reads.reset()
                self.writes.reset()
            quota = self.writes if write else self.reads
            return 0 if quota.admit(client) else max(1, ceil(self.window - elapsed))


class ApiLimitsMiddleware:
    def __init__(self, get_response):
        self.get_response = get_response
        self.limiter = ApiRateLimiter(settings.API_LIMITS)
        self.max_bytes = settings.DATA_UPLOAD_MAX_MEMORY_SIZE

    def __call__(self, request):
        if not request.path_info.startswith("/api/") or request.method == "OPTIONS":
            return self.get_response(request)

        write = request.method not in {"GET", "HEAD"}
        retry_after = self.limiter.retry_after(request.META.get("REMOTE_ADDR", ""), write)
        if retry_after:
            return JsonResponse(
                {"message": "Límite de peticiones alcanzado."},
                status=429,
                headers={"Retry-After": str(retry_after), "Cache-Control": "no-store"},
            )

        try:
            length = int(request.META.get("CONTENT_LENGTH") or 0)
        except (ValueError, TypeError):
            return JsonResponse({"message": "El tamaño declarado de la solicitud no es válido."}, status=400)
        if length > self.max_bytes:
            return JsonResponse({"message": BODY_TOO_LARGE}, status=413)
        if request.method in {"POST", "PUT", "PATCH"}:
            try:
                if len(request.body) > self.max_bytes:
                    return JsonResponse({"message": BODY_TOO_LARGE}, status=413)
            except RequestDataTooBig:
                return JsonResponse({"message": BODY_TOO_LARGE}, status=413)

        return self.get_response(request)
