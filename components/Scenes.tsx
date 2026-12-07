"use client";
import { useState } from "react";
import type { Choice, Line, Position, Scene } from "@/lib/types";
import { newLine, newScene, uid } from "@/lib/factory";
import type { TabProps } from "./Editor";
import { SOUNDS } from "@/lib/sound";
import Assistant from "./Assistant";
import { suggestDialogue, suggestField } from "@/lib/assist";
import { Select, Text, Upload } from "./fields";

export default function Scenes({ story, onChange, initial }: TabProps & { initial?: string }) {
  const [selected, setSelected] = useState(initial || story.scenes[0]?.id);
  const scene = story.scenes.find((s) => s.id === selected) ?? story.scenes[0];

  const set = (patch: Partial<Scene>) =>
    onChange({ ...story, scenes: story.scenes.map((s) => (s.id === scene.id ? { ...s, ...patch } : s)) });
  const setLine = (id: string, patch: Partial<Line>) => set({ lines: scene.lines.map((l) => (l.id === id ? { ...l, ...patch } : l)) });
  const setChoice = (id: string, patch: Partial<Choice>) => set({ choices: scene.choices.map((c) => (c.id === id ? { ...c, ...patch } : c)) });
  const switchSpeaker = (line: Line) => {
    const current = story.characters.findIndex((c) => c.id === line.speakerId);
    const next = story.characters[(current + 1) % story.characters.length];
    if (next) setLine(line.id, { speakerId: next.id, expressionId: "" });
  };

  const targets = (
    <>
      <option value="">— Final de la historia —</option>
      {story.scenes.map((s) => <option key={s.id} value={s.id}>{s.title}</option>)}
    </>
  );

  const remove = () => {
    if (!confirm(`¿Borrar "${scene.title}"?`)) return;
    const clear = (id: string) => (id === scene.id ? "" : id);
    onChange({ ...story, scenes: story.scenes.filter((s) => s.id !== scene.id).map((s) => ({
      ...s, nextId: clear(s.nextId), choices: s.choices.map((c) => ({ ...c, targetId: clear(c.targetId) })),
    })) });
  };

  return (
    <>
      <p className="muted">La historia empieza en la primera escena.</p>
      <div className="row tabs">
        {story.scenes.map((s) => <button key={s.id} className={s.id === scene.id ? "active" : ""} onClick={() => setSelected(s.id)}>{s.title}</button>)}
        <button className="primary" onClick={() => {
          const s = newScene(story.scenes.length + 1);
          onChange({ ...story, scenes: [...story.scenes, s] });
          setSelected(s.id);
        }}>+ Escena</button>
      </div>

      <section className="panel">
        <div className="columns">
          <Text label="Título de la escena" value={scene.title} onChange={(title) => set({ title })}
            suggest={(key, model) => suggestField(story, `Título de la escena ${scene.title}`, scene.title, key, model)} />
          <Select label="Fondo" value={scene.backgroundId} onChange={(backgroundId) => set({ backgroundId })}>
            <option value="">Sin fondo</option>
            {story.backgrounds.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
          </Select>
        </div>
        <div className="row">
          <Upload label={scene.music ? "Cambiar música" : "+ Música"} accept="audio/*" onFile={(music) => set({ music })} />
          {scene.music && <button onClick={() => set({ music: "" })}>Quitar música</button>}
        </div>
      </section>

      <h3>Diálogos</h3>
      {scene.lines.map((l, i) => {
        const speaker = story.characters.find((c) => c.id === l.speakerId);
        return (
          <section key={l.id} className="panel">
            <div className="columns">
              <div className="speaker-field">
                <Select label="Habla" value={l.speakerId} onChange={(speakerId) => setLine(l.id, { speakerId, expressionId: "" })}>
                  <option value="">Narrador</option>
                  {story.characters.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </Select>
                {story.characters.length > 2 && (
                  <button type="button" className="speaker-switch" aria-label={`Cambiar personaje desde ${speaker?.name ?? "Narrador"}`}
                    onClick={() => switchSpeaker(l)}>↻ Cambiar</button>
                )}
              </div>
              {speaker && (
                <>
                  <Select label="Expresión" value={l.expressionId} onChange={(expressionId) => setLine(l.id, { expressionId })}>
                    <option value="">Predeterminada</option>
                    {speaker.expressions.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
                  </Select>
                  <Select label="Posición" value={l.position} onChange={(p) => setLine(l.id, { position: p as Position })}>
                    <option value="izquierda">Izquierda</option>
                    <option value="centro">Centro</option>
                    <option value="derecha">Derecha</option>
                  </Select>
                </>
              )}
              <Select label="Efecto" value={l.effect ?? ""} onChange={(e) => setLine(l.id, { effect: e as Line["effect"] })}>
                <option value="">Ninguno</option>
                <option value="temblor">Temblor</option>
                <option value="destello">Destello</option>
              </Select>
              <Select label="Sonido" value={l.sound ?? ""} onChange={(v) => setLine(l.id, { sound: v as Line["sound"] })}>
                <option value="">Ninguno</option>
                {SOUNDS.map((x) => <option key={x} value={x}>{x}</option>)}
              </Select>
              {!!story.gallery?.length && (
                <Select label="Imagen especial" value={l.cgId ?? ""} onChange={(cgId) => setLine(l.id, { cgId })}>
                  <option value="">Ninguna</option>
                  {story.gallery.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
                </Select>
              )}
              {speaker && (
                <Select label="Tipo" value={l.thought ? "1" : ""} onChange={(v) => setLine(l.id, { thought: v === "1" })}>
                  <option value="">Diálogo</option>
                  <option value="1">Pensamiento</option>
                </Select>
              )}
            </div>
            <Text label={`Texto ${i + 1}`} area value={l.text} onChange={(text) => setLine(l.id, { text })}
              suggest={(key, model) => suggestField(story, `Diálogo ${i + 1} de la escena ${scene.title}`, l.text, key, model)} />
            {scene.lines.length > 1 && <button className="danger" onClick={() => set({ lines: scene.lines.filter((x) => x.id !== l.id) })}>Quitar diálogo</button>}
          </section>
        );
      })}
      <button onClick={() => set({ lines: [...scene.lines, newLine(scene.lines.at(-1))] })}>+ Diálogo</button>
      <Assistant key={scene.id} label="Ayúdame con los diálogos" placeholder="Ej.: Luna confiesa que ya se habían visto antes"
        ask={(idea, key, model) => suggestDialogue(story, scene, idea, key, model)}
        preview={(r) => <>{r.map((l, i) => <p key={i}><strong>{l.speaker || "Narrador"}:</strong> {l.text}</p>)}<p className="muted">Al aplicar se añaden al final de la escena.</p></>}
        apply={(r) => set({ lines: [...scene.lines.filter((l) => l.text), ...r.map((l) => {
          const c = story.characters.find((x) => x.name.toLowerCase() === l.speaker.trim().toLowerCase());
          return { ...newLine(), id: uid(), speakerId: c?.id ?? "", text: c || !l.speaker ? l.text : `${l.speaker}: ${l.text}` };
        })] })} />

      <h3>Decisiones</h3>
      {scene.choices.map((c) => (
        <section key={c.id} className="panel">
          <Text label="Texto del botón" value={c.text} onChange={(text) => setChoice(c.id, { text })}
            suggest={(key, model) => suggestField(story, `Texto de una decisión de la escena ${scene.title}`, c.text, key, model)} />
          <div className="columns">
            <Select label="Lleva a" value={c.targetId} onChange={(targetId) => setChoice(c.id, { targetId })}>{targets}</Select>
            <Select label="Cambia la afinidad de" value={c.affinityCharId} onChange={(affinityCharId) => setChoice(c.id, { affinityCharId })}>
              <option value="">Nadie</option>
              {story.characters.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
            </Select>
            {c.affinityCharId && (
              <label className="field"><span>Puntos</span>
                <input type="number" value={c.affinity} onChange={(e) => setChoice(c.id, { affinity: Number(e.target.value) })} />
              </label>
            )}
          </div>
          {!!story.stats?.length && (
            <fieldset className="stat-changes">
              <legend>Cambio de estadísticas por esta decisión</legend>
              <div className="columns">
                {story.stats.map((stat) => (
                  <label key={stat.id} className="field">
                    <span>{stat.name} (− baja, + sube)</span>
                    <input type="number" min={-100} max={100} value={c.stats?.[stat.id] ?? 0}
                      onChange={(e) => {
                        const stats = { ...c.stats };
                        const value = Math.max(-100, Math.min(100, Number(e.target.value) || 0));
                        if (value) stats[stat.id] = value;
                        else delete stats[stat.id];
                        setChoice(c.id, { stats });
                      }} />
                  </label>
                ))}
              </div>
            </fieldset>
          )}
          <button className="danger" onClick={() => set({ choices: scene.choices.filter((x) => x.id !== c.id) })}>Quitar decisión</button>
        </section>
      ))}
      <button onClick={() => set({ choices: [...scene.choices, { id: uid(), text: "", targetId: "", affinityCharId: "", affinity: 1 }] })}>+ Decisión</button>
      {scene.choices.length === 0 && (
        <Select label="Al terminar, continuar en" value={scene.nextId} onChange={(nextId) => set({ nextId })}>{targets}</Select>
      )}
      {story.scenes.length > 1 && <p><button className="danger" onClick={remove}>Borrar escena</button></p>}
    </>
  );
}
