"use client";
import { uid } from "@/lib/factory";
import { MOODS } from "@/lib/sound";
import type { TabProps } from "./Editor";
import { Text, Upload } from "./fields";
import Generator from "./Generator";
import { suggestField } from "@/lib/assist";

export default function Extras({ story, onChange }: TabProps) {
  const gallery = story.gallery ?? [];
  const moods = story.moods ?? {};
  const add = (image: string, name: string) => onChange({ ...story, gallery: [...gallery, { id: uid(), name, image }] });

  return (
    <>
      <section className="panel">
        <h3>Portada y música de título</h3>
        <div className="row">
          <Upload label={story.cover ? "Cambiar portada" : "+ Portada"} onFile={(cover) => onChange({ ...story, cover })} />
          {story.cover && <button onClick={() => onChange({ ...story, cover: "" })}>Quitar portada</button>}
          <Upload label={story.titleMusic ? "Cambiar música" : "+ Música de título"} accept="audio/*" onFile={(titleMusic) => onChange({ ...story, titleMusic })} />
          {story.titleMusic && <button onClick={() => onChange({ ...story, titleMusic: "" })}>Quitar música</button>}
        </div>
        {story.cover && <div className="cover" style={{ backgroundImage: `url(${story.cover})` }} />}
      </section>
      <section className="panel">
        <h3>Música según el momento (modo IA)</h3>
        <p className="muted">La IA elige el ambiente y suena la pista que hayas subido para él.</p>
        {MOODS.map((m) => (
          <div key={m} className="row">
            <Upload label={`${moods[m] ? "Cambiar" : "+"} ${m}`} accept="audio/*" onFile={(a) => onChange({ ...story, moods: { ...moods, [m]: a } })} />
            {moods[m] && <><audio controls src={moods[m]} /><button onClick={() => onChange({ ...story, moods: { ...moods, [m]: "" } })}>Quitar</button></>}
          </div>
        ))}
      </section>
      <section className="panel">
        <h3>Galería (imágenes especiales)</h3>
        <p className="muted">Asígnalas a un diálogo en Escenas. Se desbloquean al llegar a él.</p>
        <Upload label="+ Imagen especial" onFile={add} />
        <Generator label="Crear con IA" suffix="Ilustración anime horizontal, apta para todo público" onImage={add} />
        <div className="grid">
          {gallery.map((g) => (
            <figure key={g.id} className="card">
              <div className="cover" style={{ backgroundImage: `url(${g.image})` }} />
              <Text label="Nombre de la imagen" value={g.name}
                onChange={(name) => onChange({ ...story, gallery: gallery.map((x) => (x.id === g.id ? { ...x, name } : x)) })}
                suggest={(key, model) => suggestField(story, "Nombre de una imagen especial", g.name, key, model)} />
              <button className="danger" onClick={() => onChange({
                ...story, gallery: gallery.filter((x) => x.id !== g.id),
                scenes: story.scenes.map((s) => ({ ...s, lines: s.lines.map((l) => (l.cgId === g.id ? { ...l, cgId: "" } : l)) })),
              })}>Quitar</button>
            </figure>
          ))}
        </div>
      </section>
    </>
  );
}
