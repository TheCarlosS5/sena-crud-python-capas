# Gestión Académica SENA · Python

Aplicación para registrar, buscar, editar y eliminar aprendices y programas de formación. El cliente web utiliza HTML, CSS y JavaScript. La API está hecha con **Python 3.12, Django y Django REST Framework** y guarda los datos en **PostgreSQL 16**.

[Versión en Java](https://github.com/TheCarlosS5/sena-crud-capas)

[Modo protegido](#modo-protegido) · [Inicio local](#inicio-local) · [API REST](#api-rest) · [Validaciones](#validaciones) · [Límites de peticiones](#límites-de-peticiones) · [Pruebas](#pruebas) · [Arquitectura](#arquitectura)

## Modo protegido

Para una evaluación de resistencia HTTP, levanta este stack desde la raíz del repositorio. Construye las imágenes con el código actual y publica únicamente Nginx. El cliente web y la API usan el mismo origen. Django con Waitress y PostgreSQL se comunican por redes internas de Docker. El modo protegido usa un volumen separado de la base de desarrollo. [Compose protegido](./docker-compose.protegido.yml)

Con `.env` preparado, ejecuta estos comandos.

```bash
docker compose -f docker-compose.protegido.yml up -d --build --wait
docker compose -f docker-compose.protegido.yml ps
curl -i http://127.0.0.1:8000/health
```

Abre [http://127.0.0.1:8000](http://127.0.0.1:8000) para usar el cliente. En PowerShell, usa `curl.exe`. Si el puerto está ocupado por el backend de desarrollo, detenlo o define otro `GATEWAY_PORT` en `.env`. `GATEWAY_BIND` se configura por defecto en `127.0.0.1`. Si la evaluación se realiza desde otro equipo de la misma red, configura la IP de esa interfaz en `GATEWAY_BIND`. Añade también el nombre o la IP de acceso a `ALLOWED_HOSTS`. Para detener el stack y conservar sus datos, usa `docker compose -f docker-compose.protegido.yml down`.

| Control | Límite del punto de entrada |
|---|---|
| Ritmo sostenido de tráfico | 20 solicitudes/s por IP y 60 solicitudes/s en total. |
| Ritmo sostenido de la API | 5 solicitudes/s por IP para `/api` y `/health`. Las escrituras en `/api` también tienen un límite de 2 solicitudes/s por IP. |
| Concurrencia | 12 solicitudes activas por IP, 64 en total y 24 conexiones activas hacia el backend. |
| Tamaños | Cuerpos de hasta 16 KiB y búferes de cabecera y URL acotados. |
| Esperas | 5 s para leer cabeceras, 5 s de inactividad durante el envío del cuerpo y 8 s entre lecturas desde el backend. |
| PostgreSQL | 40 conexiones, 5 s por sentencia y 2 s de espera por bloqueos. |
| Recursos | Límites de CPU, memoria y procesos por contenedor. Cada servicio rota sus registros de Docker. |

Nginx admite ráfagas cortas para que la carga de la interfaz sea fluida. Al alcanzar un límite devuelve `429` con `Retry-After`. Devuelve `413` para cuerpos que exceden el máximo y `503` si el backend está temporalmente indisponible. La cuota global de la aplicación sigue activa dentro de Docker. Nginx usa la IP de la conexión y elimina las cabeceras de reenvío recibidas antes de pasar la solicitud al backend. [Configuración de Nginx](./deploy/nginx.conf)

Con el modo protegido en una instancia local de pruebas, ejecuta `python deploy/verificar.py --puerto 8000`. La comprobación valida el sitio, la salud de la API, el rechazo de un cuerpo demasiado grande y la recuperación después de un `429`. [Comprobación local](./deploy/verificar.py)

Para revisar el estado y los rechazos en los registros, usa `docker compose -f docker-compose.protegido.yml logs gateway`. La limitación de conexiones de Nginx cuenta peticiones una vez recibida la cabecera completa. Las cabeceras incompletas tienen su propio tiempo de espera. Si el tráfico llega a saturar el enlace antes de Nginx, la mitigación de ese volumen se aplica aguas arriba. [Límites de frecuencia](https://nginx.org/en/docs/http/ngx_http_limit_req_module.html) · [Límites de conexiones](https://nginx.org/en/docs/http/ngx_http_limit_conn_module.html)

## Inicio local

Necesitas Git, Docker con Compose y Python 3.12.

| Servicio | Dirección local |
|---|---|
| Cliente web | [http://localhost:5501](http://localhost:5501) |
| API REST | `http://localhost:8000` |
| Comprobación de la API y la base de datos | [`GET /health`](http://localhost:8000/health) |
| PostgreSQL | `127.0.0.1:5434` |

### Preparar el repositorio y la base de datos

```bash
git clone https://github.com/TheCarlosS5/sena-crud-python-capas.git
cd sena-crud-python-capas
```

Si aún necesitas un archivo `.env`, copia la plantilla. En PowerShell, usa `Copy-Item .env.example .env`. En Linux o macOS, usa `cp .env.example .env`. En ese archivo, mantén iguales los pares `DB_NAME` y `POSTGRES_DB`, `DB_USER` y `POSTGRES_USER`, `DB_PASSWORD` y `POSTGRES_PASSWORD`. [Plantilla de configuración](./.env.example)

Desde la raíz del repositorio, inicia PostgreSQL y comprueba que el servicio figure como `healthy`.

```bash
docker compose up -d --wait postgres
docker compose ps postgres
```

### Ejecutar el backend

**Windows (PowerShell)**

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe manage.py migrate
.\.venv\Scripts\python.exe manage.py seed_data
.\.venv\Scripts\python.exe manage.py runserver 8000
```

**Linux o macOS**

```bash
cd backend
python3 -m venv .venv
.venv/bin/python -m pip install -r requirements.txt
.venv/bin/python manage.py migrate
.venv/bin/python manage.py seed_data
.venv/bin/python manage.py runserver 8000
```

`migrate` aplica las migraciones versionadas. `seed_data` carga datos de ejemplo si las tablas están vacías.

### Abrir el cliente web

En otra terminal, desde la raíz del repositorio, ejecuta estos comandos y abre `http://localhost:5501` en el navegador. En Linux o macOS puedes usar `python3`. También puedes abrir `front-end/index.html` con Live Server.

```bash
cd front-end
python -m http.server 5501 --bind 127.0.0.1
```

### Ejecutar las imágenes publicadas

Con `.env` listo, este Compose descarga las imágenes de la API y el cliente web desde Docker Hub. Para usar el código del repositorio, sigue el inicio local. [Compose de Docker Hub](./docker-compose.hub.yml)

```bash
docker compose -f docker-compose.hub.yml up -d
docker compose -f docker-compose.hub.yml ps
```

Abre el cliente web y verifica `/health` en las direcciones de la tabla. `docker compose -f docker-compose.hub.yml down` detiene ese stack y conserva el volumen de PostgreSQL.

## API REST

En las rutas siguientes, reemplaza `{recurso}` por `aprendices` o `programas`. Los identificadores son enteros positivos.

| Método | Ruta | Resultado |
|---|---|---|
| `GET` | `/health` | `200` con `status: UP` cuando responde PostgreSQL. `500` con `status: DOWN` si falla la comprobación. |
| `GET` | `/api/{recurso}` | `200` con una página de registros ordenados por ID. |
| `GET` | `/api/{recurso}/buscar?texto=…` | `200` con una página de coincidencias. Una búsqueda vacía devuelve una página del listado. |
| `GET` | `/api/{recurso}/{id}` | `200` con el registro. |
| `POST` | `/api/{recurso}` | `201` con el registro creado y el `id` asignado. |
| `PUT` | `/api/{recurso}/{id}` | `200` con el registro actualizado a partir de todos los campos obligatorios. |
| `PATCH` | `/api/{recurso}/{id}` | `200` con el registro actualizado después de aplicar los campos enviados. |
| `DELETE` | `/api/{recurso}/{id}` | `200` con el mensaje de confirmación y el `id`. |

La búsqueda ignora mayúsculas y minúsculas. En aprendices consulta nombres, apellidos, nombre completo y documento. En programas consulta nombre, código y nivel.

### Recorrer listados y búsquedas

Cada respuesta devuelve un arreglo de hasta 100 registros. Puedes pedir una página menor con `limite` entre 1 y 100. Si quedan resultados, la API devuelve el encabezado `X-Siguiente-Id`. Envía ese valor como `despuesDe` en la siguiente petición y conserva `texto` si estabas buscando. El cliente web sigue ese cursor automáticamente.

### Crear registros

Guarda estos dos objetos como archivos UTF-8.

**`programa.json`**

```json
{
  "nombre": "Análisis y Desarrollo de Software",
  "codigo": "9101",
  "nivel": "Tecnólogo",
  "duracion": 24,
  "estado": true
}
```

**`aprendiz.json`**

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

Ejecuta los comandos desde la carpeta donde guardaste los archivos. En PowerShell, usa `curl.exe` en lugar de `curl`.

```bash
curl -i http://localhost:8000/health
curl -i -X POST http://localhost:8000/api/programas -H "Content-Type: application/json" --data-binary "@programa.json"
curl -i -X POST http://localhost:8000/api/aprendices -H "Content-Type: application/json" --data-binary "@aprendiz.json"
curl --get http://localhost:8000/api/programas/buscar --data-urlencode "texto=software"
```

### Consultar y editar el programa creado

Guarda este objeto como `cambio-programa.json`. Sustituye `123` por el `id` que devolvió el `POST /api/programas`.

```json
{
  "duracion": 36,
  "estado": false
}
```

```bash
curl -i http://localhost:8000/api/programas/123
curl -i -X PATCH http://localhost:8000/api/programas/123 -H "Content-Type: application/json" --data-binary "@cambio-programa.json"
```

## Validaciones

| Campo | Regla |
|---|---|
| Nombre del programa | Entre 4 y 120 caracteres. Comienza por letra o número. |
| Código del programa | Texto de 2 a 20 dígitos, único. |
| Nivel | `Tecnólogo`, `Técnico`, `Especialización` o `Curso Corto`. |
| Duración | Entero de 1 a 48 meses. |
| Documento | Texto de 5 a 15 dígitos, único y con al menos un dígito distinto de cero. |
| Nombres y apellidos | De 2 a 60 caracteres por campo. Admiten letras separadas por espacios, guiones o apóstrofos. |
| Correo | Formato de correo válido, máximo 150 caracteres y único sin distinguir mayúsculas. |
| Teléfono | Texto de 7 a 15 dígitos, con `+` opcional y algún dígito distinto de cero. |
| Fecha de nacimiento | Formato `AAAA-MM-DD` y edad entre 14 y 120 años según la fecha de Colombia. |
| Ciudad | Entre 2 y 60 caracteres. Comienza por una letra. |

El `estado` del programa es booleano y el del aprendiz admite `Activo` o `Inactivo`. Al crear un registro, puedes omitirlo para usar `true` o `Activo`, respectivamente. En un `PUT` o `PATCH`, el estado omitido conserva su valor.

La API devuelve `400` para datos inválidos, claves repetidas, campos desconocidos o valores duplicados. Devuelve `404` cuando el ID es válido y el registro no existe. Los errores incluyen `message` y, cuando corresponde, un objeto `fields`. Por ejemplo, un correo duplicado devuelve este cuerpo.

```json
{
  "message": "Este correo ya está registrado.",
  "fields": {
    "correo": "Este correo ya está registrado."
  }
}
```

## Límites de peticiones

Las cuotas del CRUD se aplican a `/api/**`. Cada petición debe caber en la cuota de su cliente y en la cuota global de su grupo, tanto para listar y buscar como para escribir. Los intentos admitidos también consumen cuota cuando terminan en un error de validación.

| Variable en `.env` | Valor inicial | Medida |
|---|---:|---|
| `API_RATE_WINDOW_SECONDS` | 60 | Segundos por ventana fija. |
| `API_READS_PER_CLIENT` | 240 | Consultas `GET` y `HEAD` por IP y ventana. |
| `API_WRITES_PER_CLIENT` | 120 | Escrituras por IP y ventana. |
| `API_READS_GLOBAL` | 2.400 | Consultas de todos los clientes por ventana. |
| `API_WRITES_GLOBAL` | 1.200 | Escrituras de todos los clientes por ventana. |
| `API_MAX_BODY_BYTES` | 16.384 | Tamaño máximo del cuerpo en bytes. |
| `API_HEALTH_PER_CLIENT` | 60 | Consultas a `/health` por IP y ventana. |
| `API_HEALTH_GLOBAL` | 120 | Consultas a `/health` de todos los clientes por ventana. |
| `API_MAX_IN_FLIGHT` | 24 | Peticiones CRUD que el backend procesa a la vez. |

`/health` dispone de cuotas y cupos de concurrencia independientes. `OPTIONS` conserva el acceso para las comprobaciones CORS del navegador. Cada proceso mantiene sus contadores en memoria y utiliza la dirección de la conexión. Si colocas un proxy delante de la API, las conexiones que lleguen desde la misma IP del proxy comparten cuota. Un reinicio reinicia los contadores.

Si se agota una cuota, la API devuelve `429 Too Many Requests` y `Retry-After` indica cuántos segundos faltan para la siguiente ventana. El cliente web muestra esa espera. Un cuerpo demasiado grande recibe `413` y un término de búsqueda de más de 200 caracteres recibe `400` con el campo `texto`. Al agotar los cupos simultáneos se devuelve `503` con `Retry-After`. `/health` dispone de dos cupos propios. El backend aplica a sus sesiones de PostgreSQL un tiempo máximo de 5 s por sentencia y 2 s para esperar un bloqueo. Estas medidas también se aplican al ejecutar la API directamente.

## Pruebas

### Suite automatizada

Con PostgreSQL activo y las dependencias instaladas, ejecuta desde `backend/`.

```powershell
.\.venv\Scripts\python.exe manage.py test -v 2
.\.venv\Scripts\python.exe manage.py makemigrations --check --dry-run
```

En Linux o macOS usa `.venv/bin/python` para ambos comandos. Django crea una base temporal para las 23 pruebas y la elimina al terminar. El usuario configurado para PostgreSQL necesita permiso para crear esa base. [Pruebas de Python](./backend/api/tests.py)

La suite cubre ambos recursos, la búsqueda, los límites de campos, las actualizaciones parciales y los errores HTTP. Las pruebas de límites cubren cuotas, solicitudes simultáneas, tamaño del cuerpo y el encabezado `Retry-After`. La suite también comprueba la unicidad del correo en PostgreSQL y el acceso del cliente web local por CORS.

### Carga HTTP

Esta prueba mide el funcionamiento del CRUD con cuotas elevadas en una instancia desechable. Para la evaluación de las defensas de entrada, usa el modo protegido.

En una terminal nueva de PowerShell, crea un PostgreSQL desechable y espera a que `pg_isready` muestre `accepting connections`.

```powershell
docker run --rm --name sena-estres-python -e POSTGRES_DB=sena_estres -e POSTGRES_USER=sena_pruebas -e POSTGRES_PASSWORD=local_pruebas -p 127.0.0.1:5544:5432 -d postgres:16-alpine
docker exec sena-estres-python pg_isready -h 127.0.0.1 -U sena_pruebas -d sena_estres
```

En la misma terminal, desde la raíz del repositorio, arranca una instancia de prueba con esa base.

```powershell
cd backend
$env:DB_HOST = "127.0.0.1"
$env:DB_PORT = "5544"
$env:DB_NAME = "sena_estres"
$env:DB_USER = "sena_pruebas"
$env:DB_PASSWORD = "local_pruebas"
# Cuotas para la instancia temporal de carga
$env:API_RATE_WINDOW_SECONDS = "60"
$env:API_READS_PER_CLIENT = "15000"
$env:API_WRITES_PER_CLIENT = "15000"
$env:API_READS_GLOBAL = "20000"
$env:API_WRITES_GLOBAL = "20000"
$env:API_MAX_IN_FLIGHT = "48"
$env:DB_CONN_MAX_AGE = "60"
$env:DEBUG = "False"
.\.venv\Scripts\python.exe manage.py migrate
.\.venv\Scripts\waitress-serve.exe --listen=127.0.0.1:18000 --threads=12 config.wsgi:application
```

En Linux o macOS, define las mismas variables con `export` y usa `.venv/bin/python` y `.venv/bin/waitress-serve`. Usa Waitress para la carga y reserva `runserver` para desarrollo. Cuando `http://127.0.0.1:18000/health` devuelva `UP`, abre otra terminal y ejecuta desde la raíz del repositorio.

```bash
python prueba_estres.py --puerto 18000 --ciclos 500 --trabajadores 32
```

El script crea, consulta, busca, actualiza y elimina registros sintéticos. Comprueba altas duplicadas y cambios simultáneos al mismo registro, e informa los códigos HTTP, los fallos y las latencias. Al terminar, detén la API con `Ctrl+C` y ejecuta `docker stop sena-estres-python` para retirar el contenedor temporal. Cierra la terminal de la API para descartar sus variables de entorno. [Script de carga](./prueba_estres.py)

Resultados de carga medidos antes de agregar las cuotas con PostgreSQL 16 y Waitress. El p95 indica el tiempo dentro del que respondió el 95 % de las solicitudes. Usa `--ciclos 1200 --trabajadores 48` para repetir la configuración de la primera fila.

| Trabajadores | Solicitudes HTTP | Fallos | p95 |
|---:|---:|---:|---:|
| 48 | 9.754 | 0 | 1.209,9 ms |
| 32 | 4.106 | 0 | 799,9 ms |

## Arquitectura

| Capa | Código | Responsabilidad |
|---|---|---|
| Presentación | [`front-end/`](./front-end) | HTML, CSS y JavaScript. Los formularios consumen la API por HTTP. |
| Aplicación | [`urls.py`](./backend/api/urls.py), [`views.py`](./backend/api/views.py) y [`serializers.py`](./backend/api/serializers.py) | Rutas REST, validación y operaciones CRUD con Django REST Framework. |
| Datos | [`models.py`](./backend/api/models.py) y [`migrations/`](./backend/api/migrations) | Modelos del ORM y cambios versionados del esquema de PostgreSQL. |

La migración `0002_correo_unico_sin_mayusculas` crea un índice sobre `LOWER(correo)`. Si actualizas una base antigua, resuelve los duplicados que solo difieran en mayúsculas antes de aplicar esa migración.
