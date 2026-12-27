# VIRAL LAB

**Your content, optimized.**

VIRAL LAB analiza un video antes de publicarlo en TikTok, Instagram Reels o YouTube Shorts. Mide el archivo, lo mira y lo escucha con IA, lo cruza con lo que se sabe hoy de cada plataforma y devuelve un diagnóstico con segundos concretos y cambios concretos.

## Qué hace

| Sección | Para qué sirve |
| --- | --- |
| **Dashboard** | Promedio, evolución, mejores videos y *Your Content Insights*, calculados con el historial propio |
| **Analizar video** | Subida directa de MP4, MOV o WebM, con plataforma, objetivo, categoría, audiencia e intención |
| **Resultados** | Score de 0 a 100 con rango, 12 categorías con evidencia, prioridades, elegibilidad y contexto usado |
| **Timeline Analyzer** | Intervalos que salen de cortes, frases y silencios reales, cada uno reproducible |
| **OPTIMIZE MY VIDEO** | Hooks, guion, estructura, subtítulos, CTA, descripciones, SEO y portada |
| **Comparador A/B** | Dos versiones frente a frente para un mismo objetivo |
| **Viral Intelligence** | Cambios de plataforma, tendencias, audios, hooks, edición, nichos, oportunidades e informe semanal |
| **Biblioteca, Estadísticas y Perfil** | Historial, resultados reales después de publicar y contexto del creador |
| **Administración** | Fuentes, señales, cambios por aprobar, tendencias, versiones de scoring, tareas y cuentas |

La demo pública está en `/demo`. Las mediciones y el cálculo del score son reales; la evaluación es un ejemplo redactado de antemano, y la página lo aclara. No llama a ninguna IA.

## Ponerlo en marcha

Hace falta Node 22, PostgreSQL 15 o superior y FFmpeg.

```bash
cp .env.example .env          # completá DATABASE_URL, BETTER_AUTH_SECRET y ADMIN_EMAILS
npm install
npm run db:migrate            # crea las tablas
npm run db:seed               # fuentes, señales, versiones de scoring y horarios

npm run dev                   # http://localhost:3000
npm run worker:dev            # en otra terminal: procesa análisis y tareas programadas
```

El worker es obligatorio: sin él, los videos quedan en cola.

Con Docker, todo junto:

```bash
cp .env.example .env          # alcanza con BETTER_AUTH_SECRET y ADMIN_EMAILS
docker compose up --build
```

La primera cuenta que se registre con un correo de `ADMIN_EMAILS` queda como administradora. Registrala antes de abrir la aplicación al público.

## Conectar la IA

Sin una clave, VIRAL LAB mide el archivo (cortes, volumen, silencios, resolución) y lo dice con claridad: no pone score ni inventa un diagnóstico, y devuelve los créditos. Para el análisis completo:

```bash
ANTHROPIC_API_KEY=...         # análisis, optimizador e investigación de formatos
DEEPGRAM_API_KEY=...          # transcripción (u OPENAI_API_KEY, o whisper.cpp local)
YOUTUBE_API_KEY=...           # tendencias de Shorts con la API oficial
```

También funciona con OpenAI, APIs compatibles y Gemini. El detalle, los límites y los permisos de cada uno están en [docs/PROVEEDORES.md](docs/PROVEEDORES.md).

## Comandos

| Comando | Qué hace |
| --- | --- |
| `npm run dev` / `npm run worker:dev` | Desarrollo con recarga |
| `npm run build` / `npm start` / `npm run worker` | Producción |
| `npm run db:generate` | Genera una migración a partir de `src/server/db/schema.ts` |
| `npm run lint` / `npm run typecheck` | Estilo y tipos |
| `npm run test:unit` | Scoring, clasificación de tendencias, segmentos, validaciones |
| `npm run test:integration` | Base real, FFmpeg real y un servidor que imita la API de IA |
| `npm run test:e2e` | Navegador real contra el build de producción (corré `npm run build` antes) |

Las pruebas de integración y de navegador crean sus propias bases (`viral_lab_test*` y `viral_lab_e2e_test`) y nunca tocan la de trabajo. Usan `postgres://viral:viral@localhost:5432`, o las direcciones que indiques en `TEST_DATABASE_URL` y `E2E_DATABASE_URL`, con un usuario que tenga permiso `CREATEDB`.

## Documentación

- [Arquitectura](docs/ARQUITECTURA.md): capas, flujo de un análisis, base de datos, seguridad y errores
- [Scoring](docs/SCORING.md): cómo se calcula cada punto y cómo se cambian los pesos
- [Viral Intelligence Engine](docs/INTELLIGENCE.md): fuentes, frecuencias, clasificación, aprobación y plataformas nuevas
- [Proveedores](docs/PROVEEDORES.md): claves, límites y qué datos salen hacia cada servicio
- [Despliegue](docs/DESPLIEGUE.md): Docker, Supabase, almacenamiento S3 y lista de control

## Qué falta

- **Plan Business:** equipos, varias marcas y gestión de clientes. En la aplicación figuran como "en desarrollo".
- **Pagos:** los planes y los créditos funcionan, pero el plan lo cambia una persona administradora. No hay cobro.
- **Métricas automáticas:** los resultados se cargan a mano o por CSV. Las APIs oficiales de cada red piden una app aprobada y el permiso de cada cuenta.
- **Señales iniciales por confirmar:** la base arranca con lo que mostraban los buscadores sobre las páginas oficiales. Cada señal figura "sin confirmar" hasta que una persona la revisa contra el documento.
