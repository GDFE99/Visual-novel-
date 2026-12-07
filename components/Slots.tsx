"use client";
import { useEffect, useState } from "react";
import type { SaveGame, Story } from "@/lib/types";
import { read, write } from "@/lib/storage";

interface Slot { game: SaveGame; date: string }

export function Slots({ story, current, onLoad, onSaved }: {
  story: Story; current?: SaveGame; onLoad?: (g: SaveGame) => void; onSaved?: (message: string) => void;
}) {
  const [slots, setSlots] = useState<(Slot | null)[] | null>(null);
  useEffect(() => {
    read<(Slot | null)[]>(`ranuras:${story.id}`).then((s) => setSlots(s ?? Array(6).fill(null)), () => setSlots(Array(6).fill(null)));
  }, [story.id]);
  if (!slots) return <p>Cargando…</p>;

  const save = (i: number) => {
    if (slots[i] && !confirm("¿Sobrescribir esta ranura?")) return;
    const next = slots.map((s, n) => (n === i ? { game: current!, date: new Date().toLocaleString("es") } : s));
    write(`ranuras:${story.id}`, next).then(() => { setSlots(next); onSaved?.("Partida guardada"); }, () => onSaved?.("No se pudo guardar"));
  };

  return (
    <div className="grid">
      {slots.map((slot, i) => {
        const scene = slot && story.scenes.find((s) => s.id === slot.game.sceneId);
        const line = scene?.lines[slot!.game.lineIndex];
        const background = story.backgrounds.find((b) => b.id === scene?.backgroundId);
        const speaker = story.characters.find((c) => c.id === line?.speakerId);
        const sprite = (speaker?.expressions.find((x) => x.id === line?.expressionId) ?? speaker?.expressions[0])?.image;
        return (
          <button key={i} className="card slot" disabled={!current && !scene} onClick={() => (current ? save(i) : onLoad?.(slot!.game))}>
            <div className="cover" style={background ? { backgroundImage: `url(${background.image})` } : undefined}>
              {sprite && <img src={sprite} alt="" />}
            </div>
            <strong>Ranura {i + 1}</strong>
            <span>{scene ? `${scene.title}, ${slot!.date}` : "Vacía"}</span>
          </button>
        );
      })}
    </div>
  );
}
