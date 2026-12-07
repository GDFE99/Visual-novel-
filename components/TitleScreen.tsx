"use client";
import { useEffect, useState } from "react";
import type { SaveGame, Story } from "@/lib/types";
import { read } from "@/lib/storage";
import { Slots } from "./Slots";
import Player from "./Player";

export default function TitleScreen({ story, onExit, onAI, initialSave }: {
  story: Story;
  onExit?: () => void;
  onAI?: () => void;
  initialSave?: SaveGame;
}) {
  const [game, setGame] = useState<{ save?: SaveGame } | null>(() => initialSave ? { save: initialSave } : null);
  const [panel, setPanel] = useState<"" | "cargar" | "galería">("");
  const [unlocked, setUnlocked] = useState<string[]>([]);
  const [big, setBig] = useState("");
  const [autoSave, setAutoSave] = useState<SaveGame | null>(null);

  useEffect(() => {
    if (!game) {
      read<string[]>(`cg:${story.id}`).then((u) => setUnlocked(u ?? []), () => {});
      read<SaveGame>(`autoguardado:${story.id}:normal`)
        .then((save) => setAutoSave(save && story.scenes.some((scene) => scene.id === save.sceneId) ? save : null))
        .catch(() => setAutoSave(null));
    }
  }, [game, story.id]);

  if (game) return <Player story={story} initial={game.save} onExit={() => setGame(null)} />;

  const cover = story.cover || story.backgrounds[0]?.image;
  return (
    <div className="player title">
      <div className={`backdrop ${cover ? "photo" : ""}`} style={cover ? { backgroundImage: `url(${cover})` } : undefined} />
      {story.titleMusic && <audio src={story.titleMusic} autoPlay loop />}
      <div className="title-box">
        <section className="title-panel">
          <div className="title-kicker">UNA HISTORIA INTERACTIVA</div>
          <h1>{story.title}</h1>
          {story.synopsis && <p>{story.synopsis}</p>}
          <div className="title-actions">
            {autoSave && <button className="primary" onClick={() => setGame({ save: autoSave })}>Continuar partida</button>}
            <button className="primary" onClick={() => setGame({})}>Nueva partida</button>
            <button onClick={() => setPanel("cargar")}>Cargar partida</button>
            {onAI && <button onClick={onAI}>Jugar con IA</button>}
            {!!story.gallery?.length && <button onClick={() => setPanel("galería")}>Galería</button>}
            {onExit && <button onClick={onExit}>Salir</button>}
          </div>
        </section>
      </div>
      {panel && (
        <div className="overlay">
          <button onClick={() => { setPanel(""); setBig(""); }}>Cerrar</button>
          {panel === "cargar" ? <Slots story={story} onLoad={(save) => { setPanel(""); setGame({ save }); }} /> : (
            <>
              {big && <img className="cg-big" src={big} alt="" onClick={() => setBig("")} />}
              <div className="grid">
                {story.gallery?.map((g) => unlocked.includes(g.id)
                  ? <button key={g.id} className="card" onClick={() => setBig(g.image)}><div className="cover" style={{ backgroundImage: `url(${g.image})` }} />{g.name}</button>
                  : <div key={g.id} className="card locked">Bloqueada</div>)}
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
