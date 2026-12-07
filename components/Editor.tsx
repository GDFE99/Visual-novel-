"use client";
import { useState } from "react";
import type { Story } from "@/lib/types";
import { Select, Text } from "./fields";
import Characters from "./Characters";
import Backgrounds from "./Backgrounds";
import Scenes from "./Scenes";
import SceneMap from "./SceneMap";
import Extras from "./Extras";
import Assistant from "./Assistant";
import { suggestPlot } from "@/lib/assist";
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
