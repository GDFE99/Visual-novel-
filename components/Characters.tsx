"use client";
import { useState } from "react";
import type { Character, Expression } from "@/lib/types";
import { newCharacter, uid } from "@/lib/factory";
import { removeBackground, trimTransparent } from "@/lib/removeBackground";
import type { TabProps } from "./Editor";
import { Select, Text, Upload } from "./fields";
import Framing from "./Framing";
import Assistant from "./Assistant";
import { suggestAppearance, suggestCharacter, suggestField, FIELDS, type Sheet } from "@/lib/assist";
import Generator from "./Generator";
import { speak } from "@/lib/sound";

export default function Characters({ story, onChange }: TabProps) {
  const [analysisImages, setAnalysisImages] = useState<Record<string, string>>({});
  const set = (id: string, patch: Partial<Character>) =>
    onChange({ ...story, characters: story.characters.map((c) => (c.id === id ? { ...c, ...patch } : c)) });

  const setImage = (c: Character, id: string, patch: Partial<Expression>) =>
    set(c.id, { expressions: c.expressions.map((x) => (x.id === id ? { ...x, ...patch } : x)) });

  const strip = async (c: Character, x: Expression) => {
    const original = x.original ?? x.image;
    const image = await removeBackground(x.image, true).catch(() => null);
    if (image) setImage(c, x.id, { image: await trimTransparent(image), original });
    else alert("No encontré más fondo que quitar.");
  };

  const addImage = async (c: Character, original: string, name: string) => {
    const cut = await removeBackground(original).catch(() => null);
    const trimmed = await trimTransparent(cut ?? original).catch(() => original);
    set(c.id, { expressions: [...c.expressions, { id: uid(), name, image: trimmed, original: trimmed === original ? undefined : original }] });
  };

  return (
    <>
      <button className="primary" onClick={() => onChange({ ...story, characters: [...story.characters, newCharacter()] })}>+ Personaje</button>
      {story.characters.map((c) => (
        <section key={c.id} className="panel" style={{ borderTopColor: c.color }}>
          <div className="columns">
            <Text label="Nombre" value={c.name} onChange={(name) => set(c.id, { name })}
              suggest={(key, model) => suggestField(story, `Nombre del personaje ${c.name}`, c.name, key, model)} />
            <Text label="Edad" value={c.age} onChange={(age) => set(c.id, { age })}
              suggest={(key, model) => suggestField(story, `Edad del personaje ${c.name}`, c.age, key, model)} />
            <Text label="Sexo / género" value={c.gender} onChange={(gender) => set(c.id, { gender })}
              suggest={(key, model) => suggestField(story, `Sexo o género del personaje ${c.name}`, c.gender, key, model)} />
            <Text label="Rol en la historia" value={c.role} onChange={(role) => set(c.id, { role })}
              suggest={(key, model) => suggestField(story, `Rol del personaje ${c.name}`, c.role, key, model)} />
          </div>
          <Assistant label="Ayúdame con la personalidad y la ficha" placeholder="Ej.: tímida pero valiente cuando importa"
            ask={(idea, key, model) => suggestCharacter(story, c, idea, key, model)}
            preview={(r) => <>{Object.entries(FIELDS).map(([k, name]) => r[k as keyof Sheet] && <p key={k}><strong>{name}:</strong> {r[k as keyof Sheet]}</p>)}<p className="muted">Al aplicar se reemplazan estos campos.</p></>}
            apply={(r) => set(c.id, Object.fromEntries(Object.entries(r).filter(([, v]) => v)))} />
          <Text label="Personalidad" area value={c.personality} onChange={(personality) => set(c.id, { personality })}
            suggest={(key, model) => suggestField(story, `Personalidad del personaje ${c.name}`, c.personality, key, model)} />
          <Text label="Apariencia" area value={c.appearance} onChange={(appearance) => set(c.id, { appearance })}
            suggest={(key, model) => suggestField(story, `Apariencia del personaje ${c.name}`, c.appearance, key, model)} />
          {c.expressions.length > 0 && (
            <>
              <Select label="Imagen para analizar" value={analysisImages[c.id] ?? c.expressions[0].id}
                onChange={(id) => setAnalysisImages({ ...analysisImages, [c.id]: id })}>
                {c.expressions.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
              </Select>
              <Assistant key={`${c.id}-${analysisImages[c.id] ?? c.expressions[0].id}`} label="Analizar imagen con IA"
                placeholder="Descripción opcional; por ejemplo, enfócate en el vestuario"
                ask={(idea, key, model) => {
                  const image = c.expressions.find((x) => x.id === (analysisImages[c.id] ?? c.expressions[0].id))?.image;
                  if (!image) throw new Error("Selecciona una imagen válida para analizar.");
                  return suggestAppearance(image, idea, key, model);
                }}
                preview={(appearance) => <><p><strong>Apariencia sugerida:</strong></p><p>{appearance}</p><p className="muted">La imagen se envía a Google para el análisis. Revisa la descripción antes de aplicarla.</p></>}
                apply={(appearance) => set(c.id, { appearance })} />
            </>
          )}
          <Text label="Pasado / biografía" area value={c.backstory} onChange={(backstory) => set(c.id, { backstory })}
            suggest={(key, model) => suggestField(story, `Pasado del personaje ${c.name}`, c.backstory, key, model)} />
          <Text label="Forma de hablar" value={c.speech} onChange={(speech) => set(c.id, { speech })}
            suggest={(key, model) => suggestField(story, `Forma de hablar del personaje ${c.name}`, c.speech, key, model)} />
          <label className="field"><span>Color del nombre</span>
            <input type="color" value={c.color} onChange={(e) => set(c.id, { color: e.target.value })} />
          </label>
          <p className="muted">Imágenes por expresión. Los fondos lisos se quitan solos al subirlas. La primera es la predeterminada.</p>
          <div className="row">
            {c.expressions.map((x) => (
              <figure key={x.id} className="thumb">
                <img src={x.image} alt={x.name} />
                <Text label="Nombre de la expresión" value={x.name}
                  onChange={(name) => set(c.id, { expressions: c.expressions.map((y) => (y.id === x.id ? { ...y, name } : y)) })}
                  suggest={(key, model) => suggestField(story, `Nombre de una expresión de ${c.name}`, x.name, key, model)} />
                <button onClick={() => strip(c, x)}>Quitar fondo</button>
                {x.original && <button onClick={() => setImage(c, x.id, { image: x.original!, original: undefined })}>Ver original</button>}
                <button className="danger" onClick={() => set(c.id, { expressions: c.expressions.filter((y) => y.id !== x.id) })}>Quitar</button>
              </figure>
            ))}
            <Upload label="+ Imagen" onFile={(data, name) => addImage(c, data, name)} />
          </div>
          <Generator label="Crear imagen o expresión con IA" reference={c.expressions[0]?.original ?? c.expressions[0]?.image}
            suffix={`Personaje de novela visual estilo anime: ${c.name}, ${c.age} años, ${c.gender}. ${c.appearance}. Fondo blanco liso, un solo personaje, apto para todo público. Si hay imagen de referencia, conserva su diseño`}
            onImage={(data, name) => addImage(c, data, name)} />
          <label className="field"><span>Tono de voz (grave a agudo)</span>
            <input type="range" min={0.5} max={1.8} step={0.1} value={c.voicePitch ?? 1} onChange={(e) => set(c.id, { voicePitch: Number(e.target.value) })} />
          </label>
          <button onClick={() => speak(`Hola, soy ${c.name}.`, c.voicePitch ?? 1)}>Probar voz</button>{" "}
          {c.expressions.length > 0 && <Framing character={c} set={(patch) => set(c.id, patch)} />}
          <button className="danger" onClick={() => confirm(`¿Borrar a ${c.name}?`) && onChange({
            ...story,
            characters: story.characters.filter((x) => x.id !== c.id),
            scenes: story.scenes.map((s) => ({
              ...s,
              lines: s.lines.map((l) => (l.speakerId === c.id ? { ...l, speakerId: "", expressionId: "" } : l)),
              choices: s.choices.map((o) => (o.affinityCharId === c.id ? { ...o, affinityCharId: "", affinity: 0 } : o)),
            })),
          })}>Borrar personaje</button>
        </section>
      ))}
    </>
  );
}
