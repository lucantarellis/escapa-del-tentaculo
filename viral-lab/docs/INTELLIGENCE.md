# Viral Intelligence Engine

Mantiene actualizado lo que VIRAL LAB sabe de cada plataforma y de lo que se está usando ahora. Cada análisis lo consulta en el momento y guarda una foto de lo consultado.

Código: `src/server/intelligence/`. Pruebas: `tests/unit/intelligence.test.ts` y `tests/integration/intelligence.test.ts`.

## Tareas programadas

Los horarios son de Buenos Aires y se cambian desde **Administración → Procesos**, donde también se fuerza una ejecución o se pausa.

| Tarea | Frecuencia inicial | Qué hace |
| --- | --- | --- |
| Fuentes oficiales | Todos los días, 06:17 | Lee cada fuente habilitada y compara con la lectura anterior |
| Tendencias | Cada 6 horas | Google Trends y YouTube Shorts; recalcula estados |
| Formatos y recursos creativos | Cada 12 horas | Investigación web con IA, siempre con enlace |
| Informe semanal | Lunes, 07:07 | Resume cambios, tendencias y huecos de información |
| Limpieza | Todos los días, 04:11 | Subidas abandonadas, capturas viejas, tendencias vencidas, trabajos trabados |

- **Reintentos:** hasta tres, con espera creciente desde dos minutos. Dos ejecuciones de la misma tarea nunca se pisan.
- **Registro:** cada ejecución guarda resultado, detalle por fuente e intento en `job_runs`.
- **Avisos:** si se agotan los reintentos, quienes administran reciben una notificación.
- **Recuperación:** si el worker estuvo apagado a la hora prevista, corre la tarea perdida al volver.
- **Mínimo:** 15 minutos entre ejecuciones, por respeto a sitios ajenos.

## Fuentes

La lista inicial está en `seed-data.ts` y se administra desde el panel.

| Plataforma | Fuentes |
| --- | --- |
| TikTok | Newsroom (2), Support, Community Guidelines, Creator Academy, Creator Rewards, TikTok for Business, Creative Center (manual) |
| Instagram | Ranking Explained, Contenido original, Elegibilidad, Best Practices, Preguntas frecuentes, Distribución, Help Center, Meta Transparency Center, Meta Newsroom, Meta for Business (manual) |
| YouTube | Ayuda de Shorts, Sistema de recomendaciones, Blog oficial |
| Complementarias | Social Media Today, Later (manual) |

Hay tres formas de actualizar una fuente:

- **RSS:** toma las entradas nuevas que hablan de recomendación, creadores o video corto.
- **Página:** extrae el texto y lo compara con la captura anterior. La primera lectura es la línea de base y no genera novedades.
- **Manual:** una persona carga el cambio desde el panel. Es el camino para sitios que no permiten lectura automática.

El lector se identifica como `ViralLabBot/1.0`, respeta `robots.txt`, usa `ETag` y `Last-Modified`, y visita las fuentes de a una. Si un sitio bloquea la lectura o necesita JavaScript, la fuente queda marcada y el panel lo explica. No hay scraping de contenido que requiera sesión ni endpoints privados.

## Niveles de confiabilidad

| Nivel | Qué es |
| --- | --- |
| Oficial | Publicado por la plataforma |
| Secundaria | Investigaciones y prensa especializada |
| Observación | Medido con datos públicos |
| Hipótesis | Interpretación de IA sin validar |

Una hipótesis nunca pisa un dato oficial ni una observación. Se convierte en otra cosa solo cuando una persona la confirma.

## Del cambio a la recomendación

1. La tarea detecta un cambio y lo registra una sola vez, gracias a una clave de deduplicación.
2. Si hay IA conectada, propone qué señales agregar, cuáles quedaron viejas y qué debería ajustar VIRAL LAB.
3. Las señales que salían de esa página pasan a "por revisar".
4. Una persona abre **Administración → Revisión de cambios**, elige qué aplicar y aprueba o rechaza.
5. Al aprobar, se actualizan las señales y se avisa a quienes corresponda. Los pesos del scoring no se tocan: eso pide una versión nueva.

### Señales

Cada señal guarda plataforma, tipo, fuente, vigencia, estado y qué dice la plataforma sobre su peso. Cuando no lo publica, queda escrito.

Las señales iniciales se redactaron a partir de lo que mostraban los buscadores sobre las páginas oficiales, porque el entorno de desarrollo no podía abrirlas. Por eso figuran "sin confirmar" y la IA recibe esa aclaración. **Antes de salir a producción, conviene abrir cada enlace en Administración → Señales y confirmar o corregir.**

## Tendencias

| Origen | Qué aporta | Confiabilidad |
| --- | --- | --- |
| Google Trends (RSS) | Búsquedas en alza por país | Observación |
| YouTube Data API | Temas que usan al menos tres canales distintos en Shorts, por país y nicho | Observación |
| Investigación con IA | Formatos, hooks, edición, tipografías, con el enlace donde se leyó | Hipótesis |
| Carga manual o CSV | Lo que se exporte de TikTok Creative Center u otra herramienta | La que indique quien carga |

En la investigación con IA, un enlace que el buscador no devolvió se descarta, igual que las notas viejas.

### Estados

Los decide una regla fija (`classify.ts`), nunca un modelo. Hacen falta **al menos 3 mediciones separadas por 48 horas**; hasta entonces la tendencia dice "sin datos suficientes" y explica qué falta.

| Estado | Regla |
| --- | --- |
| Emergente | Crece 8% diario o más y se detectó hace 10 días o menos |
| En crecimiento | Crece 3% diario o más |
| Popular | Estable |
| Saturada | Estable, con 21 días o más y todavía cerca de su pico |
| En descenso | Baja 3% diario o más |

Cada estado muestra los números que lo respaldan. La saturación es una estimación y sale de la misma serie.

### Carga por CSV

Columnas: `nombre, descripcion, plataforma, categoria, pais, ciudad, idioma, nichos, fuente, url, metrica, valor, audiencia, recomendacion`. Volver a importar la misma tendencia otro día suma una medición, y con tres el sistema puede clasificarla.

## Frescura

| Tipo de dato | Reciente hasta | Vencido después de |
| --- | ---: | ---: |
| Temas emergentes | 2 días | 7 días |
| Audios, memes y challenges | 3 días | 10 días |
| Otras tendencias | 7 días | 21 días |
| Señales de plataforma | 45 días | 180 días |

La interfaz muestra fecha, fuente, mercado y confiabilidad en cada recomendación, y avisa cuando un dato envejeció.

## Mercado

El inicial es Argentina, en español rioplatense. Cada persona elige el suyo en Configuración, y las tareas consultan todos los mercados en uso.

Una tendencia medida en otro país se puede mostrar, pero nunca llega a compatibilidad alta y aclara que no hay datos del mercado propio.

## Compatibilidad con un video

`matching.ts` cruza cada tendencia vigente con el video y suma puntos por nicho (hasta 35), plataforma (25), mercado (20), estado (12), perfil del creador (8) y frescura (5). Restan la saturación, el descenso, los datos vencidos y los mercados ajenos. Que algo sea popular no alcanza: si no coincide el nicho, se descarta.

Con las ocho mejores, la IA explica cómo aplicarlas a ese video. Puede bajar la compatibilidad calculada, nunca subirla.

El resultado responde "Por qué me recomendás este formato?" con la tendencia, los datos usados, la relación con el video y la antigüedad de la información.

## Alertas

Hay seis tipos: cambios importantes, elegibilidad, tendencias del nicho, formatos que crecen, recomendaciones obsoletas y oportunidades. Cada persona filtra por plataforma y categoría en Configuración. Las de tendencias solo llegan si coinciden el nicho y el mercado.

## Sumar una plataforma

1. Agregala en `PLATFORMS` y `SINGLE_PLATFORMS` (`src/lib/domain.ts`), y en `TREND_PLATFORMS`. TypeScript marca lo que falte completar.
2. Cargá sus fuentes y señales en `seed-data.ts` y corré `npm run db:seed`. La carga inicial no pisa lo que ya se editó.
3. Si tiene una fuente de tendencias con API, escribí un adaptador que devuelva `TrendInput[]` en `adapters/trends.ts` y sumalo en `syncTrends`.
4. Si una regla se puede chequear sobre el archivo, agregala en `scoring/eligibility.ts` y vinculala con `checkKey` a su señal.

El análisis, la interfaz, las alertas y el scoring leen de ese catálogo.
