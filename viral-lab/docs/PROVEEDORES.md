# Proveedores y credenciales

Todas las claves van en variables de entorno del servidor (`.env` en desarrollo). La web y el worker necesitan las mismas. Después de cambiarlas, reiniciá los dos procesos. En **Configuración → Conexiones** se ve qué está conectado, sin mostrar valores.

## IA multimodal

`AI_PROVIDER=auto` usa el primero que encuentre configurado, en este orden. También se puede fijar uno, o `none` para apagarla.

| Proveedor | Variables | Notas |
| --- | --- | --- |
| Anthropic | `ANTHROPIC_API_KEY`, `ANTHROPIC_MODEL` | Es el recomendado: el único con investigación web verificable |
| OpenAI o compatible | `OPENAI_API_KEY`, `OPENAI_MODEL`, `OPENAI_BASE_URL` | El modelo no tiene valor por defecto. Tiene que aceptar imágenes y salida JSON por esquema |
| Gemini | `GEMINI_API_KEY`, `GEMINI_MODEL` | El modelo no tiene valor por defecto |

**Anthropic**

- La clave se crea en [platform.claude.com](https://platform.claude.com).
- El modelo por defecto, `claude-opus-5-6`, exige que la organización acepte 30 días de retención de datos. Con retención cero, usá `ANTHROPIC_MODEL=claude-opus-5-5`.
- Si el modelo rechaza un pedido por política, la API lo reintenta en un modelo alternativo (`fallbacks: "default"`). El modelo que respondió queda guardado en el análisis.
- La investigación de formatos usa la búsqueda web de la API, que se cobra aparte. Hace hasta 8 búsquedas por mercado en cada ejecución. Se puede pausar en **Administración → Procesos**.

**Costo.** Un análisis hace tres pedidos: comprensión del video, evaluación y ajuste de tendencias. Los dos primeros llevan hasta 32 fotogramas. Cada herramienta del optimizador hace uno.

## Transcripción

`TRANSCRIPTION_PROVIDER=auto` sigue este orden. Sin transcripción el análisis funciona, pero el hook verbal y el guion se evalúan solo con lo que se ve.

| Proveedor | Variables | Notas |
| --- | --- | --- |
| Deepgram | `DEEPGRAM_API_KEY`, `DEEPGRAM_MODEL` | |
| OpenAI | `OPENAI_API_KEY`, `OPENAI_TRANSCRIPTION_MODEL` | Usa la misma clave que la IA |
| whisper.cpp | `WHISPER_CPP_BIN`, `WHISPER_CPP_MODEL` | Corre en el servidor: sin costo y sin enviar el audio a terceros |

## Tendencias

| Fuente | Variables | Límites |
| --- | --- | --- |
| YouTube Data API v3 | `YOUTUBE_API_KEY` | Cuota diaria por proyecto; `search.list` tiene su propio cupo. Se consultan 5 nichos por mercado en cada ejecución, rotando |
| Google Trends (RSS) | ninguna | Es un feed público sin documentación formal: puede cambiar sin aviso. La API oficial de Google Trends tiene acceso limitado |
| TikTok Creative Center | ninguna | No ofrece una API pública. Se carga a mano o por CSV desde Administración → Tendencias |
| Instagram | ninguna | No hay API pública de tendencias. Entra por carga manual o por la investigación con IA |

Para YouTube: creá un proyecto en Google Cloud, habilitá *YouTube Data API v3* y generá una clave restringida a esa API.

## Cuentas de redes sociales

No hay conexión con cuentas y la aplicación lo dice. Los resultados reales se cargan a mano o por CSV en Estadísticas.

Las APIs oficiales de TikTok, Instagram y YouTube para leer métricas propias piden registrar una aplicación, pasar una revisión y el permiso de cada cuenta. El lugar para sumarlas es `services/publications.ts`: `savePublication` ya recibe el origen del dato.

## Almacenamiento, correo y base

| Qué | Variables |
| --- | --- |
| Disco local | `STORAGE_DRIVER=local`, `STORAGE_LOCAL_DIR` (la misma carpeta para web y worker) |
| S3, R2, MinIO o Supabase Storage | `STORAGE_DRIVER=s3`, `S3_*`, `S3_PUBLIC_ORIGIN` |
| Correo | `SMTP_URL`, `MAIL_FROM`. Sin SMTP, "Olvidé mi contraseña" no se muestra |
| PostgreSQL | `DATABASE_URL`, `DATABASE_SSL` |

La configuración de cada uno está en [DESPLIEGUE.md](DESPLIEGUE.md).

## Qué datos salen

| Destino | Qué recibe | Qué no recibe |
| --- | --- | --- |
| Proveedor de IA | Fotogramas, transcripción, mediciones, parámetros del análisis y perfil creativo | Archivo original, nombre, correo |
| Transcripción | Audio del video | Imagen, datos de la cuenta |
| Búsqueda web de la IA | El país y las categorías a investigar | Datos de personas o videos |
| YouTube y Google Trends | País y términos genéricos por nicho | Datos de personas o videos |
| Fuentes oficiales | Una visita de `ViralLabBot/1.0` | Todo lo demás |

VIRAL LAB no entrena modelos con el contenido de nadie. Las condiciones de retención de cada proveedor dependen de tu contrato con ellos: conviene reflejarlas en tu política de privacidad.

## Cuando un proveedor falla

| Situación | Qué pasa |
| --- | --- |
| Límite de uso, corte o demora | Reintento con espera creciente; después, el trabajo vuelve a la cola |
| Clave inválida o modelo inexistente | El análisis se cierra con un mensaje claro y devuelve los créditos |
| Respuesta que no cumple el esquema | Un intento más; si se repite, vuelve a la cola |
| Transcripción caída | El análisis sigue sin ella y lo aclara |
| Ajuste de tendencias caído | Quedan las razones de compatibilidad calculadas |
| Una fuente o un feed caído | Se registra en esa fuente y las demás siguen |

## Sumar un proveedor de IA

1. Implementá `AIProvider` (`src/server/ai/types.ts`): `generateObject` es obligatorio; `researchWeb`, opcional y solo si devuelve las páginas que visitó.
2. Agregalo al registro de `src/server/ai/index.ts` y sus variables a `src/server/env.ts` y `.env.example`.

El análisis, el optimizador y la investigación no cambian. Para transcripción, el contrato es `TranscriptionProvider` en `src/server/ai/transcription/index.ts`.
