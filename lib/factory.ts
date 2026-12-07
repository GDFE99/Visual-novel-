import type { Character, Line, Scene, Story } from "./types";

export const uid = () => Math.random().toString(36).slice(2, 10);

export const newCharacter = (): Character => ({
  id: uid(), name: "Nuevo personaje", age: "", gender: "", role: "", personality: "",
  appearance: "", backstory: "", speech: "", color: "#f472b6", expressions: [],
});

export const newLine = (previous?: Line): Line => ({
  id: uid(), speakerId: previous?.speakerId ?? "", expressionId: previous?.expressionId ?? "",
  position: previous?.position ?? "centro", text: "",
});

export const newScene = (n: number): Scene => ({
  id: uid(), title: `Escena ${n}`, backgroundId: "", music: "", lines: [newLine()], choices: [], nextId: "",
});

export const newStory = (): Story => ({
  id: uid(), title: "Mi nueva historia", genre: "", synopsis: "",
  characters: [], backgrounds: [], scenes: [newScene(1)],
});

export function demoStory(): Story {
  const luna = { ...newCharacter(), name: "Luna", age: "22", gender: "Mujer", role: "Guía misteriosa",
    personality: "Curiosa, irónica y reservada", speech: "Frases cortas, tutea", color: "#a78bfa" };
  const start = newScene(1), ask = newScene(2), where = newScene(3);
  const say = (speakerId: string, text: string) => ({ ...newLine(), speakerId, text });
  start.title = "Estación de noche";
  start.lines = [say("", "El último tren se fue sin hacer ruido."),
    say(luna.id, "¿Tú también acabas de llegar? Qué raro... aquí nunca llega nadie.")];
  start.choices = [
    { id: uid(), text: "¿Cómo te llamas?", targetId: ask.id, affinityCharId: luna.id, affinity: 1 },
    { id: uid(), text: "¿Dónde estamos?", targetId: where.id, affinityCharId: "", affinity: 0 },
  ];
  ask.title = "Su nombre";
  ask.lines = [say(luna.id, "Luna. Procura recordarlo mañana. Nadie lo consigue.")];
  where.title = "El pueblo";
  where.lines = [say(luna.id, "En un pueblo donde nadie recuerda el día anterior.")];
  return { ...newStory(), title: "El último tren", genre: "Misterio",
    synopsis: "Llegas a un pueblo donde nadie recuerda el día anterior.",
    characters: [luna], scenes: [start, ask, where] };
}
