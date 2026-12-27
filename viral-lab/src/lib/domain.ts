/**
 * Vocabulario del dominio. Se comparte entre navegador, API y worker:
 * no puede importar nada de servidor.
 */

export const PLATFORMS = {
  tiktok: { label: "TikTok", short: "TT" },
  instagram_reels: { label: "Instagram Reels", short: "IG" },
  youtube_shorts: { label: "YouTube Shorts", short: "YT" },
  multi: { label: "Varias plataformas", short: "Multi" },
} as const;
export type Platform = keyof typeof PLATFORMS;
export type SinglePlatform = Exclude<Platform, "multi">;
export const PLATFORM_KEYS = Object.keys(PLATFORMS) as Platform[];
export const SINGLE_PLATFORMS: SinglePlatform[] = ["tiktok", "instagram_reels", "youtube_shorts"];

export function expandPlatform(platform: Platform): SinglePlatform[] {
  return platform === "multi" ? SINGLE_PLATFORMS : [platform];
}

export const GOALS = {
  views: "Conseguir visualizaciones",
  followers: "Crecer y conseguir seguidores",
  comments: "Generar comentarios",
  shares: "Conseguir compartidos",
  saves: "Conseguir guardados",
  sales: "Vender productos o servicios",
  personal_brand: "Construir marca personal",
  educate: "Educar",
  community: "Crear comunidad",
} as const;
export type Goal = keyof typeof GOALS;
export const GOAL_KEYS = Object.keys(GOALS) as Goal[];

export const CONTENT_CATEGORIES = {
  lifestyle: "Lifestyle",
  vlog: "Vlog",
  storytime: "Storytime",
  tutorial: "Tutorial",
  educational: "Educativo",
  entertainment: "Entretenimiento",
  humor: "Humor",
  fashion: "Moda",
  beauty: "Belleza",
  fitness: "Fitness",
  food: "Gastronomía",
  travel: "Viajes",
  motherhood: "Maternidad",
  entrepreneurship: "Emprendimiento",
  advertising: "Publicidad",
  personal_brand: "Marca personal",
  other: "Otro",
} as const;
export type ContentCategory = keyof typeof CONTENT_CATEGORIES;
export const CONTENT_CATEGORY_KEYS = Object.keys(CONTENT_CATEGORIES) as ContentCategory[];

export const AUDIENCES = {
  new: "Audiencia nueva",
  followers: "Seguidores actuales",
  both: "Ambas",
} as const;
export type Audience = keyof typeof AUDIENCES;
export const AUDIENCE_KEYS = Object.keys(AUDIENCES) as Audience[];

/** Las 12 categorías del análisis y los criterios que las componen. */
export const SCORE_CATEGORIES = {
  hook_visual: {
    label: "Hook visual",
    question: "La primera imagen frena el scroll?",
    dimension: "creative",
    criteria: {
      first_frame: "Primer fotograma",
      first_second: "Primer segundo",
      initial_motion: "Movimiento inicial",
      composition: "Composición",
      contrast: "Contraste",
      visual_curiosity: "Curiosidad visual",
      unexpected: "Elementos inesperados",
      scroll_stop: "Capacidad de detener el scroll",
      visual_clarity: "Claridad visual",
    },
  },
  hook_script: {
    label: "Hook de guion",
    question: "La primera frase da un motivo para quedarse?",
    dimension: "creative",
    criteria: {
      first_line: "Primera frase",
      curiosity: "Curiosidad",
      identification: "Identificación",
      promise: "Promesa",
      open_question: "Preguntas abiertas",
      originality: "Originalidad",
      clarity: "Claridad",
      opening_strength: "Fuerza de apertura",
    },
  },
  retention: {
    label: "Retención y ritmo",
    question: "Hay motivos para seguir mirando en cada tramo?",
    dimension: "creative",
    criteria: {
      transitions: "Momentos de transición",
      repetition: "Escenas repetitivas",
      dead_time: "Tiempos muertos",
      shot_length: "Duración de planos",
      narrative_speed: "Velocidad narrativa",
      stimulus_change: "Cambios de estímulo",
      drop_risk: "Posibles momentos de abandono",
      promise_delivery: "Entrega de la promesa inicial",
    },
  },
  storytelling: {
    label: "Storytelling",
    question: "La historia avanza y cierra?",
    dimension: "creative",
    criteria: {
      introduction: "Introducción",
      development: "Desarrollo",
      climax: "Clímax",
      resolution: "Resolución",
      coherence: "Coherencia narrativa",
      emotional_connection: "Conexión emocional",
      expectation: "Expectativa",
      satisfying_end: "Final satisfactorio",
    },
  },
  visual_quality: {
    label: "Calidad visual",
    question: "La imagen está a la altura del mensaje?",
    dimension: "technical",
    criteria: {
      lighting: "Iluminación",
      composition: "Composición",
      framing: "Encuadres",
      stability: "Estabilidad",
      image_quality: "Calidad de imagen",
      color_grading: "Color grading",
      shot_variety: "Variedad de planos",
      aesthetic_consistency: "Consistencia estética",
      transitions: "Transiciones",
    },
  },
  audio: {
    label: "Audio y música",
    question: "Se escucha bien y suma?",
    dimension: "technical",
    criteria: {
      voice_clarity: "Claridad de voz",
      volume: "Volumen",
      music: "Música",
      noise: "Ruido",
      sync: "Sincronización",
      effects: "Efectos",
      silences: "Silencios",
      voice_music_balance: "Balance entre voz y música",
    },
  },
  captions: {
    label: "Subtítulos y textos",
    question: "Se entiende sin sonido?",
    dimension: "technical",
    criteria: {
      typography: "Tipografía",
      size: "Tamaño",
      contrast: "Contraste",
      legibility: "Legibilidad",
      sync: "Sincronización",
      spelling: "Ortografía",
      hierarchy: "Jerarquía",
      text_amount: "Cantidad de texto",
      placement: "Ubicación",
      safe_zones: "Zonas seguras de las plataformas",
    },
  },
  engagement: {
    label: "Engagement",
    question: "Da ganas de comentar, guardar o mandar?",
    dimension: "creative",
    criteria: {
      comments: "Comentarios",
      shares: "Compartidos",
      saves: "Guardados",
      identification: "Identificación",
      conversation: "Conversación",
      debate: "Debate",
      emotional_interaction: "Interacción emocional",
    },
  },
  authenticity: {
    label: "Autenticidad e identidad",
    question: "Se reconoce quién lo hizo?",
    dimension: "creative",
    criteria: {
      personality: "Personalidad",
      naturalness: "Naturalidad",
      differentiation: "Diferenciación",
      brand_coherence: "Coherencia de marca",
      originality: "Originalidad",
      closeness: "Cercanía",
      style_consistency: "Consistencia de estilo",
    },
  },
  discovery: {
    label: "Descubrimiento y SEO social",
    question: "La plataforma entiende de qué trata?",
    dimension: "platform",
    criteria: {
      spoken_keywords: "Palabras clave habladas",
      onscreen_text: "Textos en pantalla",
      topic_clarity: "Claridad temática",
      contextualization: "Contextualización",
      search_potential: "Potencial de búsqueda",
      niche_relevance: "Relevancia para el nicho",
      platform_fit: "Compatibilidad con la plataforma",
    },
  },
  cta: {
    label: "CTA y conversión",
    question: "Queda claro qué hacer después?",
    dimension: "creative",
    criteria: {
      exists: "Existencia del CTA",
      clarity: "Claridad",
      naturalness: "Naturalidad",
      goal_coherence: "Coherencia con el objetivo",
      action_power: "Capacidad de generar acción",
      placement: "Ubicación dentro del video",
    },
  },
  performance: {
    label: "Potencial de rendimiento",
    question: "Cómo se combinan fortalezas y debilidades?",
    dimension: "derived",
    criteria: {},
  },
} as const satisfies Record<string, { label: string; question: string; dimension: string; criteria: Record<string, string> }>;

export type ScoreCategory = keyof typeof SCORE_CATEGORIES;
export const SCORE_CATEGORY_KEYS = Object.keys(SCORE_CATEGORIES) as ScoreCategory[];
/** `performance` se deriva de las demás; la IA evalúa las otras once. */
export type EvaluatedCategory = Exclude<ScoreCategory, "performance">;
export const EVALUATED_CATEGORIES = SCORE_CATEGORY_KEYS.filter((k) => k !== "performance") as EvaluatedCategory[];

export function criteriaOf(category: ScoreCategory): Record<string, string> {
  return SCORE_CATEGORIES[category].criteria;
}

/** Niveles de calidad: desde qué puntaje empieza cada uno. */
export const SCORE_LEVELS = [
  { from: 0, label: "Para rearmar" },
  { from: 40, label: "En desarrollo" },
  { from: 60, label: "Sólido" },
  { from: 75, label: "Muy bueno" },
  { from: 88, label: "Excepcional" },
] as const;
export const scoreLevel = (score: number): string => SCORE_LEVELS.findLast((l) => score >= l.from)?.label ?? SCORE_LEVELS[0].label;

export const SEGMENT_VERDICTS = {
  strong: { label: "Fuerte", tone: "positive" },
  good: { label: "Funciona", tone: "positive-soft" },
  neutral: { label: "Neutro", tone: "neutral" },
  weak: { label: "Pierde fuerza", tone: "warning" },
  critical: { label: "Problema", tone: "danger" },
} as const;
export type SegmentVerdict = keyof typeof SEGMENT_VERDICTS;

export const PRIORITIES = { high: "Alta", medium: "Media", low: "Baja", none: "Sin acción" } as const;
export type Priority = keyof typeof PRIORITIES;

export const CONFIDENCE = { high: "Alta", medium: "Media", low: "Baja" } as const;
export type Confidence = keyof typeof CONFIDENCE;

export const ANALYSIS_STAGES = [
  { key: "validate", label: "Validando el archivo", hint: "Contenedor, códecs y duración" },
  { key: "measure", label: "Midiendo imagen y sonido", hint: "Cortes, movimiento, luz, volumen y silencios" },
  { key: "transcribe", label: "Transcribiendo la voz", hint: "Qué se dice y en qué momento" },
  { key: "frames", label: "Armando la línea de tiempo", hint: "Intervalos y fotogramas representativos" },
  { key: "understand", label: "Entendiendo el contenido", hint: "Tema, formato y textos en pantalla" },
  { key: "intelligence", label: "Consultando información vigente", hint: "Señales de plataforma y tendencias del mercado" },
  { key: "evaluate", label: "Evaluando 11 categorías", hint: "Cada criterio con su evidencia" },
  { key: "score", label: "Calculando el score", hint: "Pesos por plataforma, objetivo y categoría" },
] as const;
export type AnalysisStage = (typeof ANALYSIS_STAGES)[number]["key"];

export type AnalysisStatus = "queued" | "processing" | "completed" | "technical_only" | "failed";

export const MARKETS = {
  AR: { label: "Argentina", language: "es", variant: "español rioplatense" },
  UY: { label: "Uruguay", language: "es", variant: "español rioplatense" },
  CL: { label: "Chile", language: "es", variant: "español chileno" },
  MX: { label: "México", language: "es", variant: "español mexicano" },
  CO: { label: "Colombia", language: "es", variant: "español colombiano" },
  ES: { label: "España", language: "es", variant: "español peninsular" },
  US: { label: "Estados Unidos", language: "en", variant: "inglés estadounidense" },
  BR: { label: "Brasil", language: "pt", variant: "portugués brasileño" },
} as const;
export type Market = keyof typeof MARKETS;
export const LANGUAGES: Record<string, string> = { es: "Español", en: "Inglés", pt: "Portugués" };
export const MARKET_KEYS = Object.keys(MARKETS) as Market[];
export const GLOBAL_MARKET = "GLOBAL";
export function marketLabel(code: string): string {
  if (code === GLOBAL_MARKET) return "Global";
  return MARKETS[code as Market]?.label ?? code;
}

/* ------------------------------------------------------------------ */
/* Viral Intelligence                                                  */
/* ------------------------------------------------------------------ */

export const TREND_CATEGORIES = {
  viral_audio: "Audios virales",
  visual_hook: "Hooks visuales",
  verbal_hook: "Hooks verbales",
  storytelling_format: "Formatos de storytelling",
  transition: "Transiciones",
  editing_style: "Estilos de edición",
  typography: "Tipografías",
  subtitles: "Subtítulos",
  meme: "Memes",
  challenge: "Challenges",
  emerging_topic: "Temáticas emergentes",
  audiovisual_resource: "Recursos audiovisuales",
  visual_aesthetic: "Estéticas visuales",
  lifestyle_format: "Formatos de lifestyle",
  educational_format: "Formatos educativos",
  commercial: "Tendencias comerciales",
} as const;
export type TrendCategory = keyof typeof TREND_CATEGORIES;
export const TREND_CATEGORY_KEYS = Object.keys(TREND_CATEGORIES) as TrendCategory[];

export const TREND_STATES = {
  emerging: "Emergente",
  growing: "En crecimiento",
  popular: "Popular",
  saturated: "Saturada",
  declining: "En descenso",
} as const;
export type TrendState = keyof typeof TREND_STATES;

/** Dónde se observó una tendencia. `web` = búsquedas generales, fuera de las redes. */
export const TREND_PLATFORMS = {
  tiktok: "TikTok",
  instagram_reels: "Instagram Reels",
  youtube_shorts: "YouTube Shorts",
  youtube: "YouTube",
  web: "Búsquedas web",
} as const;
export type TrendPlatform = keyof typeof TREND_PLATFORMS;
export const TREND_PLATFORM_KEYS = Object.keys(TREND_PLATFORMS) as TrendPlatform[];

export const RELIABILITY = {
  official: { label: "Fuente oficial", description: "Publicado directamente por la plataforma." },
  secondary: { label: "Fuente secundaria", description: "Investigaciones y análisis de terceros." },
  observation: { label: "Observación", description: "Detectado a partir de datos públicos." },
  hypothesis: { label: "Hipótesis", description: "Interpretación de IA que requiere validación." },
} as const;
export type Reliability = keyof typeof RELIABILITY;
export const RELIABILITY_KEYS = Object.keys(RELIABILITY) as Reliability[];

export const SIGNAL_KINDS = {
  recommendation: "Señales de recomendación",
  interaction: "Señales de interacción",
  retention: "Señales de retención",
  discovery: "Señales de descubrimiento",
  search: "Señales de búsqueda",
  eligibility: "Criterios de elegibilidad",
  best_practice: "Recomendaciones oficiales",
} as const;
export type SignalKind = keyof typeof SIGNAL_KINDS;
export const SIGNAL_KIND_KEYS = Object.keys(SIGNAL_KINDS) as SignalKind[];

export const ALERT_KINDS = {
  platform_change: "Cambios importantes en recomendaciones",
  eligibility_change: "Cambios de elegibilidad",
  trend_niche: "Tendencias relevantes para mi nicho",
  trend_growing: "Formatos que empiezan a crecer",
  obsolete: "Recomendaciones que quedaron obsoletas",
  opportunity: "Nuevas oportunidades de contenido",
} as const;
export type AlertKind = keyof typeof ALERT_KINDS;
export const ALERT_KIND_KEYS = Object.keys(ALERT_KINDS) as AlertKind[];

/* ------------------------------------------------------------------ */
/* Optimizador                                                         */
/* ------------------------------------------------------------------ */

export const OPTIMIZER_TOOLS = {
  hooks: { label: "Hook Generator", description: "Diez aperturas alternativas: visuales, verbales, de texto y emocionales." },
  script: { label: "Script Rewriter", description: "El mismo mensaje y la misma voz, con un guion más ajustado." },
  structure: { label: "Video Structure", description: "Nuevo orden de escenas, qué cortar y qué destacar." },
  subtitles: { label: "Subtitle Optimizer", description: "Tipografía, tamaño, color, jerarquía y posición." },
  cta: { label: "CTA Generator", description: "Llamados a la acción según el objetivo elegido." },
  captions: { label: "Caption Generator", description: "Una descripción pensada para cada plataforma." },
  seo: { label: "Hashtag & SEO Assistant", description: "Palabras clave y hashtags con su intención de búsqueda." },
  cover: { label: "Cover Analyzer", description: "El mejor fotograma de portada y cómo trabajarlo." },
} as const;
export type OptimizerTool = keyof typeof OPTIMIZER_TOOLS;
export const OPTIMIZER_TOOL_KEYS = Object.keys(OPTIMIZER_TOOLS) as OptimizerTool[];

export const ACCEPTED_VIDEO = {
  "video/mp4": [".mp4", ".m4v"],
  "video/quicktime": [".mov"],
  "video/webm": [".webm"],
} as const;
export type AcceptedMime = keyof typeof ACCEPTED_VIDEO;
