import type { ContentProfile } from "@/lib/types";
import type { RawEvaluation } from "@/server/analysis/schemas";

/**
 * Evaluación de ejemplo, redactada de antemano a partir de los fotogramas y las mediciones del video. La interfaz lo aclara siempre.
 * Tiene la misma forma que devuelve la IA y pasa por el mismo saneado y el mismo cálculo de score.
 */
export const profile: ContentProfile = {
  topic: "Tres errores al regar plantas de interior",
  summary: "Animación ilustrada que enumera tres errores de riego, muestra cómo se recupera la planta y cierra con una frase para recordar.",
  format: "Lista de errores con antes y después",
  detectedCategory: "educational", niches: ["educational", "lifestyle"], aesthetic: "Ilustración plana con colores plenos", language: "es",
  peopleOnScreen: false, hasSpeech: false, hasOnScreenText: true, hasMusic: "yes", hookType: "text_led", hasCta: true,
  onScreenText: [
    { time: 1.4, text: "ESTÁS MATANDO TU PLANTA" }, { time: 4.55, text: "ERROR 1. Regar por calendario" }, { time: 5.5, text: "Meté el dedo en la tierra. Seca a 2 cm: regá." },
    { time: 7.95, text: "ERROR 2. Agua de más. La raíz se ahoga" }, { time: 12.5, text: "ERROR 3. Maceta sin drenaje, con ocho líneas de explicación" },
    { time: 17.3, text: "Así revive en 10 días" }, { time: 21.1, text: "Regar menos, mirar más. guardalo para el próximo riego" },
  ],
  flags: { watermark: false, qrCode: false, borders: false, mostlyText: false, flagsEvidence: "" },
};

type Criterion = RawEvaluation["categories"][number]["criteria"][number];
const c = (key: string, rating: 0 | 1 | 2 | 3 | 4, evidence: string, ...timestamps: number[]): Criterion => ({ key, rating: String(rating) as Criterion["rating"], evidence, timestamps });

export const evaluation: RawEvaluation = {
  summary: "La apertura es muy buena: acusa, muestra el problema y se entiende sin sonido. Los dos primeros errores se explican con una imagen cada uno. El tercero rompe el ritmo con casi seis segundos de texto chico, quieto y en silencio, justo antes de la mejor escena. El cierre pide guardar el video, pero en un lugar donde casi nadie lo va a leer.",
  categories: [
    { key: "hook_visual", applicable: true, notApplicableReason: null, confidence: "high", summary: "Fondo amarillo pleno, una planta que se marchita y el texto entrando por golpes. Se entiende en menos de un segundo.",
      criteria: [
        c("first_frame", 3, "Abre con la planta entera sobre amarillo y la primera palabra en pantalla.", 0), c("first_second", 4, "Las tres líneas del título entran en 0,6 segundos.", 0.5), c("initial_motion", 4, "La planta tiembla y las hojas cambian de verde a marrón.", 0, 1.4),
        c("composition", 3, "El título ocupa el tercio superior y la planta el centro. Una hoja queda detrás de \"TU\".", 1.4), c("contrast", 4, "Texto verde oscuro sobre amarillo.", 1.4), c("visual_curiosity", 3, "Las gotas caen mientras la planta empeora: la imagen contradice lo esperable.", 1), c("scroll_stop", 4, "Color pleno, movimiento y texto grande al mismo tiempo.", 0.5), c("visual_clarity", 4, "Un solo objeto y una sola frase.", 1.4),
      ], strengths: ["El problema se ve antes de leerlo", "Color y contraste muy altos"], weaknesses: [] },
    { key: "hook_script", applicable: true, notApplicableReason: null, confidence: "medium", summary: "\"Estás matando tu planta\" interpela y genera culpa útil. Le falta anticipar que hay solución.",
      criteria: [
        c("first_line", 4, "\"ESTÁS MATANDO TU PLANTA\" va directo a la persona.", 0.6), c("curiosity", 3, "Deja la pregunta de qué se está haciendo mal.", 0.6), c("identification", 4, "Es una experiencia común para quien tiene plantas en casa.", 0.6), c("promise", 2, "No dice que son tres errores ni que la planta se recupera.", 1.4), c("originality", 2, "La fórmula de la acusación es conocida en el nicho.", 0.6), c("clarity", 4, "Tres palabras y media, sin vueltas.", 0.6), c("opening_strength", 4, "Frase y dibujo dicen lo mismo a la vez.", 0.6),
      ], strengths: ["Habla en segunda persona desde la primera palabra"], weaknesses: ["No anticipa la recuperación, que es la mejor escena"] },
    { key: "retention", applicable: true, notApplicableReason: null, confidence: "high", summary: "Buen ritmo hasta el segundo 9,6. El tercer error detiene todo durante casi seis segundos.",
      criteria: [
        c("transitions", 3, "Cada error cambia por completo de color.", 2.8, 6.3, 9.6), c("repetition", 3, "Los dos primeros errores usan recursos distintos.", 2.8, 6.3), c("dead_time", 0, "Entre 9,7 y 15,4 no se mueve nada y la música se corta.", 9.7, 15.4), c("shot_length", 2, "El plano más largo dura 5,9 segundos y es el que menos cambia.", 9.6), c("narrative_speed", 2, "Pasa de una idea por imagen a ocho líneas de texto.", 9.6), c("stimulus_change", 2, "Hay cambios cada tres segundos y después ninguno por casi seis.", 9.7), c("drop_risk", 1, "El tramo del tercer error reúne quietud, silencio y lectura larga.", 9.7, 12.5), c("promise_delivery", 3, "Cumple con los errores y muestra la recuperación.", 15.5),
      ], strengths: ["Un color por idea ayuda a seguir la lista"], weaknesses: ["Casi seis segundos sin movimiento ni sonido"] },
    { key: "storytelling", applicable: true, notApplicableReason: null, confidence: "medium", summary: "Problema, causas y recuperación, en ese orden. La transición hacia la recuperación llega tarde.",
      criteria: [
        c("introduction", 4, "El conflicto aparece en la primera frase.", 0.6), c("development", 3, "Dos errores claros y uno que se vuelve explicación escrita.", 2.8, 9.6), c("climax", 4, "La planta rebrota con el cambio de color y la vuelta de la música.", 15.5, 17.3), c("resolution", 3, "\"Regar menos, mirar más\" resume la idea.", 19.6), c("coherence", 3, "La misma planta acompaña casi todo el recorrido y falta en el tercer error.", 12.5), c("expectation", 2, "Nada anuncia que la planta se va a recuperar.", 2.8), c("satisfying_end", 3, "Cierra con la planta sana.", 21.1),
      ], strengths: ["La recuperación es una recompensa clara"], weaknesses: ["El tercer error abandona la historia de la planta"] },
    { key: "visual_quality", applicable: true, notApplicableReason: null, confidence: "high", summary: "Ilustración prolija y coherente. Lo que baja la nota es la placa de texto.",
      criteria: [
        c("composition", 3, "Jerarquía clara en cinco de seis escenas.", 1.4, 7.9), c("framing", 3, "La planta queda centrada y completa.", 7.9, 17.3), c("color_grading", 4, "Una paleta de colores plenos por escena.", 1.4, 4.5, 7.9), c("shot_variety", 2, "Todas las escenas usan el mismo encuadre frontal.", 1.4, 7.9, 17.3), c("aesthetic_consistency", 3, "Mismo trazo en todo el video, salvo la placa beige.", 12.5), c("transitions", 3, "El círculo que abre la recuperación marca el cambio.", 15.5),
      ], strengths: ["Paleta con identidad propia"], weaknesses: ["No hay ningún cambio de escala entre escenas"] },
    { key: "audio", applicable: true, notApplicableReason: null, confidence: "medium", summary: "La música acompaña bien. El corte del segundo 10,6 al 15,5 se siente como un error y el volumen general es algo bajo.",
      criteria: [c("music", 3, "Base rítmica pareja en los tramos con sonido.", 0, 15.5), c("sync", 2, "La vuelta de la música coincide con la recuperación, pero los errores no caen en el pulso.", 15.5)],
      strengths: ["La vuelta de la música refuerza el rebrote"], weaknesses: ["Casi cinco segundos de silencio sin intención narrativa"] },
    { key: "captions", applicable: true, notApplicableReason: null, confidence: "high", summary: "Los títulos se leen perfecto. La placa del tercer error y el llamado final, no.",
      criteria: [
        c("typography", 4, "Una sola familia, gruesa y legible.", 1.4), c("size", 2, "Títulos muy grandes, pero la explicación y el cierre usan letra mínima.", 12.5, 21.1), c("contrast", 1, "Texto beige sobre beige en el tercer error y verde claro sobre verde claro en el cierre.", 12.5, 21.1), c("legibility", 2, "Ocho líneas para leer en menos de seis segundos.", 12.5), c("spelling", 4, "Sin errores en los fotogramas revisados.", 4.5, 12.5), c("hierarchy", 3, "Etiqueta, título y dibujo siguen un orden claro.", 4.5, 7.9), c("text_amount", 1, "El tercer error suma unas 50 palabras en una sola pantalla.", 12.5), c("placement", 2, "El llamado final queda pegado al borde inferior.", 21.1), c("safe_zones", 1, "\"guardalo para el próximo riego\" cae donde la aplicación muestra la descripción y los botones.", 21.1),
      ], strengths: ["Se entiende sin sonido en los primeros diez segundos"], weaknesses: ["Placa de unas 50 palabras con bajo contraste", "Llamado a la acción fuera de la zona segura"] },
    { key: "engagement", applicable: true, notApplicableReason: null, confidence: "medium", summary: "Es fácil de guardar y de mandarle a alguien. No da un motivo para comentar.",
      criteria: [
        c("comments", 1, "No hay pregunta ni postura para discutir.", 21.1), c("shares", 3, "Sirve para mandárselo a quien riega de más.", 6.3), c("saves", 3, "\"Seca a 2 cm: regá\" es un dato para volver a consultar.", 5.5), c("identification", 4, "Regar por calendario es un hábito extendido.", 2.8), c("emotional_interaction", 3, "De la culpa inicial al alivio de verla revivir.", 0.6, 17.3),
      ], strengths: ["Un dato concreto y memorable: el dedo en la tierra"], weaknesses: ["Ninguna invitación a contar la experiencia propia"] },
    { key: "authenticity", applicable: true, notApplicableReason: null, confidence: "medium", summary: "Tiene un estilo gráfico reconocible. No aparece quién lo cuenta.",
      criteria: [
        c("personality", 2, "El tono es directo, pero no hay una voz propia.", 0.6), c("naturalness", 3, "Usa expresiones cotidianas, como meter el dedo en la tierra.", 5.5), c("differentiation", 3, "La ilustración se distingue de los videos filmados del nicho.", 1.4), c("brand_coherence", 3, "Paleta y personaje constantes.", 1.4, 17.3), c("originality", 2, "La lista de errores es un formato conocido.", 2.8),
      ], strengths: ["Estilo ilustrado consistente"], weaknesses: ["Falta una marca o un nombre que permita reconocer la cuenta"] },
    { key: "discovery", applicable: true, notApplicableReason: null, confidence: "medium", summary: "El tema es clarísimo. Faltan las palabras con las que la gente lo busca.",
      criteria: [
        c("onscreen_text", 3, "\"Regar\", \"planta\", \"maceta\" y \"drenaje\" aparecen escritas.", 1.4, 4.5, 12.5), c("topic_clarity", 4, "Se sabe de qué trata en la primera frase.", 0.6), c("search_potential", 2, "No aparece \"plantas de interior\" ni el nombre de una planta.", 4.5), c("niche_relevance", 4, "Aborda un problema central del cuidado de plantas.", 2.8), c("platform_fit", 3, "Vertical, corto y comprensible sin sonido.", 1.4),
      ], strengths: ["Tema evidente desde el primer segundo"], weaknesses: ["Sin palabras de búsqueda específicas"] },
    { key: "cta", applicable: true, notApplicableReason: null, confidence: "high", summary: "Pedir que lo guarden es coherente con el objetivo. El problema es que casi no se ve.",
      criteria: [
        c("exists", 3, "Hay un llamado en los últimos segundos.", 20.8), c("clarity", 3, "Dice qué hacer y para qué.", 21.1), c("naturalness", 3, "\"Para el próximo riego\" da un motivo concreto.", 21.1), c("goal_coherence", 4, "El objetivo elegido es conseguir guardados.", 21.1), c("action_power", 1, "Letra mínima, sin contraste y sin movimiento.", 21.1), c("placement", 1, "Queda tapado por la interfaz de la aplicación.", 21.1),
      ], strengths: ["El motivo para guardarlo es bueno"], weaknesses: ["Casi invisible"] },
  ],
  hookSynergy: { rating: "4", explanation: "La frase acusa y la planta se marchita al mismo tiempo. Cada uno completa al otro y el conjunto se entiende sin sonido." },
  timeline: [
    { segment: 0, verdict: "strong", observation: "La planta se marchita mientras entra \"Estás matando tu planta\". Hay color, movimiento y conflicto desde el primer cuadro.", problem: null, recommendation: "Sumá \"3 errores\" al título para que se entienda que hay una lista por delante.", priority: "low" },
    { segment: 1, verdict: "good", observation: "El calendario tachado explica el error sin necesidad de leer. El dato del dedo en la tierra es lo más útil del video.", problem: "La solución aparece recién al segundo y medio de escena y queda poco tiempo en pantalla.", recommendation: "Adelantá la tarjeta de la solución medio segundo.", priority: "low" },
    { segment: 2, verdict: "good", observation: "La maceta se llena y las hojas caen: causa y efecto en una sola imagen.", problem: null, recommendation: null, priority: "none" },
    { segment: 3, verdict: "critical", observation: "Una placa beige con ocho líneas de texto. No hay movimiento y la música se corta.", problem: "Son casi seis segundos de lectura con bajo contraste, justo antes de la mejor escena.", recommendation: "Reemplazá el párrafo por la maceta con el agua sin salida y una frase de cinco palabras. Con dos segundos y medio alcanza.", priority: "high" },
    { segment: 4, verdict: "strong", observation: "Cambia el color, vuelve la música y la planta rebrota. Es la recompensa del video.", problem: null, recommendation: "Mostrá medio segundo de esta escena al principio para que haya un motivo para quedarse.", priority: "medium" },
    { segment: 5, verdict: "weak", observation: "\"Regar menos, mirar más\" es un buen cierre. El pedido de guardarlo casi no se lee.", problem: "El llamado a la acción usa letra mínima, verde claro sobre verde claro, pegado al borde inferior.", recommendation: "Subilo debajo del título, con el mismo tamaño que la segunda línea, desde el segundo 19,5.", priority: "high" },
  ],
  priorities: [
    { title: "Rehacé el tercer error con una imagen", detail: "Mostrá la maceta con el agua acumulada y una frase corta, por ejemplo \"Sin agujeros, se pudre\". Bajalo de 5,9 a 2,5 segundos y mantené la música.", category: "retention", priority: "high", effort: "medium", timestamps: [9.6, 12.5], signalRefs: [] },
    { title: "Hacé visible el pedido de guardarlo", detail: "Llevalo al centro de la pantalla, en el verde oscuro del título. Hoy queda debajo de la descripción de la aplicación.", category: "cta", priority: "high", effort: "low", timestamps: [21.1], signalRefs: [] },
    { title: "Adelantá la recuperación en el hook", detail: "Medio segundo de la planta sana antes de \"Estás matando tu planta\" crea una promesa que hoy llega recién en el segundo 15.", category: "hook_script", priority: "medium", effort: "low", timestamps: [0, 15.5], signalRefs: [] },
    { title: "Subí el volumen general", detail: "La mezcla mide unos 21 LUFS bajo cero. Subirla entre 5 y 7 decibeles la deja en un nivel cómodo para escuchar en el teléfono.", category: "audio", priority: "medium", effort: "low", timestamps: [], signalRefs: [] },
    { title: "Escribí \"plantas de interior\" en pantalla", detail: "Alcanza con cambiar la etiqueta \"ERROR 1\" por \"Plantas de interior: error 1\" y repetirlo en la descripción.", category: "discovery", priority: "low", effort: "low", timestamps: [2.8], signalRefs: [] },
  ],
  performance: {
    drivers: ["Apertura con conflicto inmediato", "Un dato concreto que invita a guardarlo", "Antes y después muy claro"],
    risks: ["Casi seis segundos de texto quieto antes de la mejor escena", "El llamado a la acción casi no se ve"],
    statement: "La idea y el arranque son fuertes. Acortar el tercer error y mostrar bien el cierre son los dos cambios que más pueden ayudar.",
  },
};
