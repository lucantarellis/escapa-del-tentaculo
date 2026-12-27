# Despliegue

Hacen falta cuatro cosas: PostgreSQL 15 o superior, un almacenamiento, el proceso web y el proceso worker.

El worker corre FFmpeg y tareas largas, así que necesita un servidor o contenedor que quede encendido (Fly.io, Railway, Render, una máquina virtual). Las plataformas de funciones, como Vercel, sirven para la web pero no para el worker.

## Con Docker Compose

Para una sola máquina, con base y videos en volúmenes:

```bash
cp .env.example .env
# BETTER_AUTH_SECRET: openssl rand -base64 32
# ADMIN_EMAILS: tu correo
# APP_URL: la dirección pública, con https
# POSTGRES_PASSWORD: una clave propia, antes del primer arranque
docker compose up --build -d
docker compose logs -f worker
```

El servicio `migrate` aplica migraciones y datos iniciales antes de que arranquen los demás. Para actualizar, traé el código nuevo y repetí `docker compose up --build -d`.

Adelante va un proxy con HTTPS (Caddy, Nginx, Traefik). Con almacenamiento en disco, los videos pasan por él: permití cuerpos de al menos `MAX_UPLOAD_MB`.

## Por separado

Las dos imágenes salen del mismo archivo:

```bash
docker build --target web    -t viral-lab-web .
docker build --target worker -t viral-lab-worker .

# una vez por versión, antes de actualizar web y worker
docker run --rm --env-file .env viral-lab-worker sh -c "node --import tsx scripts/migrate.ts && node --import tsx scripts/seed.ts"
```

Sin Docker: `npm ci && npm run build`, y después `npm start` y `npm run worker` como dos servicios. FFmpeg tiene que estar instalado donde corre el worker.

Con web y worker en máquinas distintas, el almacenamiento tiene que ser S3: el disco local no se comparte.

## Con Supabase

**Base.** En *Connect*, copiá la cadena del *Session pooler* (puerto 5432) o la conexión directa:

```bash
DATABASE_URL=postgres://...
DATABASE_SSL=require
NODE_EXTRA_CA_CERTS=/ruta/al/certificado.crt
```

VIRAL LAB verifica el certificado del servidor. El de Supabase lo firma su propia autoridad, así que hay que descargarlo de *Database Settings → SSL Configuration*, dejarlo accesible para los dos procesos e indicar su ruta como variable real del entorno: Node la lee al arrancar, antes de abrir `.env`.

El *Transaction pooler* (puerto 6543) no sirve para la cola de trabajos.

**Almacenamiento.** Creá un bucket **privado** y, en los ajustes de Storage, habilitá el acceso S3:

```bash
STORAGE_DRIVER=s3
S3_ENDPOINT=https://<proyecto>.storage.supabase.co/storage/v1/s3
S3_REGION=<región del proyecto>
S3_BUCKET=videos
S3_ACCESS_KEY_ID=...
S3_SECRET_ACCESS_KEY=...
S3_FORCE_PATH_STYLE=true
S3_PUBLIC_ORIGIN=https://<proyecto>.storage.supabase.co
```

**Autenticación.** La maneja la aplicación con Better Auth, en la misma base. No hay que configurar Supabase Auth.

## Con S3, R2 o MinIO

El navegador sube y reproduce directo desde el bucket, así que hacen falta dos cosas:

1. **CORS** en el bucket, con `APP_URL` como origen:

   ```json
   [{ "AllowedOrigins": ["https://tu-dominio.com"], "AllowedMethods": ["GET", "PUT", "HEAD"], "AllowedHeaders": ["content-type"], "MaxAgeSeconds": 3600 }]
   ```

2. **`S3_PUBLIC_ORIGIN` al compilar.** La política de seguridad del navegador queda fija en el build. Si cambia el origen, hay que volver a compilar:

   ```bash
   docker build --target web --build-arg S3_PUBLIC_ORIGIN=https://... -t viral-lab-web .
   ```

El bucket tiene que ser privado. La aplicación firma cada enlace.

## Escalar

- **Worker:** sumá instancias. La cola reparte los trabajos y cada tarea programada corre una sola vez. `WORKER_CONCURRENCY` define cuántos análisis procesa cada instancia a la vez (2 por defecto); la medición usa bastante CPU.
- **Web:** no guarda estado. Con S3 se pueden poner varias detrás de un balanceador.
- **Base:** cada web abre hasta 12 conexiones y cada worker hasta 16. Tenelo en cuenta al elegir el plan.

## Antes de abrir al público

- [ ] `BETTER_AUTH_SECRET` propio y guardado. Si cambia, se cierran todas las sesiones y vencen los enlaces firmados.
- [ ] `APP_URL` con `https` y sin barra final: si no coincide con la dirección real, las escrituras se rechazan.
- [ ] Cuentas de `ADMIN_EMAILS` ya registradas. El correo no se verifica al registrarse, así que quien use primero uno de esa lista queda como administrador. Después del registro podés vaciar la variable.
- [ ] Clave de IA y de transcripción cargadas, y un video propio analizado de punta a punta.
- [ ] Señales iniciales confirmadas o corregidas en Administración → Señales.
- [ ] Una ejecución de cada proceso revisada en Administración → Procesos. Algunas fuentes pueden bloquear la dirección de tu servidor: pasalas a carga manual.
- [ ] SMTP configurado, para que la recuperación de contraseña funcione.
- [ ] Copias de seguridad de la base y del almacenamiento.
- [ ] Términos y política de privacidad que mencionen a los proveedores conectados (ver [PROVEEDORES.md](PROVEEDORES.md#qué-datos-salen)).
- [ ] `DEFAULT_PLAN` con el plan inicial que quieras ofrecer.

## Vigilar

| Qué | Dónde |
| --- | --- |
| La web y la base responden | `GET /api/health`: 200 o 503 |
| Las tareas programadas corren | Administración → Procesos, y notificaciones a quienes administran |
| Las fuentes responden | Administración → Fuentes |
| Errores | Salida de los dos procesos, en JSON por línea. Filtrá por `"level":"error"` |

## Problemas comunes

| Síntoma | Causa probable |
| --- | --- |
| Los videos quedan "En cola" | El worker no está corriendo o apunta a otra base |
| "Solicitud rechazada por seguridad" | `APP_URL` no coincide con la dirección del navegador |
| La subida falla con S3 | Falta CORS en el bucket, o el build se hizo sin `S3_PUBLIC_ORIGIN` |
| "No se encontró el ejecutable ffmpeg" | Falta en el servidor del worker, o hay que definir `FFMPEG_PATH` y `FFPROBE_PATH` |
| Resultado sin score | No hay proveedor de IA. Se ve en Configuración → Conexiones |
