"use client";
import { useEffect, useState } from "react";
import type { AISaveGame, Story } from "@/lib/types";
import { read, write } from "@/lib/storage";

interface Slot { game: AISaveGame; date: string }

export default function AISlots({ story, current, onLoad, onSaved }: {
  story: Story;
  current?: AISaveGame;
  onLoad?: (save: AISaveGame) => void;
  onSaved?: (message: string) => void;
}) {
  const [slots, setSlots] = useState<(Slot | null)[] | null>(null);
  const [autoSave, setAutoSave] = useState<AISaveGame | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    Promise.all([
      read<(Slot | null)[]>(`ia-ranuras:${story.id}`),
      read<AISaveGame>(`ia-autoguardado:${story.id}`),
    ]).then(([saved, automatic]) => {
      if (active) {
        setSlots(saved ?? Array(6).fill(null));
        setAutoSave(automatic ?? null);
      }
    }).catch(() => {
        if (active) {
          setSlots(Array(6).fill(null));
          setError("No se pudieron leer los guardados de IA.");
        }
      });
    return () => { active = false; };
  }, [story.id]);

  if (!slots) return <p>Cargando ranuras…</p>;

  const save = (index: number) => {
    if (!current) return;
    if (slots[index] && !confirm("¿Sobrescribir esta ranura?")) return;
    const next = slots.map((slot, currentIndex) => currentIndex === index
      ? { game: { ...current, savedAt: new Date().toISOString() }, date: new Date().toLocaleString("es") }
      : slot);
    write(`ia-ranuras:${story.id}`, next)
      .then(() => { setSlots(next); setError(""); onSaved?.("Partida de IA guardada."); })
      .catch(() => setError("No se pudo guardar la partida de IA."));
  };

  return (
    <div>
      {error && <p className="ai-error" role="alert">{error}</p>}
      <div className="grid">
        {!current && autoSave && (
          <button className="card slot" onClick={() => onLoad?.(autoSave)}>
            <strong>Autoguardado de IA</strong>
            <span>{story.characters.find((item) => item.id === autoSave.characterId)?.name ?? "Personaje"} · continúa la partida reciente</span>
          </button>
        )}
        {slots.map((slot, index) => {
          const character = slot && story.characters.find((item) => item.id === slot.game.characterId);
          const lastTurn = slot?.game.chat.history.at(-1);
          const preview = lastTurn?.role === "user" ? lastTurn.text : "Conversación guardada";
          return (
            <button key={index} className="card slot" disabled={!current && !slot}
              onClick={() => current ? save(index) : slot && onLoad?.(slot.game)}>
              <strong>Ranura IA {index + 1}</strong>
              <span>{slot ? `${character?.name ?? "Personaje"} · ${slot.date}` : "Vacía"}</span>
              {slot && <span className="muted ai-slot-preview">{preview}</span>}
            </button>
          );
        })}
      </div>
    </div>
  );
}
