from django.urls import path
from . import views

# Rutas simples de la API REST (sin expresiones regulares)
urlpatterns = [
    path("health", views.health_check, name="health-check"),
    path("api/aprendices", views.aprendices_list, name="aprendices-list"),
    path("api/aprendices/buscar", views.aprendices_buscar, name="aprendices-buscar"),
    path("api/aprendices/<str:pk>", views.aprendices_detail, name="aprendices-detail"),
    path("api/programas", views.programas_list, name="programas-list"),
    path("api/programas/buscar", views.programas_buscar, name="programas-buscar"),
    path("api/programas/<str:pk>", views.programas_detail, name="programas-detail"),
]
