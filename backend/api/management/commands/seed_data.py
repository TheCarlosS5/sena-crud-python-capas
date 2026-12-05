from datetime import date
from django.core.management.base import BaseCommand
from api.models import Aprendiz, Programa


class Command(BaseCommand):
    help = "Inserta programas y aprendices iniciales si las tablas estan vacias."

    def handle(self, *args, **options):
        if Programa.objects.count() == 0:
            Programa.objects.create(
                nombre="Análisis y Desarrollo de Software",
                codigo="1001",
                nivel="Tecnólogo",
                duracion=24,
                estado=True,
            )
            Programa.objects.create(
                nombre="Sistemas Teleinformáticos",
                codigo="1002",
                nivel="Técnico",
                duracion=15,
                estado=True,
            )

        if Aprendiz.objects.count() == 0:
            Aprendiz.objects.create(
                documento="1079178510",
                nombres="Carlos Stiven",
                apellidos="Gutierrez Ramirez",
                correo="carlosstivengutierrez0@gmail.com",
                telefono="3502931654",
                fecha_nacimiento=date(2009, 1, 8),
                ciudad="Neiva",
                estado="Activo",
            )
            Aprendiz.objects.create(
                documento="1007452391",
                nombres="Laura Sofia",
                apellidos="Mendoza Vargas",
                correo="laura.mendoza@sena.edu.co",
                telefono="3145678901",
                fecha_nacimiento=date(2005, 6, 14),
                ciudad="Pitalito",
                estado="Activo",
            )

        self.stdout.write(self.style.SUCCESS("Datos iniciales verificados."))
