"use client";
import { useEffect, useState } from "react";
import type { SaveGame, Story } from "@/lib/types";
import { read } from "@/lib/storage";
import { Slots } from "./Slots";
import Player from "./Player";

export default function TitleScreen({ story, onExit }: { story: Story; onExit?: () => void }) {
  const [game, setGame] = useState<{ save?: SaveGame } | null>(null);
  const [panel, setPanel] = useState<"" | "cargar" | "galería">("");
  const [unlocked, setUnlocked] = useState<string[]>([]);
  const [big, setBig] = useState("");

  useEffect(() => {
    if (!game) read<string[]>(`cg:${story.id}`).then((u) => setUnlocked(u ?? []), () => {});
  }, [game, story.id]);

  if (game) return <Player story={story} initial={game.save} onExit={() => setGame(null)} />;

  const cover = story.cover || story.backgrounds[0]?.image;
  return (
    <div className="player title">
      <div className={`backdrop ${cover ? "photo" : ""}`} style={cover ? { backgroundImage: `url(${cover})` } : undefined} />
      {story.titleMusic && <audio src={story.titleMusic} autoPlay loop />}
      <div className="title-box">
        <h1>{story.title}</h1>
        {story.synopsis && <p>{story.synopsis}</p>}
        <button className="primary" onClick={() => setGame({})}>Nueva partida</button>
        <button onClick={() => setPanel("cargar")}>Cargar partida</button>
        {!!story.gallery?.length && <button onClick={() => setPanel("galería")}>Galería</button>}
        {onExit && <button onClick={onExit}>Salir</button>}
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
