"use client";
import { useEffect, useState } from "react";
import type { Choice, Line, SaveGame, Story } from "@/lib/types";
import { read, write } from "@/lib/storage";
import { playSound, speak } from "@/lib/sound";
import { Slots } from "./Slots";
import { Face, Sprite } from "./art";

type Panel = "" | "historial" | "perfiles" | "ajustes" | "guardar" | "cargar" | "estadisticas";
const PREFS = "vineta-ajustes";

function loadPrefs() {
  try { return { speed: 25, size: 1.25, voice: false, ...JSON.parse(localStorage.getItem(PREFS) ?? "{}") }; }
  catch { return { speed: 25, size: 1.25, voice: false }; }
}

export default function Player({ story, initial, onExit }: { story: Story; initial?: SaveGame; onExit: () => void }) {
  const initialStats = Object.fromEntries((story.stats ?? []).map((stat) => [stat.id, stat.initialValue ?? 50]));
  const start = (): SaveGame => ({ sceneId: story.scenes[0].id, lineIndex: 0, affinity: {}, stats: initialStats });
  const [game, setGame] = useState<SaveGame>(() => initial
    ? { ...initial, stats: { ...initialStats, ...initial.stats } }
    : start());
  const [shown, setShown] = useState(0);
  const [mode, setMode] = useState<"" | "auto" | "saltar">("");
  const [panel, setPanel] = useState<Panel>("");
  const [hidden, setHidden] = useState(false);
  const [log, setLog] = useState<string[]>([]);
  const [ended, setEnded] = useState(false);
  const [notice, setNotice] = useState("");
  const [heart, setHeart] = useState("");
  const [prefs, setPrefs] = useState<{ speed: number; size: number; voice: boolean }>(loadPrefs);

  const scene = story.scenes.find((s) => s.id === game.sceneId) ?? story.scenes[0];
  const line = scene.lines[Math.min(game.lineIndex, scene.lines.length - 1)];
  const speaker = story.characters.find((c) => c.id === line.speakerId);
  const typing = shown < line.text.length;
  const lastLine = game.lineIndex >= scene.lines.length - 1;
  const showChoices = lastLine && !typing && scene.choices.length > 0 && !ended;
  const background = story.backgrounds.find((b) => b.id === scene.backgroundId);

  // En pantalla queda el último sprite de cada posición dentro de la escena.
  const stage = new Map<string, Line>();
  for (const l of scene.lines.slice(0, game.lineIndex + 1)) {
    if (!l.speakerId) continue;
    for (const [pos, old] of stage) if (old.speakerId === l.speakerId) stage.delete(pos);
    stage.set(l.position, l);
  }

  const cg = story.gallery?.find((g) => g.id === line.cgId);

  useEffect(() => setShown(0), [line.id]);
  useEffect(() => playSound(line.sound), [line.id, line.sound]);
  useEffect(() => {
    if (!prefs.voice || mode === "saltar") return;
    speak(line.text, speaker?.voicePitch ?? 1);
    return () => speak("");
  }, [line.id, prefs.voice]);
  useEffect(() => {
    if (!cg) return;
    read<string[]>(`cg:${story.id}`)
      .then((u = []) => (u.includes(cg.id) ? undefined : write(`cg:${story.id}`, [...u, cg.id])))
      .catch(() => {});
  }, [cg?.id, story.id]);
  useEffect(() => {
    if (!typing || panel) return;
    const t = setTimeout(() => setShown((n) => n + 1), prefs.speed);
    return () => clearTimeout(t);
  }, [shown, typing, panel, prefs.speed]);
  useEffect(() => {
    try { localStorage.setItem(PREFS, JSON.stringify(prefs)); } catch { /* sin almacenamiento */ }
  }, [prefs]);
  useEffect(() => {
    write(`autoguardado:${story.id}:normal`, game).catch(() => setNotice("No se pudo actualizar el autoguardado."));
  }, [game, story.id]);
  useEffect(() => {
    if (!notice && !heart) return;
    const t = setTimeout(() => { setNotice(""); setHeart(""); }, 2000);
    return () => clearTimeout(t);
  }, [notice, heart]);

  const goTo = (sceneId: string, affinity = game.affinity, stats = game.stats ?? initialStats) => {
    if (!sceneId) { setGame({ ...game, affinity, stats }); setEnded(true); setMode(""); return; }
    setShown(0);
    setGame({ sceneId, lineIndex: 0, affinity, stats });
  };

  const advance = () => {
    if (ended || panel) return;
    if (hidden) return setHidden(false);
    if (typing) return setShown(line.text.length);
    if (showChoices) return;
    setLog((h) => [...h, `${speaker?.name ?? "Narrador"}: ${line.text}`]);
    if (!lastLine) { setShown(0); setGame({ ...game, lineIndex: game.lineIndex + 1 }); }
    else goTo(scene.nextId);
  };

  useEffect(() => {
    if (!mode || ended || panel || hidden || showChoices) return;
    if (mode === "auto" && typing) return;
    const t = setTimeout(() => {
      if (typing) setShown(line.text.length);
      else advance();
    }, mode === "auto" ? 1800 : 120);
    return () => clearTimeout(t);
  });

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") { setPanel(""); setHidden(false); return; }
      if (e.target instanceof HTMLButtonElement || e.target instanceof HTMLInputElement) return;
      if (e.key === " " || e.key === "Enter") { e.preventDefault(); advance(); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const choose = (c: Choice) => {
    const affinity = { ...game.affinity };
    const who = story.characters.find((x) => x.id === c.affinityCharId);
    if (who && c.affinity) {
      affinity[who.id] = (affinity[who.id] ?? 0) + c.affinity;
      setHeart(`${who.name} ${c.affinity > 0 ? "+" : ""}${c.affinity} ♥`);
    }
    const stats = { ...initialStats, ...game.stats };
    const reached = (story.stats ?? []).filter((stat) => {
      const before = stats[stat.id] ?? stat.initialValue ?? 50;
      const change = c.stats?.[stat.id] ?? 0;
      stats[stat.id] = Math.max(0, Math.min(100, before + change));
      return before < 100 && stats[stat.id] === 100;
    });
    if (reached.length)
      setNotice(`${reached.map((stat) => stat.name).join(", ")} llegó al 100%. La historia continúa.`);
    setMode("");
    setLog((h) => [...h, `${speaker?.name ?? "Narrador"}: ${line.text}`, `➤ ${c.text}`]);
    goTo(c.targetId, affinity, stats);
  };

  const load = (s: SaveGame) => {
    if (!story.scenes.some((x) => x.id === s.sceneId)) return setNotice("Esa escena ya no existe");
    setGame({ ...s, stats: { ...initialStats, ...s.stats } }); setShown(0); setEnded(false); setMode(""); setPanel(""); setNotice("Partida cargada");
  };
  const restart = () => { setGame(start()); setShown(0); setEnded(false); setLog([]); };
  const open = (p: Panel) => setPanel(panel === p ? "" : p);
  const toggle = (m: "auto" | "saltar") => setMode(mode === m ? "" : m);

  return (
    <div className="player" onClick={advance}>
      <div key={`${line.id}-fx`} className={`world ${line.effect === "temblor" ? "shake" : ""}`}>
        <div className={`backdrop ${background ? "photo" : ""}`} style={background ? { backgroundImage: `url(${background.image})` } : undefined} />
      </div>
      <div className="cast">
        {[...stage.values()].map((l) => {
          const c = story.characters.find((x) => x.id === l.speakerId);
          return c ? <Sprite key={c.id} character={c} expressionId={l.expressionId} position={l.position} active={l.speakerId === line.speakerId} /> : null;
        })}
      </div>
      {cg && <div className="cg" style={{ backgroundImage: `url(${cg.image})` }} />}
      {line.effect === "destello" && <div key={`${line.id}-flash`} className="flash" />}
      {scene.music && <audio src={scene.music} autoPlay loop />}
      <div key={scene.id} className="scene-title">{scene.title}</div>
      <button className="exit" onClick={(e) => { e.stopPropagation(); onExit(); }}>✕ Salir</button>
      {(notice || heart) && <div className={heart ? "toast heart" : "toast"} role="status">{heart || notice}</div>}

      {showChoices && !hidden && (
        <div className="choices" onClick={(e) => e.stopPropagation()}>
          {scene.choices.map((c) => <button key={c.id} onClick={() => choose(c)}>{c.text || "…"}</button>)}
        </div>
      )}

      {!hidden && (
        <div className={`textbox ${speaker ? "" : "narrador"} ${line.thought ? "thought" : ""}`}>
          {speaker && (
            <div className="nameplate">
              <Face character={speaker} expressionId={line.expressionId} />
              <strong style={{ background: speaker.color }}>{speaker.name}</strong>
            </div>
          )}
          <p style={{ fontSize: `${prefs.size}rem` }}>
            {line.text.slice(0, shown)}
            {!typing && !showChoices && <span className="next">▼</span>}
          </p>
          <div className="quick" onClick={(e) => e.stopPropagation()}>
            <button aria-pressed={mode === "auto"} onClick={() => toggle("auto")}>Auto</button>
            <button aria-pressed={mode === "saltar"} onClick={() => toggle("saltar")}>Saltar</button>
            <button onClick={() => open("historial")}>Historial</button>
            <button onClick={() => open("perfiles")}>Perfiles</button>
            <button onClick={() => open("guardar")}>Guardar</button>
            <button onClick={() => open("cargar")}>Cargar</button>
            {!!story.stats?.length && <button onClick={() => open("estadisticas")}>Estadísticas</button>}
            <button onClick={() => open("ajustes")}>Ajustes</button>
            <button onClick={() => setHidden(true)}>Ocultar</button>
          </div>
        </div>
      )}

      {panel && (
        <div className="overlay" onClick={(e) => e.stopPropagation()}>
          <button onClick={() => setPanel("")}>Cerrar</button>
          {panel === "guardar" && <Slots story={story} current={game} onSaved={(m) => { setNotice(m); setPanel(""); }} />}
          {panel === "cargar" && <Slots story={story} onLoad={load} />}
          {panel === "estadisticas" && (
            <>
              <h3>Estado del protagonista</h3>
              {(story.stats ?? []).map((stat) => {
                const value = game.stats?.[stat.id] ?? stat.initialValue ?? 50;
                return <div key={stat.id} className="stat-meter">
                  <div className="stat-meter-label"><strong>{stat.name}</strong><strong>{value}%</strong></div>
                  <progress max={100} value={value} aria-label={`${stat.name}: ${value}%`} />
                  <p className="muted">{stat.description}</p>
                </div>;
              })}
            </>
          )}
          {panel === "historial" && (log.length ? log.map((t, i) => <p key={i}>{t}</p>) : <p>Todavía no hay historial.</p>)}
          {panel === "perfiles" && story.characters.map((c) => (
            <article key={c.id} className="profile">
              <Face character={c} />
              <div>
                <h3>{c.name}</h3>
                <p>{[c.age && `${c.age} años`, c.gender, c.role].filter(Boolean).join(", ")}</p>
                {c.personality && <p>{c.personality}</p>}
                <p className="hearts">Afinidad: {game.affinity[c.id] ?? 0} ♥</p>
              </div>
            </article>
          ))}
          {panel === "ajustes" && (
            <>
              <label className="row"><input type="checkbox" className="check" checked={prefs.voice} onChange={(e) => setPrefs({ ...prefs, voice: e.target.checked })} /> Leer los diálogos en voz alta</label>
              <label className="field"><span>Velocidad del texto</span>
                <input type="range" min={5} max={60} value={65 - prefs.speed} onChange={(e) => setPrefs({ ...prefs, speed: 65 - Number(e.target.value) })} />
              </label>
              <label className="field"><span>Tamaño de letra</span>
                <input type="range" min={0.9} max={1.7} step={0.05} value={prefs.size} onChange={(e) => setPrefs({ ...prefs, size: Number(e.target.value) })} />
              </label>
            </>
          )}
        </div>
      )}

      {ended && (
        <div className="overlay center" onClick={(e) => e.stopPropagation()}>
          <h2>Fin</h2>
          <div className="row"><button className="primary" onClick={restart}>Volver a empezar</button><button onClick={onExit}>Salir</button></div>
        </div>
      )}
    </div>
  );
}
