# Arquitectura

```
Navegador ──► Web (Next.js) ──► PostgreSQL ◄── Worker (Node)
    │              │              datos + cola        │
    │              └── firma URLs                     ├── FFmpeg
    └───────────► Almacenamiento privado ◄────────────┤
                  (disco o S3)                        ├── IA y transcripción
                                                      └── fuentes y tendencias
```

Son dos procesos que comparten base y almacenamiento. La web responde rápido y nunca procesa video; el worker hace el trabajo pesado y las tareas programadas. Se pueden escalar por separado.

## Capas

| Carpeta | Responsabilidad |
| --- | --- |
| `src/app` | Páginas y endpoints. Los endpoints validan y llaman a un servicio |
| `src/components` | Interfaz. No puede importar `@/server` (lo impide ESLint), salvo tipos |
| `src/lib` | Dominio compartido: categorías, planes, tipos, formatos, frescura de los datos |
| `src/server/services` | Reglas de negocio y acceso a datos, siempre filtrados por usuario |
| `src/server/analysis` | El análisis de punta a punta: etapas, prompts, esquemas y saneamiento |
| `src/server/video` | FFmpeg: validación, mediciones, fotogramas e intervalos |
| `src/server/ai` | Contrato `AIProvider` y sus implementaciones; transcripción aparte |
| `src/server/scoring` | Pesos, mediciones, elegibilidad y cálculo |
| `src/server/intelligence` | Viral Intelligence Engine |
| `src/server/storage` | Contrato `StorageDriver`: disco local o S3 |
| `src/server/queue` | Cola, catálogo de tareas y horarios |
| `src/worker` | Proceso que consume la cola |

## Decisiones

| Decisión | Motivo |
| --- | --- |
| Cola en Postgres con **pg-boss** | Reintentos, cron y estados persistentes sin sumar Redis |
| **Better Auth** dentro de la aplicación | Corre en cualquier Postgres. Supabase sirve como base y almacenamiento, sin quedar atado |
| Subida directa con URL firmada | El video no pasa por la memoria de la web |
| Medir primero, preguntar después | Los números salen de FFmpeg; la IA recibe esas mediciones y no las inventa |
| La IA califica criterios y el código puntúa | El score es reproducible y se puede auditar |
| Foto del conocimiento en cada análisis | "Por qué me lo recomendaste" tiene respuesta aunque la base cambie después |

## Un análisis, paso a paso

Cada etapa guarda su estado en `analyses.stages`, que es lo que muestra la pantalla de progreso.

| Etapa | Qué pasa |
| --- | --- |
| `validate` | Descarga el original y lo lee con ffprobe: contenedor, duración, códec |
| `measure` | Cortes, movimiento, brillo, volumen, silencios, imagen congelada |
| `transcribe` | Voz a texto con tiempos. Se omite si no hay audio o proveedor |
| `frames` | Arma los intervalos y extrae hasta 32 fotogramas, con más detalle en los primeros 3 segundos |
| `understand` | La IA describe el contenido: tema, nicho, tipo de hook, textos en pantalla |
| `intelligence` | Consulta señales vigentes, chequea elegibilidad y preselecciona tendencias |
| `evaluate` | La IA califica criterios, comenta cada intervalo y evalúa las tendencias candidatas |
| `score` | Se sanea la respuesta, se calcula el score y se guarda todo en una transacción |

El saneamiento (`analysis/sanitize.ts`) descarta lo que la IA no puede sostener: segundos fuera del video, intervalos que no existen, criterios desconocidos y referencias a señales que no se le dieron.

**Reintentos.** Hasta tres intentos con espera creciente. La medición, la transcripción y la descripción ya guardadas no se repiten. Si el worker se cae, la cola devuelve el trabajo.

**Sin IA.** El análisis termina como `technical_only`: mediciones e intervalos, sin score, con los créditos devueltos.

## Base de datos

El esquema está en `src/server/db/schema.ts` y las migraciones en `drizzle/`.

| Grupo | Tablas |
| --- | --- |
| Cuentas | `user`, `session`, `account`, `verification` |
| Perfil y consumo | `creator_profiles`, `usage_events` |
| Videos | `videos`, `analyses`, `analysis_categories`, `analysis_segments`, `optimizations`, `comparisons`, `publications` |
| Scoring | `scoring_versions` (una sola activa por plataforma, garantizado por índice) |
| Intelligence | `sources`, `source_snapshots`, `platform_signals`, `platform_changes`, `trends`, `trend_observations`, `weekly_reports` |
| Tareas | `job_schedules`, `job_runs` y el esquema `pgboss` |
| Avisos | `alert_preferences`, `notifications` |

Al borrar un video, la base elimina en cascada sus análisis, optimizaciones y resultados, y el servicio borra los archivos.

Todas las tablas tienen RLS activado y ninguna política. La aplicación entra con el usuario dueño de las tablas; si la base está en Supabase, la API pública no puede leer nada.

## Planes y créditos

`src/lib/plans.ts` define planes, funciones y costos: análisis 10, optimización 2, comparación 1. Cada consumo queda en `usage_events` y se marca como devuelto si el trabajo falla. El control se hace en el servidor. Para sumar un proveedor de pagos alcanza con que su webhook llame a `setPlan` (`services/admin.ts`).

## Seguridad

| Tema | Cómo se resuelve |
| --- | --- |
| Sesión | Better Auth, cookie `httpOnly`, 14 días. El rol y el plan no se pueden enviar desde el registro |
| Autorización | `route()` exige sesión en cada endpoint y cada consulta filtra por `userId`. Lo ajeno responde "no existe" |
| Origen | Toda escritura exige que `Origin` coincida con `APP_URL` |
| Archivos | Se validan extensión, MIME, tamaño, primeros bytes y estructura con ffprobe. Las claves las arma el servidor |
| FFmpeg | Se ejecuta sin shell, con tiempo máximo, y solo puede leer archivos locales |
| Videos privados | URLs firmadas que vencen entre una hora y una hora y media. No hay archivos públicos |
| Fuentes externas | Solo direcciones públicas: la IP se valida al conectar, para que nadie use el lector contra la red interna |
| Claves | Solo en variables del servidor. La interfaz sabe si existen, nunca su valor |
| Textos de terceros | Lo que se dice o se lee en un video llega a la IA como dato, con la instrucción de no obedecerlo |
| Navegador | CSP, `nosniff`, sin iframes, permisos de cámara y micrófono apagados |

Los videos no se usan para entrenar modelos. Qué dato sale hacia cada servicio está en [PROVEEDORES.md](PROVEEDORES.md#qué-datos-salen).

## Errores

- `AppError` lleva un código, un mensaje para la persona y un estado HTTP. `PermanentError` corta los reintentos: un archivo dañado va a seguir dañado.
- Cualquier otro error se registra completo en el log y la persona recibe un mensaje genérico.
- Los logs son JSON por línea (`src/server/log.ts`) y no incluyen claves ni contenido de los videos.
- Las tareas programadas guardan cada ejecución en `job_runs`. Si se agotan los reintentos, avisan a quienes administran.
