from django.db import models
from django.db.models.functions import Lower


class Programa(models.Model):
    nombre = models.CharField(max_length=120)
    codigo = models.CharField(max_length=20, unique=True)
    nivel = models.CharField(max_length=50)
    duracion = models.PositiveIntegerField()
    estado = models.BooleanField(default=True)

    class Meta:
        db_table = "programas"
        ordering = ["id"]

    def __str__(self):
        return f"{self.codigo} - {self.nombre}"


class Aprendiz(models.Model):
    documento = models.CharField(max_length=20, unique=True)
    nombres = models.CharField(max_length=80)
    apellidos = models.CharField(max_length=80)
    correo = models.EmailField(max_length=150, unique=True)
    telefono = models.CharField(max_length=20)
    fecha_nacimiento = models.DateField(db_column="fecha_nacimiento")
    ciudad = models.CharField(max_length=80)
    estado = models.CharField(max_length=20, default="Activo")

    class Meta:
        db_table = "aprendices"
        ordering = ["id"]
        constraints = [models.UniqueConstraint(Lower("correo"), name="aprendices_correo_ci_uniq")]

    def __str__(self):
        return f"{self.documento} - {self.nombres} {self.apellidos}"
