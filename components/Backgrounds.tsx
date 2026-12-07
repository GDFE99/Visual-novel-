"use client";
import { uid } from "@/lib/factory";
import type { TabProps } from "./Editor";
import { Text, Upload } from "./fields";
import Generator from "./Generator";
import { suggestField } from "@/lib/assist";

export default function Backgrounds({ story, onChange }: TabProps) {
  const list = story.backgrounds;
  return (
    <section className="panel">
      <Upload label="+ Subir fondo" onFile={(image, name) => onChange({ ...story, backgrounds: [...list, { id: uid(), name, image }] })} />
      <Generator label="Crear fondo con IA" suffix="Fondo de novela visual estilo anime, horizontal, sin personajes ni texto"
        onImage={(image, name) => onChange({ ...story, backgrounds: [...list, { id: uid(), name, image }] })} />
      <div className="grid">
        {list.map((b) => (
          <figure key={b.id} className="card">
            <div className="cover" style={{ backgroundImage: `url(${b.image})` }} />
            <Text label="Nombre del fondo" value={b.name}
              onChange={(name) => onChange({ ...story, backgrounds: list.map((x) => (x.id === b.id ? { ...x, name } : x)) })}
              suggest={(key, model) => suggestField(story, "Nombre de un escenario", b.name, key, model)} />
            <button className="danger" onClick={() => onChange({
              ...story,
              backgrounds: list.filter((x) => x.id !== b.id),
              scenes: story.scenes.map((s) => (s.backgroundId === b.id ? { ...s, backgroundId: "" } : s)),
            })}>Quitar</button>
          </figure>
        ))}
      </div>
    </section>
  );
}
