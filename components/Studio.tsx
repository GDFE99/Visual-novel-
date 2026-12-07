"use client";
import { useEffect, useRef, useState } from "react";
import type { AISaveGame, SaveGame, Story } from "@/lib/types";
import { demoStory, newStory, uid } from "@/lib/factory";
import { loadStories, read, saveStories } from "@/lib/storage";
import Editor from "./Editor";
import TitleScreen from "./TitleScreen";
import AIPlayer from "./AIPlayer";

type View = { name: "inicio" } | { name: "editar"; id: string }
  | { name: "jugar"; id: string; save?: SaveGame }
  | { name: "ia"; id: string; save?: AISaveGame };
interface Continues {
  normal: Record<string, SaveGame>;
  ai: Record<string, AISaveGame>;
}

declare global { interface Window { __STORY__?: Story } }

export default function Studio() {
  // Un juego compartido solo muestra su historia.
  const shared = typeof window === "undefined" ? undefined : window.__STORY__;
  return shared ? <TitleScreen story={shared} /> : <Workshop />;
}

function Workshop() {
  const [stories, setStories] = useState<Story[] | null>(null);
  const [view, setView] = useState<View>({ name: "inicio" });
  const [error, setError] = useState("");
  const canSave = useRef(false);
  const [continues, setContinues] = useState<Continues>({ normal: {}, ai: {} });

  useEffect(() => {
    loadStories()
      .then((s) => { canSave.current = true; setStories(s ?? [demoStory()]); })
      // Si no se pudo leer, no guardamos para no pisar lo que ya existe.
      .catch(() => { setError("No se pudo abrir el almacenamiento: los cambios no se guardarán."); setStories([demoStory()]); });
  }, []);

  useEffect(() => {
    if (!stories || view.name !== "inicio") return;
    let active = true;
    Promise.all(stories.map(async (story) => {
      const [normal, ai] = await Promise.all([
        read<SaveGame>(`autoguardado:${story.id}:normal`),
        read<AISaveGame>(`ia-autoguardado:${story.id}`),
      ]);
      return { storyId: story.id, normal, ai };
    })).then((saves) => {
      if (!active) return;
      const next: Continues = { normal: {}, ai: {} };
      for (const save of saves) {
        if (save.normal) next.normal[save.storyId] = save.normal;
        if (save.ai) next.ai[save.storyId] = save.ai;
      }
      setContinues(next);
    }).catch(() => {
      if (active) setError("No se pudieron leer los autoguardados.");
    });
    return () => { active = false; };
  }, [stories, view.name]);

  useEffect(() => {
    if (stories && canSave.current)
      saveStories(stories).catch(() => setError("No se pudo guardar. Exporta tu historia para no perderla."));
  }, [stories]);

  if (!stories) return <main className="wrap">Cargando…</main>;

  const current = view.name === "inicio" ? undefined : stories.find((s) => s.id === view.id);
  const update = (story: Story) => setStories(stories.map((s) => (s.id === story.id ? story : s)));
  const home = () => setView({ name: "inicio" });

  if (current && view.name === "jugar")
    return <TitleScreen story={current} initialSave={view.save}
      onAI={() => setView({ name: "ia", id: current.id })}
      onExit={() => setView({ name: "editar", id: current.id })} />;

  if (current && view.name === "ia")
    return <AIPlayer story={current} onChange={update} initialSave={view.save}
      onExit={() => setView({ name: "editar", id: current.id })} />;

  const add = (s: Story) => { setStories([...stories, s]); setView({ name: "editar", id: s.id }); };

  const importFile = async (file: File) => {
    try {
      const s = JSON.parse(await file.text()) as Story;
      if (!s.title || !Array.isArray(s.scenes) || !s.scenes.length || !Array.isArray(s.characters) || !Array.isArray(s.backgrounds))
        throw new Error();
      add({ ...s, id: uid() });
    } catch { setError("Ese archivo no es una historia válida."); }
  };

  return (
    <>
      {error && <p className="error" onClick={() => setError("")}>{error}</p>}
      {current ? (
        <Editor story={current} onChange={update} onBack={home} onPlay={() => setView({ name: "jugar", id: current.id })} onAI={() => setView({ name: "ia", id: current.id })} />
      ) : (
        <main className="wrap">
          <header className="hero home-hero">
            <div className="home-kicker">CREA · DECIDE · DESCUBRE</div>
            <h1>Estudio Viñeta</h1>
            <p>Tus personajes, tu guion, tu manga jugable.</p>
            <div className="home-stats" aria-label={`${stories.length} historias en tu biblioteca`}>
              <span>{stories.length} {stories.length === 1 ? "historia" : "historias"} en tu biblioteca</span>
              <span>Se guarda en este dispositivo</span>
            </div>
            <div className="row">
              <button className="primary" onClick={() => add(newStory())}>+ Nueva historia</button>
              <label className="button">Importar
                <input type="file" accept=".json" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) importFile(f); e.target.value = ""; }} />
              </label>
            </div>
          </header>
          <div className="grid">
            {stories.map((s) => (
              <article key={s.id} className="card story-card">
                <div className="cover story-cover" style={s.cover ? { backgroundImage: `url(${s.cover})` }
                  : s.backgrounds[0] ? { backgroundImage: `url(${s.backgrounds[0].image})` } : undefined}>
                  <span>{s.genre || "NOVELA VISUAL"}</span>
                </div>
                <div className="story-card-content">
                  <h3>{s.title}</h3>
                  <p className="muted">{s.synopsis || "Tu próxima historia empieza aquí."}</p>
                  <p className="story-meta">{s.scenes.length} escenas · {s.characters.length} personajes</p>
                  <div className="row story-actions">
                    {continues.normal[s.id] && <button className="primary" onClick={() => setView({ name: "jugar", id: s.id, save: continues.normal[s.id] })}>Continuar partida</button>}
                    {continues.ai[s.id] && <button className="primary" onClick={() => setView({ name: "ia", id: s.id, save: continues.ai[s.id] })}>Continuar con IA</button>}
                    <button className="primary" onClick={() => setView({ name: "jugar", id: s.id })}>Jugar</button>
                    <button onClick={() => setView({ name: "ia", id: s.id })}>Jugar con IA</button>
                    <button onClick={() => setView({ name: "editar", id: s.id })}>Editar</button>
                    <button className="danger" onClick={() => confirm(`¿Borrar "${s.title}"?`) && setStories(stories.filter((x) => x.id !== s.id))}>Borrar</button>
                  </div>
                </div>
              </article>
            ))}
          </div>
        </main>
      )}
    </>
  );
}
