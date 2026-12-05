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
python manage.py makemigrations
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
python manage.py makemigrations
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
| `DELETE` | `/api/aprendices/{id}` | Elimina un aprendiz (`200 OK`) |
| `GET` | `/api/programas` | Lista programas de formación |
| `GET` | `/api/programas/{id}` | Consulta un programa por ID |
| `GET` | `/api/programas/buscar?texto=...` | Búsqueda por nombre, código o nivel |
| `POST` | `/api/programas` | Crea un programa (`201 Created`) |
| `PUT` | `/api/programas/{id}` | Actualiza un programa (`200 OK`) |
| `DELETE` | `/api/programas/{id}` | Elimina un programa (`200 OK`) |
