# Sistema de Gestión Académica SENA — Arquitectura por Capas (Python + Django REST)

Aplicación web completa organizada en tres capas independientes con **Python (Django + Django REST Framework)**, **PostgreSQL en Docker** y un cliente web en **HTML, CSS y JavaScript**.

- **Repositorio GitHub:** https://github.com/TheCarlosS5/sena-crud-python-capas
- **Imágenes Docker Hub:** `thecarlos55/sena-python-backend` y `thecarlos55/sena-python-frontend`

---

## 1. Estructura del Proyecto

```text
sena-crud-python-capas/
├── .env.example                 # Plantilla de variables de entorno
├── .env                         # Variables reales locales (ignorado por Git)
├── .gitignore                   # Excluye .env, .venv/, __pycache__/, .vscode/
├── docker-compose.yml           # PostgreSQL 16 en puerto 5434 con volumen persistente
├── docker-compose.hub.yml       # Stack completo desde Docker Hub
├── README.md
├── backend/                     # Capa de Lógica y API REST (Django + DRF)
│   ├── Dockerfile
│   ├── manage.py
│   ├── requirements.txt
│   ├── config/                  # settings.py (.env, PostgreSQL, CORS) y urls.py
│   └── api/                     # models.py, serializers.py, views.py, urls.py, tests.py
└── front-end/                   # Capa de Presentación (HTML + CSS + JS)
    ├── Dockerfile
    ├── index.html
    ├── css/
    └── js/
```

---

## 2. Configuración Inicial (`.env`)

**Windows (PowerShell):**
```powershell
Copy-Item .env.example .env
```

**Linux / macOS:**
```bash
cp .env.example .env
```

---

## 3. Levantar PostgreSQL en Docker

Desde la raíz del proyecto (`sena-crud-python-capas/`):

```bash
docker compose up -d
```

Verificar contenedor corriendo:
```bash
docker ps --filter "name=sena-postgres-python"
```

---

## 4. Ejecutar el Backend (Django REST)

**Windows (PowerShell):**
```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
python manage.py migrate
python manage.py seed_data
python manage.py runserver 8000
```

**Linux / macOS:**
```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
python manage.py migrate
python manage.py seed_data
python manage.py runserver 8000
```

El backend queda activo en `http://localhost:8000`.

---

## 5. Abrir el Cliente Web (Front-End)

```bash
cd front-end
python -m http.server 5501
```
Luego abre `http://localhost:5501` en el navegador (o usa **Live Server** de VS Code).

---

## 6. Ejecutar Todo desde Docker Hub

```bash
docker compose -f docker-compose.hub.yml up -d
```

---

## 7. Endpoints Disponibles

| Método | Ruta | Descripción |
|---|---|---|
| `GET` | `/health` | Verifica estado del servidor y conexión con PostgreSQL |
| `GET` | `/api/aprendices` | Lista todos los aprendices |
| `GET` | `/api/aprendices/{id}` | Consulta un aprendiz por ID (`404` si no existe) |
| `GET` | `/api/aprendices/buscar?texto=...` | Búsqueda personalizada (`Q` + `icontains`) por nombre, apellido o documento |
| `POST` | `/api/aprendices` | Crea un aprendiz (`201 Created`) |
| `PUT` | `/api/aprendices/{id}` | Actualiza un aprendiz (`200 OK`) |
| `PATCH` | `/api/aprendices/{id}` | Actualiza solamente los campos enviados (`200 OK`) |
| `DELETE` | `/api/aprendices/{id}` | Elimina un aprendiz (`200 OK`) |
| `GET` | `/api/programas` | Lista programas de formación |
| `GET` | `/api/programas/{id}` | Consulta un programa por ID |
| `GET` | `/api/programas/buscar?texto=...` | Búsqueda por nombre, código o nivel |
| `POST` | `/api/programas` | Crea un programa (`201 Created`) |
| `PUT` | `/api/programas/{id}` | Actualiza un programa (`200 OK`) |
| `PATCH` | `/api/programas/{id}` | Actualiza solamente los campos enviados (`200 OK`) |
| `DELETE` | `/api/programas/{id}` | Elimina un programa (`200 OK`) |

---

## 8. Ejemplos de payload

Envía un objeto JSON con `Content-Type: application/json`. La API devuelve `400` si el objeto contiene claves repetidas o campos desconocidos. El `id` es de solo lectura y el servidor lo asigna al crear un registro. Guarda los ejemplos como `programa.json` y `aprendiz.json`.

**Crear un programa con `POST /api/programas`**

```json
{
  "nombre": "Análisis y Desarrollo de Software",
  "codigo": "9101",
  "nivel": "Tecnólogo",
  "duracion": 24,
  "estado": true
}
```

**Crear un aprendiz con `POST /api/aprendices`**

```json
{
  "documento": "9900000101",
  "nombres": "Lucía Elena",
  "apellidos": "Rojas Castro",
  "correo": "lucia.rojas@example.com",
  "telefono": "+573000000001",
  "fechaNacimiento": "2000-04-15",
  "ciudad": "Neiva",
  "estado": "Activo"
}
```

Desde la carpeta donde guardaste los archivos, ejecuta estos comandos. En Windows, usa `curl.exe`.

```bash
curl -i -X POST http://localhost:8000/api/programas -H "Content-Type: application/json" --data-binary @programa.json
curl -i -X POST http://localhost:8000/api/aprendices -H "Content-Type: application/json" --data-binary @aprendiz.json
```

Las altas devuelven `201` con el registro y su `id`. Usa el identificador devuelto para consultar, editar o eliminar el recurso. `PUT` recibe todos los campos obligatorios. `PATCH` acepta solo los campos que quieras editar. Por ejemplo, para `PATCH /api/programas/{id}` puedes enviar `{"duracion": 36, "estado": false}`. Si omites el estado al crear un registro, el programa queda en `true` y el aprendiz en `Activo`. En las actualizaciones, el estado que omitas conserva su valor.

| Recurso | Validaciones principales |
|---|---|
| Programas | Nombre de 4 a 120 caracteres, código único de 2 a 20 dígitos, nivel en `Tecnólogo`, `Técnico`, `Especialización` o `Curso Corto`, duración entera de 1 a 48 meses y estado booleano. |
| Aprendices | Documento único de 5 a 15 dígitos, nombres y apellidos de 2 a 60 caracteres, correo único sin distinguir mayúsculas de hasta 150 caracteres, teléfono de 7 a 15 dígitos con `+` opcional, fecha `AAAA-MM-DD` para edades de 14 a 120 años en Colombia, ciudad de 2 a 60 caracteres y estado `Activo` o `Inactivo`. |

El documento y el teléfono deben contener algún dígito distinto de cero. Envía el documento, el código y el teléfono como texto para conservar los ceros iniciales. Los errores de validación o duplicados devuelven `400` con `message` y, cuando corresponde, `fields`. Un identificador válido sin registro devuelve `404`.

```json
{
  "message": "Este correo ya está registrado.",
  "fields": {
    "correo": "Este correo ya está registrado."
  }
}
```

---

## 9. Pruebas automatizadas y de carga

Con PostgreSQL activo y el entorno virtual instalado como en la sección 4, ejecuta desde `backend/`:

```bash
python manage.py test -v 2
python manage.py makemigrations --check --dry-run
```

Django crea y elimina una base temporal para la suite. El usuario de PostgreSQL configurado para las pruebas requiere permiso para crear esa base.

Las pruebas cubren el CRUD de ambos recursos, la búsqueda, los límites, los tipos JSON, las actualizaciones parciales, la unicidad de los correos en PostgreSQL y el acceso del cliente web por CORS.

Para la carga, usa Waitress con una base PostgreSQL desechable. Con el entorno virtual activo, las dependencias instaladas y las migraciones aplicadas, ejecuta desde `backend/`:

```powershell
$env:DB_CONN_MAX_AGE = "60"
$env:DEBUG = "False"
waitress-serve --listen=127.0.0.1:8000 --threads=12 config.wsgi:application
```

En Linux o macOS, configura las mismas variables con `export DB_CONN_MAX_AGE=60 DEBUG=False`. Usa `runserver` para desarrollo interactivo y Waitress para reproducir la carga. [Documentación de Waitress](https://docs.pylonsproject.org/projects/waitress/en/latest/runner.html)

En otra terminal, ejecuta desde la raíz del repositorio:

```bash
python prueba_estres.py --puerto 8000 --ciclos 1200 --trabajadores 48
```

Cada ciclo crea, consulta, busca, actualiza y elimina un registro sintético. El script comprueba rechazos esperados, altas simultáneas con datos duplicados y dos cambios concurrentes al mismo registro. Al terminar informa códigos HTTP, latencias p50/p95/p99 y fallos. Solo conecta a `127.0.0.1` e intenta limpiar los registros que creó.

La suite actual tiene 15 pruebas automatizadas. La primera ejecución de carga con Waitress y PostgreSQL 16 procesó 9.754 solicitudes en 105,00 s con 48 trabajadores y cero fallos. El percentil 95 fue de 1.209,9 ms en ese equipo.

En la segunda revisión, 32 trabajadores completaron 4.106 solicitudes con cero fallos y un percentil 95 de 799,9 ms.

La migración `0002_correo_unico_sin_mayusculas` crea un índice único para el correo sin distinguir mayúsculas. Si una base antigua contiene correos duplicados que solo difieren en mayúsculas, concilia esos registros antes de aplicar la migración.
