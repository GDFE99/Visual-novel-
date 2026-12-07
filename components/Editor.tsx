"use client";
import { useState } from "react";
import type { Story, StoryStat } from "@/lib/types";
import { uid } from "@/lib/factory";
import { Select, Text } from "./fields";
import Characters from "./Characters";
import Backgrounds from "./Backgrounds";
import Scenes from "./Scenes";
import SceneMap from "./SceneMap";
import Extras from "./Extras";
import Assistant from "./Assistant";
import { suggestPlot, suggestStats } from "@/lib/assist";
import { download, exportGame } from "@/lib/share";

export interface TabProps { story: Story; onChange: (s: Story) => void }

const TABS = ["Historia", "Personajes", "Fondos", "Escenas", "Mapa", "Extras"] as const;

export default function Editor({ story, onChange, onBack, onPlay, onAI }: TabProps & { onBack: () => void; onPlay: () => void; onAI: () => void }) {
  const [tab, setTab] = useState<(typeof TABS)[number]>("Historia");

  const [scene, setScene] = useState("");
  const exportStory = () => download(`${story.title || "historia"}.json`, JSON.stringify(story), "application/json");
  const share = () => {
    if (!exportGame(story)) alert("Para compartir, abre la app desde probar-novela-visual.html e importa allí tu historia.");
  };

  return (
    <main className="wrap">
      <div className="row between">
        <button onClick={onBack}>← Inicio</button>
        <div className="row">
          <button onClick={exportStory}>Exportar</button>
          <button onClick={share}>Compartir juego</button>
          <button onClick={onAI}>Jugar con IA</button>
          <button className="primary" onClick={onPlay}>▶ Jugar</button>
        </div>
      </div>
      <h2>{story.title}</h2>
      <nav className="row tabs editor-tabs">
        {TABS.map((t) => <button key={t} className={t === tab ? "active" : ""} onClick={() => setTab(t)}>{t}</button>)}
      </nav>
      <div className="editor-section-select">
        <Select label="Sección de la historia" value={tab} onChange={(value) => {
          const next = TABS.find((t) => t === value);
          if (next) setTab(next);
        }}>
          {TABS.map((t) => <option key={t} value={t}>{t}</option>)}
        </Select>
      </div>
      {tab === "Historia" && (
        <section className="panel">
          <Text label="Título" value={story.title} onChange={(title) => onChange({ ...story, title })} />
          <Text label="Género" value={story.genre} onChange={(genre) => onChange({ ...story, genre })} />
          <Text label="Trama / sinopsis" area value={story.synopsis} onChange={(synopsis) => onChange({ ...story, synopsis })} />
          <Text label="Contexto para la IA: mundo, tono, reglas, secretos, hacia dónde va la historia" area value={story.aiContext ?? ""} onChange={(aiContext) => onChange({ ...story, aiContext })} />
          <Assistant label="Ayúdame con la trama" placeholder="Ej.: añade un misterio y un giro inesperado"
            ask={(idea, key, model) => suggestPlot(story, idea, key, model)}
            preview={(r) => <><p><strong>Género:</strong> {r.genre || "sin cambios"}</p><p className="pre">{r.synopsis}</p><p className="muted">Al aplicar se reemplaza la trama actual.</p></>}
            apply={(r) => onChange({ ...story, synopsis: r.synopsis, genre: r.genre || story.genre })} />
          <h3>Estadísticas que afectan al protagonista</h3>
          <p className="muted">Los indicadores van de 0 a 100. Las decisiones y la IA los actualizan; llegar a 100 muestra un aviso y la historia continúa.</p>
          {story.stats?.map((stat) => (
            <section key={stat.id} className="panel stat-editor">
              <Text label="Nombre" value={stat.name} onChange={(name) => onChange({
                ...story, stats: story.stats?.map((item) => item.id === stat.id ? { ...item, name } : item),
              })} />
              <Text label="Qué representa" area value={stat.description} onChange={(description) => onChange({
                ...story, stats: story.stats?.map((item) => item.id === stat.id ? { ...item, description } : item),
              })} />
              <label className="field"><span>Valor inicial (0-100)</span>
                <input type="number" min={0} max={100} value={stat.initialValue ?? 50} onChange={(e) => onChange({
                  ...story, stats: story.stats?.map((item) => item.id === stat.id
                    ? { ...item, initialValue: Math.max(0, Math.min(100, Number(e.target.value) || 0)) } : item),
                })} />
              </label>
              <button className="danger" onClick={() => onChange({
                ...story,
                stats: story.stats?.filter((item) => item.id !== stat.id),
                scenes: story.scenes.map((item) => ({
                  ...item,
                  choices: item.choices.map((choice) => {
                    const stats = { ...choice.stats };
                    delete stats[stat.id];
                    return { ...choice, stats };
                  }),
                })),
              })}>Quitar estadística</button>
            </section>
          ))}
          <div className="row">
            <button onClick={() => onChange({ ...story, stats: [...(story.stats ?? []), {
              id: uid(), name: "Nueva estadística", description: "", initialValue: 50,
            }] })}>+ Añadir estadística</button>
          </div>
          <Assistant label="Proponer estadísticas según la historia" placeholder="Ej.: prioriza el misterio, las relaciones o la supervivencia"
            ask={(idea, key, model) => suggestStats(story, idea, key, model)}
            preview={(stats: StoryStat[]) => <>
              <ul>{stats.map((stat) => <li key={stat.id}><strong>{stat.name}</strong> — {stat.description} (inicia en {stat.initialValue ?? 50})</li>)}</ul>
              <p className="muted">Al aplicar, reemplaza las estadísticas actuales y borra sus cambios asignados a decisiones.</p>
            </>}
            apply={(stats) => onChange({
              ...story,
              stats,
              scenes: story.scenes.map((item) => ({
                ...item,
                choices: item.choices.map((choice) => ({ ...choice, stats: {} })),
              })),
            })} />
        </section>
      )}
      {tab === "Personajes" && <Characters story={story} onChange={onChange} />}
      {tab === "Fondos" && <Backgrounds story={story} onChange={onChange} />}
      {tab === "Escenas" && <Scenes story={story} onChange={onChange} initial={scene} />}
      {tab === "Mapa" && <SceneMap story={story} onOpen={(id) => { setScene(id); setTab("Escenas"); }} />}
      {tab === "Extras" && <Extras story={story} onChange={onChange} />}
    </main>
  );
}
