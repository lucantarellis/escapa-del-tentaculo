# Scoring

La IA observa y el código calcula. El modelo califica criterios chicos con evidencia; el número final sale siempre de la misma cuenta, así que dos análisis con las mismas calificaciones dan el mismo score.

Código: `src/server/scoring/`. Pruebas: `tests/unit/scoring.test.ts`.

## De un criterio al score

1. **Criterios.** Cada una de las 11 categorías evaluadas tiene una lista cerrada de criterios (`src/lib/domain.ts`). La IA les pone de 0 a 4 y cita qué vio y en qué segundo. Sin evidencia, el criterio queda sin nota.
2. **Mediciones.** Lo que se puede medir no se opina: resolución, volumen integrado y silencios se calculan con FFmpeg y reemplazan la nota de la IA (`measured.ts`).
3. **Categoría.** Promedio de sus criterios, llevado a 0–100. Hacen falta al menos dos criterios con nota; si no, la categoría dice "sin evidencia suficiente" y no puntúa.
4. **Pesos.** `base × objetivo × categoría`, con el multiplicador acotado entre 0,25 y 2,5, y todo reescalado a 100.
5. **Score.** Suma ponderada de las categorías que aplican.

Lo que no corresponde al video no resta. Un video sin voz no pierde puntos por el hook verbal: ese peso se reparte entre las demás categorías.

## Pesos iniciales

| Categoría | Peso |
| --- | ---: |
| Hook visual y verbal | 15 (7,5 + 7,5) |
| Retención y ritmo | 15 |
| Storytelling | 10 |
| Calidad visual | 10 |
| Audio | 5 |
| Subtítulos | 5 |
| Engagement | 10 |
| Autenticidad | 10 |
| Descubrimiento y SEO | 10 |
| CTA | 10 |

La tabla del pedido suma 100 sin contar **Potencial de rendimiento**, la categoría 12. Se deriva de hook, retención, engagement, descubrimiento y elegibilidad, y se muestra aparte con peso 0 para no contar dos veces lo mismo. Es una estimación razonada y la interfaz aclara que no es una probabilidad de viralizarse.

Los multiplicadores por objetivo y categoría son un criterio editorial de VIRAL LAB. Ninguna plataforma publica los pesos de su algoritmo.

## Precisión

- Las categorías se muestran de 5 en 5.
- El score general lleva un rango. Cada categoría aporta un margen según la confianza de su evaluación: 4 puntos si es alta, 7 si es media, 12 si es baja.
- La confianza general sale de ese margen: hasta 5,5 es alta, hasta 8,5 es media.

## Cinco lecturas separadas

El resultado no mezcla cosas distintas en un solo número:

| Lectura | De dónde sale |
| --- | --- |
| Calidad técnica | Categorías visual, audio y subtítulos |
| Calidad creativa | Hooks, retención, storytelling, engagement, autenticidad y CTA |
| Compatibilidad con tendencias | Cruce con el radar (ver [INTELLIGENCE.md](INTELLIGENCE.md#compatibilidad-con-un-video)) |
| Compatibilidad con recomendaciones | Chequeos de elegibilidad respaldados por una señal vigente |
| Rendimiento real | Solo si se cargan resultados después de publicar |

## Versiones

Cada plataforma tiene su versión activa (`scoring_versions`) con pesos, cambios, categorías modificadas y señales que la respaldan. Cada análisis guarda con qué versión se calculó.

Para cambiar los pesos: **Administración → Versiones de scoring → Crear borrador**, editarlo, guardarlo y activarlo. Los pesos base tienen que sumar 100. Activar una versión archiva la anterior y no recalcula los análisis viejos.

Ningún proceso automático modifica pesos. Un cambio detectado en una fuente genera una propuesta y ahí se queda hasta que alguien la aprueba.

## Agregar un criterio o una categoría

- **Criterio:** sumalo a la categoría en `src/lib/domain.ts`. El esquema de la IA y la interfaz lo toman de ahí. Si se puede medir, agregá la regla en `measured.ts`.
- **Categoría:** además necesita un peso en `weights.ts` y una versión nueva de scoring para cada plataforma.
