import type { Reliability, SignalKind, SinglePlatform, TrendPlatform } from "@/lib/domain";

export interface SeedSource {
  slug: string; name: string; url: string; platform: TrendPlatform | "all";
  type: "newsroom" | "support" | "guidelines" | "creators" | "business" | "transparency" | "report" | "agency" | "api" | "feed" | "other";
  reliability: Reliability; adapter: "rss" | "webpage" | "manual"; notes?: string;
}

/** Punto de partida del registro. Se administra desde el panel: esto solo carga lo que todavía no existe. */
export const SEED_SOURCES: SeedSource[] = [
  // TikTok
  { slug: "tiktok-newsroom-recommends", name: "TikTok Newsroom · Cómo recomienda videos", url: "https://newsroom.tiktok.com/en-us/how-tiktok-recommends-videos-for-you", platform: "tiktok", type: "newsroom", reliability: "official", adapter: "webpage" },
  { slug: "tiktok-newsroom", name: "TikTok Newsroom", url: "https://newsroom.tiktok.com/es-latam", platform: "tiktok", type: "newsroom", reliability: "official", adapter: "webpage" },
  { slug: "tiktok-support-recommends", name: "TikTok Support · Cómo recomienda contenido", url: "https://support.tiktok.com/en/using-tiktok/exploring-videos/how-tiktok-recommends-content", platform: "tiktok", type: "support", reliability: "official", adapter: "webpage" },
  { slug: "tiktok-guidelines-fyf", name: "TikTok Community Guidelines · Elegibilidad para Para ti", url: "https://www.tiktok.com/community-guidelines/en/fyf-standards/", platform: "tiktok", type: "guidelines", reliability: "official", adapter: "webpage" },
  { slug: "tiktok-creator-academy", name: "TikTok Creator Academy · Sistema de recomendación", url: "https://www.tiktok.com/creator-academy/article/guidelines-recommendation-system-intro", platform: "tiktok", type: "creators", reliability: "official", adapter: "webpage" },
  { slug: "tiktok-creator-rewards", name: "TikTok Support · Creator Rewards", url: "https://support.tiktok.com/en/business-and-creator/creator-rewards-program/how-rewards-work", platform: "tiktok", type: "creators", reliability: "official", adapter: "webpage" },
  { slug: "tiktok-creative-center", name: "TikTok Creative Center", url: "https://ads.tiktok.com/business/creativecenter/", platform: "tiktok", type: "business", reliability: "official", adapter: "manual", notes: "No ofrece una API pública para sus rankings. Las tendencias se cargan a mano o por CSV desde el panel." },
  { slug: "tiktok-business", name: "TikTok for Business · Blog", url: "https://ads.tiktok.com/business/es/blog", platform: "tiktok", type: "business", reliability: "official", adapter: "webpage" },
  // Instagram / Meta
  { slug: "instagram-ranking", name: "Instagram · Ranking Explained", url: "https://about.instagram.com/blog/announcements/instagram-ranking-explained/", platform: "instagram_reels", type: "newsroom", reliability: "official", adapter: "webpage" },
  { slug: "instagram-original-content", name: "Instagram for Creators · Contenido original", url: "https://creators.instagram.com/original-content-guidelines", platform: "instagram_reels", type: "creators", reliability: "official", adapter: "webpage" },
  { slug: "instagram-eligibility", name: "Instagram for Creators · Elegibilidad para recomendaciones", url: "https://creators.instagram.com/blog/instagram-recommendations-eligibility-tips-creators", platform: "instagram_reels", type: "creators", reliability: "official", adapter: "webpage" },
  { slug: "instagram-best-practices", name: "Instagram Best Practices · Alcance", url: "https://creators.instagram.com/blog/tips-for-improving-your-reach", platform: "instagram_reels", type: "creators", reliability: "official", adapter: "webpage" },
  { slug: "instagram-creators-faq", name: "Instagram for Creators · Preguntas frecuentes", url: "https://creators.instagram.com/faq", platform: "instagram_reels", type: "creators", reliability: "official", adapter: "webpage" },
  { slug: "instagram-break-through", name: "Instagram for Creators · Distribución a cuentas de todos los tamaños", url: "https://creators.instagram.com/blog/helping-creators-of-all-sizes-break-through", platform: "instagram_reels", type: "creators", reliability: "official", adapter: "webpage" },
  { slug: "instagram-help-audio", name: "Instagram Help Center · Audios en tendencia", url: "https://help.instagram.com/637936641677566", platform: "instagram_reels", type: "support", reliability: "official", adapter: "webpage" },
  { slug: "meta-transparency-reels", name: "Meta Transparency Center · Reels", url: "https://transparency.meta.com/features/explaining-ranking/ig-reels-chaining/", platform: "instagram_reels", type: "transparency", reliability: "official", adapter: "webpage" },
  { slug: "meta-newsroom", name: "Meta Newsroom", url: "https://about.fb.com/feed/", platform: "instagram_reels", type: "newsroom", reliability: "official", adapter: "rss" },
  { slug: "meta-business", name: "Meta for Business · Novedades", url: "https://www.facebook.com/business/news", platform: "instagram_reels", type: "business", reliability: "official", adapter: "manual", notes: "Suele exigir sesión para la lectura completa: actualizar con carga manual." },
  // YouTube
  { slug: "youtube-shorts-help", name: "YouTube Help · Shorts y recomendaciones", url: "https://support.google.com/youtube/answer/11914225?hl=es", platform: "youtube_shorts", type: "support", reliability: "official", adapter: "webpage" },
  { slug: "youtube-recommendations-help", name: "YouTube Help · Sistema de recomendaciones", url: "https://support.google.com/youtube/answer/16559651?hl=es", platform: "youtube_shorts", type: "support", reliability: "official", adapter: "webpage" },
  { slug: "youtube-blog", name: "YouTube Official Blog", url: "https://blog.youtube/rss/", platform: "youtube_shorts", type: "newsroom", reliability: "official", adapter: "rss" },
  // Complementarias
  { slug: "social-media-today", name: "Social Media Today", url: "https://www.socialmediatoday.com/feeds/news/", platform: "all", type: "report", reliability: "secondary", adapter: "rss", notes: "Prensa especializada. Sirve para enterarse; la confirmación sale de la fuente oficial." },
  { slug: "later-blog", name: "Later · Informes de tendencias", url: "https://later.com/blog/", platform: "all", type: "agency", reliability: "secondary", adapter: "manual" },
];

export interface SeedSignal {
  slug: string; platform: SinglePlatform; kind: SignalKind; title: string; description: string; weightNote: string; source: string; url?: string; checkKey?: string;
}

const UNPUBLISHED = "La plataforma no publica cuánto pesa.";

/**
 * Resumen propio de documentación pública, tomado de extractos de búsqueda el 27/12/2026.
 * Se carga como "por confirmar" hasta que alguien abra la fuente y lo valide desde el panel.
 */
export const SEED_VERIFIED_AT = new Date("2026-12-27T12:00:00Z");
export const SEED_SIGNALS: SeedSignal[] = [
  // TikTok
  { slug: "tt-interactions", platform: "tiktok", kind: "interaction", title: "Interacciones con videos", description: "Los me gusta, compartidos y comentarios, y las cuentas con las que hay seguimiento mutuo, informan qué se recomienda.", weightNote: UNPUBLISHED, source: "tiktok-support-recommends" },
  { slug: "tt-watch", platform: "tiktok", kind: "retention", title: "Ver el video completo o saltearlo", description: "TikTok considera si la persona mira el video entero o lo saltea, y lo combina con la predicción de otras interacciones.", weightNote: "La plataforma dice que las interacciones suelen pesar más que otros datos, sin publicar cifras.", source: "tiktok-support-recommends" },
  { slug: "tt-content-info", platform: "tiktok", kind: "discovery", title: "Información del video", description: "Descripciones, sonidos, hashtags, cantidad de visualizaciones y país de publicación ayudan a ubicar el contenido.", weightNote: UNPUBLISHED, source: "tiktok-support-recommends" },
  { slug: "tt-user-info", platform: "tiktok", kind: "discovery", title: "Idioma, país y dispositivo", description: "La configuración de la persona se usa para que el sistema funcione bien, con menos influencia que las demás señales.", weightNote: "Declarada como señal de menor peso relativo, sin cifras.", source: "tiktok-support-recommends" },
  { slug: "tt-diversity", platform: "tiktok", kind: "recommendation", title: "Variedad en Para ti", description: "El feed evita mostrar dos videos seguidos con el mismo sonido o de la misma cuenta.", weightNote: "Es una regla de armado del feed, no una señal con peso.", source: "tiktok-newsroom-recommends" },
  { slug: "tt-search-value", platform: "tiktok", kind: "search", title: "Valor de búsqueda", description: "En el programa de recompensas, TikTok premia el contenido alineado con temas que la gente busca, además de la originalidad, la duración reproducida y el engagement.", weightNote: "Criterio del programa de recompensas. No implica un peso en Para ti.", source: "tiktok-creator-rewards" },
  { slug: "tt-elig-quality", platform: "tiktok", kind: "eligibility", title: "Calidad mínima para Para ti", description: "Los clips extremadamente cortos, las imágenes estáticas y el contenido hecho solo con GIF pueden quedar fuera de Para ti.", weightNote: "Es un criterio de elegibilidad: se cumple o no.", source: "tiktok-guidelines-fyf", checkKey: "not_static" },
  { slug: "tt-elig-original", platform: "tiktok", kind: "eligibility", title: "Contenido propio, sin marcas de agua", description: "El material reutilizado sin edición creativa, con marca de agua visible o logo superpuesto no es elegible para Para ti.", weightNote: "Es un criterio de elegibilidad: se cumple o no.", source: "tiktok-guidelines-fyf", checkKey: "no_watermark" },
  { slug: "tt-elig-qr", platform: "tiktok", kind: "eligibility", title: "Códigos QR", description: "Los videos con códigos QR por lo general no son elegibles para Para ti.", weightNote: "Es un criterio de elegibilidad: se cumple o no.", source: "tiktok-guidelines-fyf", checkKey: "no_qr" },
  { slug: "tt-practice-trim", platform: "tiktok", kind: "best_practice", title: "Recortar los momentos sin acción", description: "La academia de creadores recomienda mirar el tiempo de reproducción, sacar tramos lentos y usar cortes ágiles.", weightNote: "Es una recomendación, no una señal con peso publicado.", source: "tiktok-creator-academy" },
  // Instagram
  { slug: "ig-predictions", platform: "instagram_reels", kind: "recommendation", title: "Qué intenta predecir Reels", description: "Instagram estima cuán probable es que alguien comparta el reel, lo mire hasta el final, le dé me gusta o entre a la página del audio.", weightNote: UNPUBLISHED, source: "instagram-ranking" },
  { slug: "ig-watch", platform: "instagram_reels", kind: "retention", title: "Mirar hasta el final", description: "La probabilidad de ver el reel completo, y de mirarlo más que la mayoría de quienes lo vieron, es parte de las predicciones que ordenan el contenido.", weightNote: "Meta aclara que las señales y su importancia cambian con frecuencia.", source: "meta-transparency-reels" },
  { slug: "ig-share", platform: "instagram_reels", kind: "interaction", title: "Compartir, comentar y seguir", description: "Meta enumera compartir, comentar, seguir a la cuenta y usar el audio entre las acciones que intenta predecir.", weightNote: "Meta aclara que las señales y su importancia cambian con frecuencia.", source: "meta-transparency-reels" },
  { slug: "ig-small-audience", platform: "instagram_reels", kind: "discovery", title: "Primera distribución", description: "Un reel elegible se muestra primero a un grupo chico de personas que podrían disfrutarlo, sigan o no a la cuenta, y se amplía según su respuesta.", weightNote: UNPUBLISHED, source: "instagram-break-through" },
  { slug: "ig-elig-duration", platform: "instagram_reels", kind: "eligibility", title: "Hasta 3 minutos", description: "Para recomendarse a quienes no siguen la cuenta, el reel tiene que durar 3 minutos o menos.", weightNote: "Es un criterio de elegibilidad: se cumple o no.", source: "instagram-eligibility", checkKey: "max_180s" },
  { slug: "ig-elig-watermark", platform: "instagram_reels", kind: "eligibility", title: "Sin marcas de agua de terceros", description: "Los reels con marcas de agua o logos de otras apps se muestran menos en las recomendaciones.", weightNote: "Declarado como contenido menos visible, sin cifras.", source: "instagram-ranking", checkKey: "no_watermark" },
  { slug: "ig-elig-resolution", platform: "instagram_reels", kind: "eligibility", title: "Buena resolución", description: "Los reels de baja resolución se muestran menos en las recomendaciones.", weightNote: "Declarado como contenido menos visible, sin cifras.", source: "instagram-ranking", checkKey: "resolution" },
  { slug: "ig-elig-audio", platform: "instagram_reels", kind: "eligibility", title: "Con sonido", description: "Los reels sin audio se muestran menos en las recomendaciones.", weightNote: "Declarado como contenido menos visible, sin cifras.", source: "instagram-ranking", checkKey: "has_audio" },
  { slug: "ig-elig-borders", platform: "instagram_reels", kind: "eligibility", title: "Sin bordes", description: "Los reels con bordes se muestran menos en las recomendaciones.", weightNote: "Declarado como contenido menos visible, sin cifras.", source: "instagram-ranking", checkKey: "no_borders" },
  { slug: "ig-elig-text", platform: "instagram_reels", kind: "eligibility", title: "Imagen por encima del texto", description: "Los reels compuestos en su mayor parte por texto se muestran menos en las recomendaciones.", weightNote: "Declarado como contenido menos visible, sin cifras.", source: "instagram-ranking", checkKey: "not_mostly_text" },
  { slug: "ig-original", platform: "instagram_reels", kind: "eligibility", title: "Contenido original", description: "Sumar un borde, una marca de agua, subtítulos o un crédito a material ajeno no alcanza para que cuente como original.", weightNote: "Es un criterio de elegibilidad: se cumple o no.", source: "instagram-original-content" },
  { slug: "ig-practice-vertical", platform: "instagram_reels", kind: "best_practice", title: "Vertical 9:16", description: "Instagram recomienda video vertical a pantalla completa, sin bordes y con textos que no tapen la mayor parte de la imagen.", weightNote: "Es una recomendación, no una señal con peso publicado.", source: "instagram-creators-faq", checkKey: "vertical" },
  { slug: "ig-practice-3s", platform: "instagram_reels", kind: "best_practice", title: "Primeros tres segundos", description: "La guía para creadores sugiere captar la atención en los primeros tres segundos.", weightNote: "Es una recomendación, no una señal con peso publicado.", source: "instagram-creators-faq" },
  // YouTube
  { slug: "yt-viewed", platform: "youtube_shorts", kind: "recommendation", title: "Elegir ver o deslizar", description: "En Shorts se mira qué proporción de personas decide verlo en lugar de deslizar.", weightNote: UNPUBLISHED, source: "youtube-shorts-help" },
  { slug: "yt-duration", platform: "youtube_shorts", kind: "retention", title: "Duración y porcentaje reproducido", description: "La duración promedio de la reproducción y el porcentaje promedio visto son parte de las señales de rendimiento.", weightNote: UNPUBLISHED, source: "youtube-shorts-help" },
  { slug: "yt-personalization", platform: "youtube_shorts", kind: "discovery", title: "Personalización", description: "El orden combina el rendimiento del video con lo que cada persona suele mirar.", weightNote: UNPUBLISHED, source: "youtube-shorts-help" },
  { slug: "yt-no-format", platform: "youtube_shorts", kind: "best_practice", title: "Sin formato ni frecuencia preferidos", description: "YouTube afirma que su sistema no favorece un formato de video en particular ni exige una cantidad mínima de publicaciones.", weightNote: "Declaración de la plataforma.", source: "youtube-recommendations-help" },
  { slug: "yt-vertical", platform: "youtube_shorts", kind: "eligibility", title: "Vertical o cuadrado, hasta 3 minutos", description: "Para clasificarse como Short, el video tiene que ser vertical o cuadrado y durar hasta 3 minutos.", weightNote: "Es un criterio de elegibilidad: se cumple o no.", source: "youtube-shorts-help", checkKey: "max_180s" },
];
