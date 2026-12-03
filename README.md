# Cafetería Fiores

Aplicación para administrar el catálogo y los pedidos de una cafetería. El
repositorio contiene una API REST en Django y una interfaz React/Vite para
clientes y encargados.

## Componentes

- `cafeteria/`: Django REST Framework, SimpleJWT, modelos, validaciones y
  comandos de administración.
- `frontend/`: aplicación React con login, catálogo, carrito, historial de
  pedidos y panel de administración.
- `render.yaml`: Blueprint de Render para el API, PostgreSQL y el sitio estático
  del frontend.
- `bitacora_IA.md`: registro del uso de IA, solicitudes y correcciones.

## Requisitos

- Python 3.13 o compatible con las versiones declaradas en
  `cafeteria/requirements.txt`.
- Node.js 22.12 o posterior y npm, para Vite 8.
- SQLite para desarrollo local (incluido con Python); PostgreSQL para
  producción.

## Desarrollo local en Windows

### Backend

Desde PowerShell, en la raíz del repositorio:

```powershell
Set-Location .\cafeteria
python -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
Copy-Item .env.example .env
```

Genera una clave local y reemplaza `DJANGO_SECRET_KEY` en `cafeteria/.env`:

```powershell
python -c "from django.core.management.utils import get_random_secret_key; print(get_random_secret_key())"
```

El ejemplo local usa SQLite, `DEBUG=True` y permite el frontend de Vite en
`http://localhost:5173`. Aplica migraciones, ejecuta las pruebas e inicia Django:

```powershell
python manage.py migrate
python manage.py test
python manage.py runserver
```

El API queda disponible en `http://127.0.0.1:8000/api/`.

### Frontend

En otra terminal, desde la raíz:

```powershell
Set-Location .\frontend
npm.cmd ci
Copy-Item .env.example .env
npm.cmd run dev
```

Vite publica la interfaz en `http://127.0.0.1:5173` y reenvía `/api` al backend.
`VITE_API_URL=/api` mantiene este comportamiento. Para un API en otro host,
define `VITE_API_ORIGIN`, por ejemplo `https://api.ejemplo.com`; la aplicación
añade `/api` automáticamente.
El archivo `frontend/.env.production` define una URL pública de respaldo para
producción; Render configura `VITE_API_ORIGIN` dinámicamente y esa variable
tiene prioridad durante el build.

Validaciones del frontend:

```powershell
npm.cmd run lint
npm.cmd run build
```

## Variables de entorno

El ejemplo del backend está en `cafeteria/.env.example`. `DATABASE_URL`, cuando
se define, tiene prioridad y se interpreta como una URL de PostgreSQL. Si está
vacía, el backend conserva la configuración local basada en SQLite y las
variables `DB_ENGINE`, `DB_NAME`, `DB_USER`, `DB_PASSWORD`, `DB_HOST` y
`DB_PORT`.

Variables principales:

| Variable | Propósito |
| --- | --- |
| `DJANGO_SECRET_KEY` | Clave secreta de Django. Debe ser única y privada. |
| `DJANGO_DEBUG` | Activa/desactiva el modo debug. Desactivado en Render. |
| `DJANGO_ALLOWED_HOSTS` | Hosts permitidos; Render añade su hostname asignado. |
| `DATABASE_URL` | Conexión PostgreSQL; se usa sobre la configuración `DB_*`. |
| `CORS_ALLOWED_ORIGINS` | Orígenes web autorizados para consumir el API. |
| `CSRF_TRUSTED_ORIGINS` | Orígenes confiables para protección CSRF. |
| `DJANGO_SECURE_SSL_REDIRECT` | Redirige HTTP a HTTPS en producción. |
| `DJANGO_HSTS_SECONDS` | Duración de HSTS; Render Blueprint configura un año. |
| `DJANGO_EMAIL_*` | Backend y opciones SMTP; configura credenciales privadas si se habilitan correos. |

No guardes claves reales en el repositorio. Los archivos `.env` locales están
ignorados por Git. En el frontend solo se configuran URLs públicas; nunca
incluyas secretos, tokens de servicio ni credenciales de base de datos en
variables `VITE_*`.

## API y reglas de negocio

Todas las rutas de la API comienzan con `/api/` y requieren JWT salvo el login y
la renovación:

| Ruta | Uso |
| --- | --- |
| `POST /api/auth/login/` | Obtener access y refresh tokens. |
| `POST /api/auth/refresh/` | Renovar el access token. |
| `GET /api/me/` | Consultar usuario autenticado y grupos/roles. |
| `/api/categories/` | Listar y administrar categorías; escritura para encargados. |
| `/api/products/` | Catálogo y CRUD; escritura para encargados. |
| `/api/pedidos/` | Crear y consultar pedidos según rol. |
| `/api/pedidos/{id}/cancelar/` | Cancelar un pedido pendiente. |
| `/api/pedidos/{id}/avanzar-estado/` | Avanzar el estado como encargado. |
| `/api/detalles-pedido/` | Consultar detalles de pedidos permitidos por rol. |

La API pagina listas en grupos de 10. Los roles corresponden a grupos Django
llamados exactamente `cliente` y `encargado`.

- Los códigos de producto siguen el formato `CAF-000`; el precio permitido es
  de 100 a 20.000 y el stock no puede ser negativo.
- Un pedido debe respetar el horario de retiro de 08:00 a 18:00 UTC, programarse
  con al menos 20 minutos de anticipación y no superar 10 unidades en total.
- La API descuenta stock al crear el pedido. Solo los pedidos `pendiente` se
  pueden cancelar; al cancelarlos se repone el stock.
- El encargado avanza los pedidos por `pendiente`, `en_preparacion`, `listo` y
  `entregado`.

## Datos de prueba

El comando `cargar_datos_prueba` crea categorías, productos y cuentas de
encargado/cliente de manera idempotente. No incluye contraseñas predeterminadas.
Para ejecutarlo localmente, define contraseñas de prueba únicamente en tu
terminal y luego ejecuta:

```powershell
$env:CAFETERIA_SEED_ENCARGADO_PASSWORD = 'una-clave-local-segura'
$env:CAFETERIA_SEED_CLIENTE1_PASSWORD = 'otra-clave-local-segura'
$env:CAFETERIA_SEED_CLIENTE2_PASSWORD = 'otra-clave-local-segura'
python manage.py cargar_datos_prueba
```

No reutilices esas claves en producción ni las escribas en archivos versionados.

## Producción en Render

El archivo `render.yaml` define:

1. PostgreSQL administrado en Oregon.
2. El API Django con Gunicorn y WhiteNoise.
3. Un sitio estático que compila y publica React/Vite.

Para desplegar:

1. Sube el repositorio a GitHub y conéctalo desde Render.
2. Crea un **Blueprint** a partir de `render.yaml`.
3. Antes de aplicar el Blueprint, revisa los planes y precios vigentes de los
   servicios y la base de datos en Render. Esta configuración declara recursos
   de producción y aplicarla puede generar cargos.
4. Antes de aplicar el Blueprint, proporciona contraseñas seguras para las tres
   variables `CAFETERIA_SEED_*_PASSWORD` que Render solicita. Se usan para
   crear las cuentas de prueba y no tienen valores predeterminados.
5. Aplica el Blueprint. Render genera `DJANGO_SECRET_KEY`, enlaza `DATABASE_URL`
   y configura `VITE_API_ORIGIN` con el hostname público del API.
6. `build.sh build` instala dependencias y ejecuta `collectstatic`. Antes de
   iniciar el servicio, `build.sh deploy` aplica migraciones y carga categorías,
   productos y cuentas mediante `cargar_datos_prueba`.
7. El frontend se sirve por el CDN de Render. La regla de rewrite permite que
   rutas SPA como `/cliente` y `/encargado` carguen `index.html`.
8. El backend restringe CORS al sitio `https://fiores-web.onrender.com` y añade
   el hostname de Render a `ALLOWED_HOSTS`. Si cambias los nombres o dominios de
   los servicios, actualiza esos orígenes en `render.yaml` y vuelve a desplegar.

El API recibe solicitudes por HTTPS y configura la confianza del proxy de
Render para detectar el protocolo original. No se ha aplicado el Blueprint ni
creado infraestructura en Render desde este repositorio.

Para crear un administrador, usa el Shell del servicio backend:

```sh
python manage.py createsuperuser
```

El comando de seed se ejecuta en cada predeploy y es idempotente: crea los
registros que falten sin sobrescribir los existentes. La primera ejecución
requiere las tres contraseñas privadas del Blueprint. Este flujo crea datos y
cuentas de demostración en la base conectada; no uses el seed automático si
quieres un catálogo vacío o no deseas esas cuentas en producción.

## Despliegue y operación

- El script separa la fase de build (`bash build.sh build`) de la fase de
  predeploy (`bash build.sh deploy`) para que migraciones y carga de datos
  ocurran cuando el servicio puede acceder a PostgreSQL.
- Los archivos de React son independientes de los estáticos del admin Django:
  Render Static Site publica `frontend/dist` y WhiteNoise sirve `STATIC_ROOT`.
- Si en el futuro se permiten imágenes u otros archivos subidos por usuarios,
  configura almacenamiento persistente externo; el filesystem efímero del
  servicio web no es un almacén de medios.
- Los tokens JWT del frontend se guardan en `sessionStorage`. Mantén las
  dependencias y políticas de seguridad del frontend actualizadas y evita
  insertar contenido no confiable como HTML.
- En producción Django selecciona SMTP. El Blueprint no provee un servicio de
  correo: configura host, puerto, usuario, contraseña y TLS como variables
  privadas en Render antes de habilitar envíos.

## Registro del proyecto

Consulta [bitacora_IA.md](./bitacora_IA.md) para el historial de solicitudes,
el uso de IA, las decisiones de implementación y los errores revisados y
corregidos.
