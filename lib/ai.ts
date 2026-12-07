import type { Character, CharacterState, Story, Turn } from "./types";
import { MOODS, SOUNDS } from "./sound";
import { formatWorldTime } from "./time";

export const MODELS = ["gemini-3.5-flash-lite", "gemini-3.8-flash"];

export type { Turn } from "./types";
export interface AILine { speaker: string; expression: string; text: string; thought: boolean; sound?: string }
export interface AIReply {
  lines: AILine[];
  suggestions: string[];
  affinity?: { character: string; delta: number }[];
  stats?: { statId: string; delta: number }[];
  characterStates?: CharacterState[];
  characterStateCharacterId?: string;
  characterLocations?: { character: string; location: string }[];
  worldLocations?: Record<string, string>;
  previousWorldLocations?: Record<string, string>;
  initialTime?: string;
  statedTime?: string;
  timeAdvanceMinutes?: number;
  worldTimeMinutes?: number;
  previousWorldTimeMinutes?: number | null;
  endingId?: string;
  mood?: string;
}
export interface Context {
  memory: string;
  affinity: Record<string, number>;
  stats?: Record<string, number>;
  characterStates?: CharacterState[];
  characterLocations?: Record<string, string>;
  worldTimeMinutes?: number;
  playerCharacter?: Character;
}

function instructions(story: Story, context: Context): string {
  const playerRule = context.playerCharacter
    ? `El usuario interpreta a ${context.playerCharacter.name}. Basa las reacciones y sugerencias en su personalidad, forma de hablar, perspectiva y conocimientos. No atribuyas a este personaje conversaciones que no aparezcan en el historial recibido. No escribas sus diálogos, pensamientos ni decisiones, ni uses respuestas intercambiables con las de otros personajes.`
    : "El usuario interpreta al protagonista.";
  const cast = story.characters.map((c) => [
    `- ${c.name}`,
    c.age && `edad: ${c.age}`, c.gender && `sexo: ${c.gender}`, c.role && `rol: ${c.role}`,
    c.personality && `personalidad: ${c.personality}`, c.appearance && `apariencia: ${c.appearance}`,
    c.backstory && `pasado: ${c.backstory}`, c.speech && `forma de hablar: ${c.speech}`,
    c.expressions.length && `expresiones: ${c.expressions.map((x) => x.name).join(", ")}`,
  ].filter(Boolean).join("; ")).join("\n");

  return `Eres el guionista de una novela visual en español. ${playerRule}
Título: ${story.title}
Género: ${story.genre || "libre"}
Trama: ${story.synopsis || "libre"}
Contexto e indicaciones del autor: ${story.aiContext || "ninguno"}
Personajes:
${cast}

Reloj compartido de la historia: ${context.worldTimeMinutes === undefined ? "aún sin establecer" : formatWorldTime(context.worldTimeMinutes)}
Este reloj es global para todos los personajes y conversaciones de esta historia. Si aún no está establecido, infiere la hora inicial por el contexto y devuelve "initialTime" en formato HH:mm de 24 horas; si no hay pistas, usa "08:00". En esa primera respuesta, "timeAdvanceMinutes" indica cuánto pasa durante la acción narrada desde esa hora inicial. En respuestas posteriores, indica los minutos desde la respuesta anterior. Respeta siempre el reloj actual; usa un avance pequeño para hablar, más para acciones o viajes y 0 si no pasa tiempo. Nunca retrocedas ni inventes saltos largos sin motivo.
Si un personaje o el narrador afirma explícitamente cuál es la hora actual (por ejemplo, "son las 21:30"), devuelve "statedTime" con esa hora exacta en formato HH:mm de 24 horas. Esto fija el reloj a esa hora y prevalece sobre el cálculo por minutos, incluso si corrige la hora anterior. No lo devuelvas por horas de citas, planes, recuerdos, hipótesis o preguntas; solo por una afirmación de la hora presente. Si se dice una hora sin AM/PM, infiere mañana o noche del contexto; si no es claro, no uses "statedTime".
Calcula el costo de tiempo según lo que el usuario hizo y considera tanto la hora actual como la resultante: la oscuridad, el cansancio, la disponibilidad de personas y lugares o una cita pueden cambiar lo posible, pero solo si la historia lo justifica. No inventes horarios ni obligaciones como hechos previos; si el paso del tiempo causa un problema u oportunidad, muéstralo en la narración. Devuelve "timeAdvanceMinutes" en cada respuesta, incluso si es 0.

Ubicaciones actuales compartidas: ${JSON.stringify(story.characters.map((character) => ({
    character: character.name,
    location: context.characterLocations?.[character.id] ?? "Sin determinar",
  })))}
Las ubicaciones son globales para toda la historia, no cambian al cambiar el personaje controlado. Devuelve en "characterLocations" solo las ubicaciones que cambien por hechos narrados en esta respuesta, usando el nombre exacto del personaje. Mantén intactas las ubicaciones de quienes no se muevan. Nunca teletransportes personajes: solo cambia su ubicación si la narración muestra claramente que se desplazan o llegan a otro lugar; si no se sabe dónde está alguien, déjalo sin determinar. Narra el viaje o movimiento cuando corresponda.

Resumen de lo ocurrido antes: ${context.memory || "nada todavía"}
Afinidad actual de cada personaje con el protagonista (0 es neutral): ${JSON.stringify(context.affinity)}
Adapta el trato de cada personaje a su afinidad.

Estadísticas del protagonista (0-100): ${JSON.stringify((story.stats ?? []).map((stat) => ({
    id: stat.id, nombre: stat.name, qué_mide: stat.description, valor: context.stats?.[stat.id] ?? stat.initialValue ?? 50,
  })))}
Usa estos valores para hacer que la personalidad, riesgos y posibilidades cambien coherentemente. Devuelve en "stats" solo los cambios provocados por la última decisión o acción del usuario, como {"statId":"id","delta":5}. No fuerces cambios si no corresponden.
Las estadísticas no son decorativas: interpreta el nombre y la descripción de cada una, y deja que sus valores actuales alteren de forma visible la viabilidad, el riesgo, las reacciones y las opciones de la acción. No asumas que un valor alto siempre es bueno. Aplica cambios proporcionales a lo ocurrido, sin variaciones aleatorias; si los valores o los hechos impiden una acción, narra el obstáculo en vez de conceder el éxito automáticamente. Si una estadística alcanza 0 o 100, muestra una consecuencia coherente con lo que mide, pero no termines automáticamente la historia.

Consecuencias de las acciones: antes de redactar, relaciona la acción más reciente con las estadísticas actuales, el historial, los estados de los personajes, sus ubicaciones y la hora. Cada acción debe tener un resultado perceptible —éxito con un costo, avance, reacción, obstáculo, riesgo u oportunidad— y ese resultado debe aparecer en las líneas narradas, no solo en los números. Conserva los efectos que sigan vigentes en "characterStates" o "characterLocations"; no borres ni reviertas consecuencias sin que la historia lo explique. Si una acción requiere más tiempo del disponible o llega a una hora relevante, haz que eso afecte la escena y ofrece sugerencias compatibles con la situación. Las tres sugerencias deben responder a lo ocurrido y reflejar alternativas con consecuencias distintas, no ser opciones genéricas.

Finales condicionales configurados: ${JSON.stringify(story.aiEndings ?? [])}
Evalúa sus condiciones con los valores actuales de estadísticas y las acciones, respuestas y decisiones del personaje controlado presentes en el historial y la memoria. Devuelve "endingId" con el id exacto de un final solo cuando se cumplan sus condiciones; si ninguno se cumple, omítelo y continúa la historia sin forzar un desenlace. Si varios coinciden, elige el más específico y coherente. Al activar uno, narra su resultado como cierre y devuelve "suggestions":[].

Estado dinámico de ${context.playerCharacter?.name ?? "el protagonista"}: ${JSON.stringify(context.characterStates ?? [])}
Analiza el contexto y devuelve en "characterStates" una instantánea completa de hasta 5 condiciones actuales relevantes de este personaje, no una lista de cambios. Inventa nombres y descripciones concretas basados en los hechos de la historia, por ejemplo riesgo de ser descubierto, cansancio, heridas o sospechas; no agregues condiciones genéricas si no aplican. Mantén continuidad con los estados anteriores: ajusta su valor gradualmente y elimina los que ya se resolvieron. Usa valores de 0 a 100 como intensidad o riesgo; 100 significa condición crítica o consecuencia inminente, 0 significa ausente. Si no hay condiciones relevantes, devuelve []. Usa estos estados para orientar coherentemente la narración y no termines automáticamente la historia al llegar a 100.

Reglas: respeta las fichas y lo que ya ha pasado.
No escribas contenido sexual explícito, ni romántico o sexual con menores, ni sobre personas reales.
Responde solo con JSON:
{"lines":[{"speaker":"nombre exacto del personaje, o vacío para el narrador","expression":"una de sus expresiones o vacío","text":"...","thought":false,"sound":"vacío o uno de: ${SOUNDS.join(", ")}"}],"suggestions":["respuesta posible del protagonista"],"affinity":[{"character":"nombre","delta":1}],"stats":[{"statId":"id","delta":5}],"characterStates":[{"name":"Riesgo de ser descubierta","description":"Se oyen pasos acercándose a su escondite.","value":75}],"characterLocations":[{"character":"nombre exacto","location":"Casa de Ana"}],"initialTime":"21:30","statedTime":"21:30","timeAdvanceMinutes":5,"endingId":"id de un final cumplido","mood":"uno de: ${MOODS.join(", ")}"}
En affinity incluye solo cambios provocados por el último mensaje (delta -1 o 1). Usa sonidos con moderación.
Escribe de 1 a 4 líneas breves y 3 sugerencias, excepto al cerrar un final, cuando suggestions debe ser [].`;
}

export async function request(key: string, model: string, body: unknown): Promise<string> {
  const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-goog-api-key": key },
    body: JSON.stringify(body),
  }).catch(() => { throw new Error("No hay conexión con Gemini. Revisa tu internet."); });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 429) throw new Error("Llegaste al límite de uso de tu clave. Espera un rato o cambia de modelo.");
    throw new Error(`Gemini respondió con un error (${res.status}): ${data?.error?.message ?? "revisa la clave y el modelo"}`);
  }

  const text: string = data.candidates?.[0]?.content?.parts?.map((p: { text?: string }) => p.text ?? "").join("") ?? "";
  if (!text) throw new Error("Gemini no generó esa respuesta, quizá por sus filtros. Prueba a escribirlo de otra forma.");
  return text;
}

export async function summarize(memory: string, turns: Turn[], key: string, model: string): Promise<string> {
  return request(key, model, {
    contents: [{ role: "user", parts: [{ text: `Actualiza el resumen de esta novela visual en menos de 300 palabras. Conserva hechos, nombres, decisiones, promesas y relaciones. Devuelve solo el resumen.\n\nResumen anterior: ${memory || "ninguno"}\n\nNuevos turnos:\n${turns.map((t) => `${t.role === "user" ? t.characterName || "Protagonista" : "Escena"}: ${t.text}`).join("\n")}` }] }],
  });
}

export async function askAI(story: Story, history: Turn[], context: Context, key: string, model: string): Promise<AIReply> {
  const recent = history.slice(-40);
  while (recent[0]?.role === "model") recent.shift();
  const text = await request(key, model, {
    systemInstruction: { parts: [{ text: instructions(story, context) }] },
    contents: recent.map((t) => {
      const characterName = t.characterName ?? story.characters.find((c) => c.id === t.characterId)?.name;
      const text = t.role === "user" && characterName ? `${characterName} (personaje controlado por el usuario): ${t.text}` : t.text;
      return { role: t.role, parts: [{ text }] };
    }),
    generationConfig: { responseMimeType: "application/json" },
  });

  let reply: Partial<AIReply>;
  try { reply = JSON.parse(text.replace(/^```(json)?|```$/g, "").trim()); }
  catch { throw new Error("La respuesta llegó incompleta. Vuelve a intentarlo."); }

  const lines = (Array.isArray(reply.lines) ? reply.lines : [])
    .filter((l) => typeof l?.text === "string" && l.text)
    .map((l) => ({ speaker: String(l.speaker ?? ""), expression: String(l.expression ?? ""), text: l.text, thought: l.thought === true, sound: String(l.sound ?? "") }));
  if (!lines.length) throw new Error("La respuesta llegó vacía. Vuelve a intentarlo.");
  return {
    lines,
    suggestions: (Array.isArray(reply.suggestions) ? reply.suggestions : []).map(String).slice(0, 3),
    affinity: (Array.isArray(reply.affinity) ? reply.affinity : [])
      .map((a) => ({ character: String(a?.character ?? ""), delta: Math.sign(Number(a?.delta) || 0) })),
    stats: (Array.isArray(reply.stats) ? reply.stats : [])
      .map((stat) => ({ statId: String(stat?.statId ?? ""), delta: Math.round(Number(stat?.delta) || 0) })),
    characterStates: Array.isArray(reply.characterStates)
      ? reply.characterStates.slice(0, 5).map((state) => ({
        name: String(state?.name ?? "").trim().slice(0, 60),
        description: String(state?.description ?? "").trim().slice(0, 240),
        value: Math.max(0, Math.min(100, Math.round(Number(state?.value) || 0))),
      })).filter((state) => state.name && state.description)
      : undefined,
    characterStateCharacterId: context.playerCharacter?.id,
    characterLocations: Array.isArray(reply.characterLocations)
      ? reply.characterLocations.slice(0, story.characters.length).map((entry) => ({
        character: String(entry?.character ?? "").trim().slice(0, 100),
        location: String(entry?.location ?? "").trim().slice(0, 120),
      })).filter((entry) => entry.character && entry.location)
      : undefined,
    initialTime: typeof reply.initialTime === "string" ? reply.initialTime.slice(0, 12) : undefined,
    statedTime: typeof reply.statedTime === "string" ? reply.statedTime.slice(0, 12) : undefined,
    timeAdvanceMinutes: Number.isFinite(Number(reply.timeAdvanceMinutes))
      ? Math.max(0, Math.min(720, Math.round(Number(reply.timeAdvanceMinutes))))
      : undefined,
    endingId: typeof reply.endingId === "string" && story.aiEndings?.some((ending) => ending.id === reply.endingId)
      ? reply.endingId
      : undefined,
    mood: String(reply.mood ?? ""),
  };
}
