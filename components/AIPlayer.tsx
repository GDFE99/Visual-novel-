"use client";
import { useEffect, useRef, useState, type FormEvent } from "react";
import type { Story } from "@/lib/types";
import { askAI, summarize, MODELS, type AIReply, type Turn } from "@/lib/ai";
import { toScene } from "@/lib/convert";
import { playSound, speak } from "@/lib/sound";
import { getPref, setPref, KEY, MODEL } from "@/lib/prefs";
import { read, write } from "@/lib/storage";
import { Face, Sprite } from "./art";

// summarized: turnos ya incluidos en la memoria. saved: turnos ya convertidos en escenas.
interface Chat {
  history: Turn[];
  index: number;
  memory?: string;
  summarized?: number;
  memoryByCharacter?: Record<string, { memory: string; summarized: number }>;
  saved?: number;
  participants?: string[];
}
const empty: Chat = { history: [], index: 0 };
const parse = (t?: Turn) => (t?.role === "model" ? (JSON.parse(t.text) as AIReply) : null);
const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
const threadMapKey = (storyId: string, characterId: string) => `ia-hilo:${storyId}:${characterId}`;

function tagHistory(history: Turn[], story: Story): Turn[] {
  const valid = new Set(story.characters.map((c) => c.id));
  const tagged = history.map((turn) => {
    const participants = new Set((turn.participants ?? []).filter((id) => valid.has(id)));
    if (turn.role === "user" && turn.characterId && valid.has(turn.characterId)) participants.add(turn.characterId);
    for (const line of parse(turn)?.lines ?? []) {
      const character = story.characters.find((c) => same(c.name, line.speaker));
      if (character) participants.add(character.id);
    }
    return { ...turn, participants: [...participants] };
  });
  for (let i = 1; i < tagged.length; i++) {
    if (tagged[i - 1].role !== "user" || tagged[i].role !== "model") continue;
    const shared = [...new Set([...(tagged[i - 1].participants ?? []), ...(tagged[i].participants ?? [])])];
    tagged[i - 1] = { ...tagged[i - 1], participants: shared };
    tagged[i] = { ...tagged[i], participants: shared };
  }
  return tagged;
}

function historyForCharacter(history: Turn[], characterId: string): Turn[] {
  return history.filter((turn) => turn.participants?.includes(characterId));
}

function participantsIn(chat: Chat, story: Story, fallbackId?: string): string[] {
  const valid = new Set(story.characters.map((c) => c.id));
  const hasTaggedHistory = chat.history.some((turn) => Array.isArray(turn.participants));
  const participants = new Set((hasTaggedHistory ? [] : chat.participants ?? []).filter((id) => valid.has(id)));
  if (fallbackId && valid.has(fallbackId)) participants.add(fallbackId);
  for (const turn of tagHistory(chat.history, story))
    for (const id of turn.participants ?? []) participants.add(id);
  return [...participants];
}

export default function AIPlayer({ story, onChange, onExit }: { story: Story; onChange: (s: Story) => void; onExit: () => void }) {
  const [chat, setChat] = useState<Chat | null>(null);
  const [key, setKey] = useState(() => getPref(KEY));
  const [model, setModel] = useState(() => getPref(MODEL) || MODELS[0]);
  const [setup, setSetup] = useState(() => !getPref(KEY));
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [view, setView] = useState<"" | "historial" | "memoria" | "afinidad" | "personaje">("");
  const [optionsOpen, setOptionsOpen] = useState(false);
  const [voice, setVoice] = useState(() => getPref("vineta-voz") === "1");
  const [selectedCharacterId, setSelectedCharacterId] = useState(story.characters[0]?.id ?? "");
  const [threadId, setThreadId] = useState(story.characters[0]?.id ?? "protagonista");
  const [notice, setNotice] = useState("");
  const alive = useRef(true);
  const firstCharacterId = story.characters[0]?.id;
  const chatKey = `ia:${story.id}:${threadId}`;

  useEffect(() => {
    const saved = getPref(`ia-personaje:${story.id}`);
    const characterId = story.characters.some((c) => c.id === saved) ? saved : firstCharacterId ?? "";
    setSelectedCharacterId(characterId);
    setThreadId(getPref(threadMapKey(story.id, characterId)) || characterId || "protagonista");
  }, [firstCharacterId, story.id]);

  useEffect(() => {
    alive.current = true;
    return () => { alive.current = false; };
  }, [story.id]);

  useEffect(() => {
    let active = true;
    setChat(null);
    setInput("");
    const load = async () => {
      try {
        let saved = await read<Chat>(chatKey);
        const isLegacyThread = !firstCharacterId || threadId === firstCharacterId;
        if (!saved && isLegacyThread) saved = await read<Chat>(`ia:${story.id}`);
        if (!active) return;
        const fallbackId = story.characters.some((c) => c.id === threadId) ? threadId : firstCharacterId;
        const current = saved ?? empty;
        const history = tagHistory(current.history, story);
        const normalized = { ...current, history };
        const participants = participantsIn(normalized, story, fallbackId);
        participants.forEach((id) => setPref(threadMapKey(story.id, id), threadId));
        setChat({ ...normalized, participants });
      } catch {
        if (active) {
          setError("No se pudo cargar la conversación.");
          setChat(empty);
        }
      }
    };
    void load();
    return () => { active = false; };
  }, [chatKey, firstCharacterId, story.id, story.characters, threadId]);

  const keep = (c: Chat) => {
    setChat(c);
    write(chatKey, c).catch(() => setError("No se pudo guardar la conversación."));
  };

  const reply = parse(chat?.history.at(-1));
  const lines = reply?.lines ?? [];
  const line = lines[chat?.index ?? 0];
  const selectedCharacter = story.characters.find((c) => c.id === selectedCharacterId) ?? story.characters[0];
  const lineKey = `${chat?.history.length}:${chat?.index}`;
  useEffect(() => playSound(line?.sound), [lineKey]);
  useEffect(() => {
    if (!voice || !line) return;
    speak(line.text, story.characters.find((c) => c.name === line.speaker)?.voicePitch ?? 1);
    return () => speak("");
  }, [lineKey, voice]);

  if (!chat) return <div className="player"><p className="ai-loading">Cargando conversación…</p></div>;

  const findCharacter = (name: string) => story.characters.find((c) => same(c.name, name));
  const speaker = line ? findCharacter(line.speaker) : undefined;
  const expressionOf = (name: string, expression: string) =>
    findCharacter(name)?.expressions.find((x) => same(x.name, expression))?.id ?? "";
  const done = chat.index >= lines.length - 1;
  const affinityOf = (history: Turn[]) => {
    const total: Record<string, number> = Object.fromEntries(story.characters.map((c) => [c.name, 0]));
    for (const t of history)
      for (const a of parse(t)?.affinity ?? []) {
        const c = findCharacter(a.character);
        if (c) total[c.name] += a.delta;
      }
    return total;
  };
  const activeHistory = selectedCharacter
    ? historyForCharacter(tagHistory(chat.history, story), selectedCharacter.id)
    : tagHistory(chat.history, story);
  const activeMemory = selectedCharacter ? chat.memoryByCharacter?.[selectedCharacter.id]?.memory ?? "" : "";
  const activeThreadParticipants = participantsIn(chat, story, selectedCharacter?.id);
  const activeThreadParticipantIds = new Set(activeThreadParticipants);
  const conversationCharacters = story.characters.filter((character) => activeThreadParticipantIds.has(character.id));
  const otherCharacters = story.characters.filter((character) => !activeThreadParticipantIds.has(character.id));
  const savedThreadCharacters = otherCharacters.filter((character) => {
    const savedThreadId = getPref(threadMapKey(story.id, character.id));
    return Boolean(savedThreadId && savedThreadId !== character.id && savedThreadId !== threadId);
  });
  const privateCharacters = otherCharacters.filter((character) => !savedThreadCharacters.includes(character));
  const affinity = affinityOf(activeHistory);
  const music = story.moods?.[reply?.mood ?? ""];
  const background = story.backgrounds.find((b) => b.id === story.scenes[0]?.backgroundId) ?? story.backgrounds[0];

  const recent = new Map<string, string>();
  for (const l of lines.slice(0, chat.index + 1)) {
    const c = findCharacter(l.speaker);
    if (c) recent.set(c.id, expressionOf(l.speaker, l.expression));
  }
  const others = [...recent].filter(([id]) => id !== selectedCharacter?.id);
  const visible: [string, string][] = selectedCharacter
    ? [[selectedCharacter.id, recent.get(selectedCharacter.id) ?? ""], ...others.slice(-2)]
    : others.slice(-3);
  const positions = visible.length === 1 ? ["centro"] : visible.length === 2 ? ["izquierda", "derecha"] : ["izquierda", "centro", "derecha"];

  // Pide la respuesta a un historial que termina en un mensaje del usuario.
  const ask = async (base: Chat, history: Turn[], playerCharacterId = selectedCharacter?.id) => {
    if (busy) return;
    if (!key) return setSetup(true);
    setBusy(true); setError(""); setNotice("");
    try {
      const taggedHistory = tagHistory(history, story);
      const playerHistory = playerCharacterId
        ? historyForCharacter(taggedHistory, playerCharacterId)
        : taggedHistory;
      const memoryKey = playerCharacterId ?? "protagonista";
      const memoryState = base.memoryByCharacter?.[memoryKey] ?? { memory: "", summarized: 0 };
      let memory = memoryState.memory;
      let summarized = Math.min(memoryState.summarized, playerHistory.length);
      if (playerHistory.length - summarized > 30) {
        const until = playerHistory.length - 13;
        try {
          memory = await summarize(memory, playerHistory.slice(summarized, until), key, model);
          summarized = until;
        } catch { /* se reintenta en el siguiente turno */ }
      }
      const playerCharacter = story.characters.find((c) => c.id === playerCharacterId);
      const next = await askAI(story, playerHistory.slice(summarized), {
        memory, affinity: affinityOf(playerHistory), playerCharacter,
      }, key, model);
      if (!alive.current) return;
      const responseParticipants = [...new Set([
        ...(playerCharacter ? [playerCharacter.id] : []),
        ...next.lines.flatMap((entry) => {
          const character = findCharacter(entry.speaker);
          return character ? [character.id] : [];
        }),
      ])];
      const completedHistory = [...taggedHistory];
      const lastTurn = completedHistory.at(-1);
      if (lastTurn?.role === "user") {
        completedHistory[completedHistory.length - 1] = {
          ...lastTurn,
          participants: [...new Set([...(lastTurn.participants ?? []), ...responseParticipants])],
        };
      }
      completedHistory.push({ role: "model", text: JSON.stringify(next), participants: responseParticipants });
      const memoryByCharacter = {
        ...base.memoryByCharacter,
        [memoryKey]: { memory, summarized },
      };
      const nextChat: Chat = {
        ...base, memoryByCharacter, history: completedHistory,
        index: 0,
      };
      nextChat.participants = participantsIn(nextChat, story, playerCharacter?.id);
      nextChat.participants.forEach((id) => setPref(threadMapKey(story.id, id), threadId));
      keep(nextChat);
      setInput("");
    } catch (e) {
      if (alive.current) setError((e as Error).message);
    } finally {
      if (alive.current) setBusy(false);
    }
  };
  const changeCharacter = (id: string) => {
    const character = story.characters.find((c) => c.id === id);
    if (!character) return;
    if (character.id === selectedCharacter?.id) { setView(""); return; }
    const sharesCurrentConversation = activeThreadParticipantIds.has(character.id);
    const mappedThreadId = getPref(threadMapKey(story.id, character.id));
    const nextThreadId = sharesCurrentConversation
      ? threadId
      : mappedThreadId && mappedThreadId !== threadId
        ? mappedThreadId
        : character.id;
    const otherParticipants = story.characters
      .filter((participant) => activeThreadParticipantIds.has(participant.id) && participant.id !== character.id)
      .map((participant) => participant.name);
    setSelectedCharacterId(character.id);
    setPref(`ia-personaje:${story.id}`, character.id);
    if (sharesCurrentConversation || nextThreadId === character.id)
      setPref(threadMapKey(story.id, character.id), nextThreadId);
    setView("");
    setOptionsOpen(false);
    if (!sharesCurrentConversation) {
      setThreadId(nextThreadId);
      setChat(null);
      setInput("");
      setError("");
      setNotice(nextThreadId === character.id
        ? `Ahora juegas como ${character.name}. Se abre su hilo privado; no verá los diálogos de esta conversación.`
        : `Ahora juegas como ${character.name}. Retomas un hilo guardado en el que participó.`);
      return;
    }
    const participants = [...new Set([...activeThreadParticipants, character.id])];
    participants.forEach((participantId) => setPref(threadMapKey(story.id, participantId), threadId));
    setChat({ ...chat, participants });
    setNotice(`Continúas el hilo compartido${otherParticipants.length ? ` con ${otherParticipants.join(", ")}` : ""}.`);
  };
  const send = (text: string) => {
    if (text.trim()) ask(chat, [...chat.history, {
      role: "user", text: text.trim(), characterId: selectedCharacter?.id, characterName: selectedCharacter?.name,
    }]);
  };
  const clamp = (n: number | undefined, max: number) => Math.min(n ?? 0, Math.max(max, 0));
  const regenerate = () => {
    const history = tagHistory(chat.history.slice(0, -1), story);
    const lastTurn = history.at(-1);
    if (lastTurn?.role === "user") {
      history[history.length - 1] = {
        ...lastTurn,
        participants: selectedCharacter ? [selectedCharacter.id] : [],
      };
    }
    ask({ ...chat, memoryByCharacter: {} }, history);
  };
  const undo = () => {
    const history = tagHistory(chat.history.slice(0, -2), story);
    const previous = parse(history.at(-1));
    const participants = participantsIn({ ...chat, history, participants: [] }, story,
      story.characters.some((c) => c.id === threadId) ? threadId : undefined);
    keep({ ...chat, history, participants, memoryByCharacter: {}, index: previous ? previous.lines.length - 1 : 0,
      summarized: clamp(chat.summarized, history.length), saved: clamp(chat.saved, history.length) });
    setError("");
  };
  const toScenes = () => {
    const pending = chat.history.slice(chat.saved ?? 0);
    if (!pending.length) return setNotice("No hay nada nuevo para guardar");
    onChange(toScene(story, pending));
    keep({ ...chat, saved: chat.history.length });
    setNotice("Guardado como escena editable");
  };

  const submit = (e: FormEvent) => { e.preventDefault(); send(input); };
  const transcript = activeHistory.flatMap((t) => {
    if (t.role === "user") {
      const name = t.characterName ?? story.characters.find((c) => c.id === t.characterId)?.name ?? "Tú";
      return [`${name}: ${t.text}`];
    }
    return (JSON.parse(t.text) as AIReply).lines.map((l) => `${l.speaker || "Narrador"}: ${l.text}`);
  });

  return (
    <div className="player" onClick={() => !done && keep({ ...chat, index: chat.index + 1 })}>
      <div className={`backdrop ${background ? "photo" : ""}`} style={background ? { backgroundImage: `url(${background.image})` } : undefined} />
      <div className={`cast ${visible.length === 2 ? "duo" : visible.length > 2 ? "ensemble" : ""}`}>
        {visible.map(([id, expressionId], i) => {
          const c = story.characters.find((x) => x.id === id)!;
          return <Sprite key={id} character={c} expressionId={expressionId} position={positions[i]}
            active={!line || speaker?.id === id} slotCount={visible.length} />;
        })}
      </div>
      <div className="scene-title">{story.title}</div>
      {selectedCharacter && (
        <button type="button" className="ai-player-badge" aria-label={`Juegas como ${selectedCharacter.name}. Cambiar personaje.`}
          disabled={busy} onClick={(e) => { e.stopPropagation(); setOptionsOpen(false); setView("personaje"); }}>
          <Face character={selectedCharacter} />
          <span><small>Juegas como</small><strong>{selectedCharacter.name}</strong>
            <small>{activeThreadParticipants.length > 1 ? "Hilo compartido" : "Hilo privado"}</small></span>
          <span className="ai-player-badge-chevron" aria-hidden="true">⌄</span>
        </button>
      )}
      {music && <audio key={reply?.mood} src={music} autoPlay loop />}
      {notice && <div className="toast ai-toast" role="status">{notice}</div>}
      <div className={`top ai-options ${optionsOpen ? "open" : ""}`} onClick={(e) => {
        e.stopPropagation();
        if (e.target instanceof Element && e.target.closest(".ai-options-list button")) setOptionsOpen(false);
      }}>
        <button className="ai-options-toggle" aria-expanded={optionsOpen} aria-controls="ai-options-list"
          onClick={() => setOptionsOpen(!optionsOpen)}>☰ Opciones</button>
        <div className="ai-options-list" id="ai-options-list" aria-label="Opciones de la partida">
          <button disabled={busy || !reply} onClick={regenerate}>Regenerar</button>
          <button disabled={busy || chat.history.length < 2} onClick={undo}>Deshacer</button>
          <button disabled={busy || !reply} onClick={toScenes}>Guardar como escena</button>
          <button onClick={() => setView("memoria")}>Memoria</button>
          <button onClick={() => setView("afinidad")}>Afinidad</button>
          <button onClick={() => setView("historial")}>Historial</button>
          <button aria-pressed={voice} onClick={() => { setVoice(!voice); setPref("vineta-voz", voice ? "" : "1"); }}>Voz</button>
          <button onClick={() => setSetup(true)}>Contexto y clave</button>
          <button disabled={busy} onClick={() => confirm("¿Empezar de cero esta conversación?") && keep(empty)}>Reiniciar</button>
          <button onClick={onExit}>✕ Salir</button>
        </div>
      </div>

      {reply && done && !busy && (
        <div className="choices" onClick={(e) => e.stopPropagation()}>
          {reply.suggestions.map((s) => <button key={s} onClick={() => send(s)}>{s}</button>)}
        </div>
      )}

      <div className={`textbox ai ${speaker ? "" : "narrador"} ${line?.thought ? "thought" : ""}`}>
        {speaker && line && (
          <div className="nameplate">
            <Face character={speaker} expressionId={expressionOf(line.speaker, line.expression)} />
            <strong style={{ background: speaker.color }}>{speaker.name}</strong>
          </div>
        )}
        <p aria-live="polite">
          {busy ? "Escribiendo…" : line?.text ?? "Escribe qué haces o qué dices para empezar."}
          {!busy && !done && <span className="next">▼</span>}
        </p>
        {error && <div className="ai-error" role="alert">{error}</div>}
        {done && (
          <form onSubmit={submit} onClick={(e) => e.stopPropagation()}>
            <input aria-label="Tu respuesta" placeholder="¿Qué dices o haces?" value={input} onChange={(e) => setInput(e.target.value)} />
            <button className="primary" disabled={busy}>Enviar</button>
          </form>
        )}
      </div>

      {view && (
        <div className="overlay" onClick={(e) => e.stopPropagation()}>
          <button className="ai-picker-close" onClick={() => setView("")}>Cerrar</button>
          {view === "historial" && (transcript.length ? transcript.map((t, i) => <p key={i}>{t}</p>) : <p>Todavía no hay historial.</p>)}
          {view === "afinidad" && story.characters.map((c) => <p key={c.id}>{c.name}: {affinity[c.name]} ♥</p>)}
          {view === "personaje" && (
            <>
              <h3>¿Como quién juegas?</h3>
              <p className="muted">Elige un personaje. Los que ya participan continúan este hilo; los demás abren su historia privada.</p>
              <section className="ai-character-group" aria-labelledby="ai-current-thread-heading">
                <h4 id="ai-current-thread-heading">En esta conversación</h4>
                <p className="muted">Cambiar aquí mantiene el hilo compartido.</p>
                <div className="ai-character-list">
                  {conversationCharacters.map((c) => (
                    <button key={c.id} className="ai-character-option" aria-pressed={c.id === selectedCharacter?.id}
                      disabled={busy || c.id === selectedCharacter?.id} onClick={() => changeCharacter(c.id)}>
                      <Face character={c} />
                      <span className="ai-character-option-copy"><strong>{c.name}</strong>
                        <small>{c.id === selectedCharacter?.id ? "Personaje actual" : "Continuar hilo compartido"}</small>
                      </span>
                    </button>
                  ))}
                </div>
              </section>
              {savedThreadCharacters.length > 0 && (
                <section className="ai-character-group" aria-labelledby="ai-saved-thread-heading">
                  <h4 id="ai-saved-thread-heading">Conversaciones guardadas</h4>
                  <p className="muted">Retoma un hilo anterior; solo verá los turnos en los que participó.</p>
                  <div className="ai-character-list">
                    {savedThreadCharacters.map((c) => (
                      <button key={c.id} className="ai-character-option" disabled={busy} onClick={() => changeCharacter(c.id)}>
                        <Face character={c} />
                        <span className="ai-character-option-copy"><strong>{c.name}</strong>
                          <small>Retomar conversación guardada</small>
                        </span>
                      </button>
                    ))}
                  </div>
                </section>
              )}
              {privateCharacters.length > 0 && (
                <section className="ai-character-group" aria-labelledby="ai-private-thread-heading">
                  <h4 id="ai-private-thread-heading">Otras historias</h4>
                  <p className="muted">No han participado en este diálogo. Al elegir uno, seguirá su propio hilo privado.</p>
                  <div className="ai-character-list">
                    {privateCharacters.map((c) => (
                      <button key={c.id} className="ai-character-option" disabled={busy} onClick={() => changeCharacter(c.id)}>
                        <Face character={c} />
                        <span className="ai-character-option-copy"><strong>{c.name}</strong>
                          <small>Ir a su hilo privado</small>
                        </span>
                      </button>
                    ))}
                  </div>
                </section>
              )}
            </>
          )}
          {view === "memoria" && (
            <label className="field"><span>Resumen privado de {selectedCharacter?.name ?? "este personaje"}. Se completa solo en historias largas y puedes editarlo o añadir datos.</span>
              <textarea rows={12} value={activeMemory} onChange={(e) => {
                if (!selectedCharacter) return;
                const memoryByCharacter = {
                  ...chat.memoryByCharacter,
                  [selectedCharacter.id]: {
                    memory: e.target.value,
                    summarized: chat.memoryByCharacter?.[selectedCharacter.id]?.summarized ?? 0,
                  },
                };
                keep({ ...chat, memoryByCharacter });
              }} />
            </label>
          )}
        </div>
      )}

      {setup && (
        <div className="overlay" onClick={(e) => e.stopPropagation()}>
          <h3>Conecta Gemini</h3>
          <p>Crea una clave en Google AI Studio (aistudio.google.com) y pégala aquí. Se guarda solo en este navegador, así que no la uses en un equipo compartido.</p>
          <p>Tu historia y tus mensajes se envían a Google. Con el nivel gratuito, Google puede usarlos para mejorar sus productos.</p>
          <label className="field"><span>Clave de API</span>
            <input type="password" autoComplete="off" value={key} onChange={(e) => setKey(e.target.value.trim())} />
          </label>
          <label className="field"><span>Modelo</span>
            <input list="modelos" value={model} onChange={(e) => setModel(e.target.value.trim())} />
            <datalist id="modelos">{MODELS.map((m) => <option key={m} value={m} />)}</datalist>
          </label>
          <label className="field"><span>Contexto de la historia para la IA</span>
            <textarea rows={5} placeholder="Mundo, tono, quién es el protagonista, secretos, hacia dónde quieres que vaya…"
              value={story.aiContext ?? ""} onChange={(e) => onChange({ ...story, aiContext: e.target.value })} />
          </label>
          <div className="row">
            <button className="primary" disabled={!key || !model} onClick={() => { setPref(KEY, key); setPref(MODEL, model); setError(""); setSetup(false); }}>Guardar y jugar</button>
            <button onClick={() => { setPref(KEY, ""); setKey(""); }}>Borrar clave</button>
            <button onClick={() => setSetup(false)}>Cerrar</button>
          </div>
        </div>
      )}
    </div>
  );
}
