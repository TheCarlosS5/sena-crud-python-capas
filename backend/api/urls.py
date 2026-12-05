from django.urls import re_path
from . import views

urlpatterns = [
    re_path(r"^health/?$", views.health_check, name="health-check"),
    re_path(r"^api/aprendices/buscar/?$", views.aprendices_buscar, name="aprendices-buscar"),
    re_path(r"^api/aprendices/?$", views.aprendices_list, name="aprendices-list"),
    re_path(r"^api/aprendices/(?P<pk>[^/]+)/?$", views.aprendices_detail, name="aprendices-detail"),
    re_path(r"^api/programas/buscar/?$", views.programas_buscar, name="programas-buscar"),
    re_path(r"^api/programas/?$", views.programas_list, name="programas-list"),
    re_path(r"^api/programas/(?P<pk>[^/]+)/?$", views.programas_detail, name="programas-detail"),
]
