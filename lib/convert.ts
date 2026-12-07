import type { Story, Line, Scene } from "./types";
import type { AIReply, Turn } from "./ai";
import { newLine, newScene, uid } from "./factory";

const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

// Convierte la conversación en una escena normal, que se puede editar.
export function toScene(story: Story, turns: Turn[]): Story {
  const lines: Line[] = turns.flatMap((t) => {
    if (t.role === "user") {
      const c = story.characters.find((x) => x.id === t.characterId);
      return [{ ...newLine(), id: uid(), speakerId: c?.id ?? "", text: c ? t.text : `Tú: ${t.text}` }];
    }
    return (JSON.parse(t.text) as AIReply).lines.map((l) => {
      const c = story.characters.find((x) => same(x.name, l.speaker));
      return {
        ...newLine(), id: uid(), speakerId: c?.id ?? "",
        expressionId: c?.expressions.find((x) => same(x.name, l.expression))?.id ?? "",
        text: c || !l.speaker ? l.text : `${l.speaker}: ${l.text}`, thought: l.thought,
        sound: l.sound as Line["sound"],
      };
    });
  });
  if (!lines.length) return story;

  const count = story.scenes.filter((s) => s.fromAI).length;
  const scene: Scene = { ...newScene(1), title: `Escena IA ${count + 1}`, fromAI: true, lines,
    backgroundId: (story.backgrounds.find((b) => b.id === story.scenes[0]?.backgroundId) ?? story.backgrounds[0])?.id ?? "" };

  const blank = story.scenes.length === 1 && !story.scenes[0].choices.length && story.scenes[0].lines.every((l) => !l.text);
  if (blank) return { ...story, scenes: [scene] };

  // Se encadena con la escena anterior creada por la IA, si todavía termina la historia.
  const previous = [...story.scenes].reverse().find((s) => s.fromAI);
  const scenes = story.scenes.map((s) =>
    s.id === previous?.id && !s.nextId && !s.choices.length ? { ...s, nextId: scene.id } : s);
  return { ...story, scenes: [...scenes, scene] };
}
