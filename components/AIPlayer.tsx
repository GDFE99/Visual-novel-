"use client";
import { useEffect, useRef, useState, type FormEvent } from "react";
import type { AISaveGame, AIChatSave, Story } from "@/lib/types";
import { askAI, summarize, MODELS, type AIReply, type Turn } from "@/lib/ai";
import { toScene } from "@/lib/convert";
import { playSound, speak } from "@/lib/sound";
import { getPref, setPref, KEY, MODEL } from "@/lib/prefs";
import { read, write } from "@/lib/storage";
import { formatWorldTime, parseStartTime } from "@/lib/time";
import { Face, Sprite } from "./art";
import AISlots from "./AISlots";

// summarized: turnos ya incluidos en la memoria. saved: turnos ya convertidos en escenas.
interface Chat extends AIChatSave {}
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

function statsFromHistory(history: Turn[], story: Story): Record<string, number> {
  const stats = Object.fromEntries((story.stats ?? []).map((stat) => [stat.id, stat.initialValue ?? 50]));
  const known = new Set((story.stats ?? []).map((stat) => stat.id));
  for (const turn of history) {
    for (const change of parse(turn)?.stats ?? []) {
      if (!known.has(change.statId)) continue;
      stats[change.statId] = Math.max(0, Math.min(100, (stats[change.statId] ?? 50) + change.delta));
    }
  }
  return stats;
}

function statesForCharacter(history: Turn[], characterId: string) {
  for (let i = history.length - 1; i >= 0; i--) {
    const reply = parse(history[i]);
    if (reply?.characterStateCharacterId === characterId && reply.characterStates) return reply.characterStates;
  }
  return [];
}

function locationsForStory(value: unknown, story: Story): Record<string, string> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  const saved = value as Record<string, unknown>;
  return Object.fromEntries(story.characters.flatMap((character) => {
    const location = saved[character.id];
    return typeof location === "string" && location.trim()
      ? [[character.id, location.trim().slice(0, 120)]]
      : [];
  }));
}

function sameLocations(a: Record<string, string>, b: Record<string, string>) {
  const ids = new Set([...Object.keys(a), ...Object.keys(b)]);
  return [...ids].every((id) => a[id] === b[id]);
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

export default function AIPlayer({ story, onChange, onExit, initialSave }: {
  story: Story;
  onChange: (s: Story) => void;
  onExit: () => void;
  initialSave?: AISaveGame;
}) {
  const initialStats = Object.fromEntries((story.stats ?? []).map((stat) => [stat.id, stat.initialValue ?? 50]));
  const [chat, setChat] = useState<Chat | null>(() => initialSave?.chat
    ? { ...initialSave.chat, stats: { ...initialStats, ...initialSave.chat.stats } }
    : null);
  const [key, setKey] = useState(() => getPref(KEY));
  const [model, setModel] = useState(() => getPref(MODEL) || MODELS[0]);
  const [setup, setSetup] = useState(() => !getPref(KEY));
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [view, setView] = useState<"" | "historial" | "memoria" | "afinidad" | "perfiles" | "personaje" | "guardar" | "cargar" | "estadisticas">("");
  const [optionsOpen, setOptionsOpen] = useState(false);
  const [voice, setVoice] = useState(() => getPref("vineta-voz") === "1");
  const [selectedCharacterId, setSelectedCharacterId] = useState(initialSave?.characterId ?? story.characters[0]?.id ?? "");
  const [threadId, setThreadId] = useState(initialSave?.threadId ?? story.characters[0]?.id ?? "protagonista");
  const [notice, setNotice] = useState("");
  const [worldTimeMinutes, setWorldTimeMinutes] = useState<number | null>(initialSave?.worldTimeMinutes ?? null);
  const [characterLocations, setCharacterLocations] = useState<Record<string, string>>(
    () => locationsForStory(initialSave?.characterLocations, story),
  );
  const [worldClockReady, setWorldClockReady] = useState(false);
  const alive = useRef(true);
  const worldTimeRef = useRef<number | null>(initialSave?.worldTimeMinutes ?? null);
  const worldLocationsRef = useRef<Record<string, string>>(locationsForStory(initialSave?.characterLocations, story));
  const skipInitialLoad = useRef(Boolean(initialSave));
  const skipNextThreadLoad = useRef(false);
  const firstCharacterId = story.characters[0]?.id;
  const chatKey = `ia:${story.id}:${threadId}`;
  const worldClockKey = `ia-reloj:${story.id}`;
  const worldLocationsKey = `ia-ubicaciones:${story.id}`;

  const persistWorldTime = (time: number | null) => {
    const normalized = time === null ? null : Math.max(0, Math.floor(time));
    worldTimeRef.current = normalized;
    setWorldTimeMinutes(normalized);
    write(worldClockKey, normalized).catch(() => setError("No se pudo guardar el reloj de la historia."));
  };

  const persistCharacterLocations = (locations: Record<string, string>) => {
    const normalized = locationsForStory(locations, story);
    worldLocationsRef.current = normalized;
    setCharacterLocations(normalized);
    write(worldLocationsKey, normalized).catch(() => setError("No se pudieron guardar las ubicaciones de los personajes."));
  };

  useEffect(() => {
    if (initialSave) {
      setPref(`ia-personaje:${story.id}`, initialSave.characterId);
      setPref(threadMapKey(story.id, initialSave.characterId), initialSave.threadId);
      return;
    }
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
    setWorldClockReady(false);
    const load = async () => {
      try {
        let savedTime = initialSave?.worldTimeMinutes;
        if (typeof savedTime !== "number" || !Number.isFinite(savedTime) || savedTime < 0)
          savedTime = await read<number>(worldClockKey);
        const savedLocations = initialSave?.characterLocations
          ?? await read<Record<string, string>>(worldLocationsKey);
        if (!active) return;
        const time = typeof savedTime === "number" && Number.isFinite(savedTime) && savedTime >= 0
          ? Math.floor(savedTime)
          : null;
        worldTimeRef.current = time;
        setWorldTimeMinutes(time);
        const locations = locationsForStory(savedLocations, story);
        worldLocationsRef.current = locations;
        setCharacterLocations(locations);
        if (initialSave?.worldTimeMinutes !== undefined && time !== null)
          write(worldClockKey, time).catch(() => {
            if (active) setError("No se pudo actualizar el reloj de la historia.");
          });
        if (initialSave?.characterLocations !== undefined)
          write(worldLocationsKey, locations).catch(() => {
            if (active) setError("No se pudieron actualizar las ubicaciones de los personajes.");
          });
      } catch {
        if (active) {
          worldTimeRef.current = null;
          setWorldTimeMinutes(null);
          worldLocationsRef.current = {};
          setCharacterLocations({});
          setError("No se pudo cargar el reloj y las ubicaciones de la historia.");
        }
      } finally {
        if (active) setWorldClockReady(true);
      }
    };
    void load();
    return () => { active = false; };
  }, [initialSave?.characterLocations, initialSave?.worldTimeMinutes, story.id]);

  useEffect(() => {
    let active = true;
    if (skipInitialLoad.current) {
      skipInitialLoad.current = false;
      return () => { active = false; };
    }
    if (skipNextThreadLoad.current) {
      skipNextThreadLoad.current = false;
      return () => { active = false; };
    }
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
        const loaded = { ...normalized, stats: { ...initialStats, ...normalized.stats }, participants };
        setChat(loaded);
        const autoSave: AISaveGame = {
          threadId,
          characterId: selectedCharacterId,
          chat: loaded,
          savedAt: new Date().toISOString(),
          worldTimeMinutes: worldTimeRef.current ?? undefined,
          characterLocations: worldLocationsRef.current,
        };
        write(`ia-autoguardado:${story.id}`, autoSave).catch(() => {
          if (active) setError("No se pudo actualizar el autoguardado de IA.");
        });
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

  const keep = (c: Chat, characterId = selectedCharacterId, targetThreadId = threadId) => {
    setChat(c);
    write(`ia:${story.id}:${targetThreadId}`, c).catch(() => setError("No se pudo guardar la conversación."));
    const autoSave: AISaveGame = {
      threadId: targetThreadId,
      characterId,
      chat: c,
      savedAt: new Date().toISOString(),
      worldTimeMinutes: worldTimeRef.current ?? undefined,
      characterLocations: worldLocationsRef.current,
    };
    write(`ia-autoguardado:${story.id}`, autoSave).catch(() => setError("No se pudo actualizar el autoguardado de IA."));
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
  const reachedEnding = story.aiEndings?.find((ending) => ending.id === reply?.endingId);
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
  const activeCharacterStates = selectedCharacter ? statesForCharacter(activeHistory, selectedCharacter.id) : [];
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
  const playerUtterance = selectedCharacter
    ? [...activeHistory].reverse().find((turn) => turn.role === "user" && turn.characterId === selectedCharacter.id)?.text
    : undefined;
  const selectedLocation = selectedCharacter ? characterLocations[selectedCharacter.id] : undefined;
  const speakerLocation = speaker ? characterLocations[speaker.id] : undefined;
  const videoCallActive = Boolean(
    !busy && selectedCharacter && speaker && speaker.id !== selectedCharacter.id
    && (!selectedLocation || !speakerLocation || same(selectedLocation, speakerLocation)),
  );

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
  const ask = async (
    base: Chat,
    history: Turn[],
    playerCharacterId = selectedCharacter?.id,
    requestWorldTime = worldTimeRef.current,
    requestWorldLocations = worldLocationsRef.current,
  ) => {
    if (busy) return;
    if (!worldClockReady) return setError("Espera a que se cargue el reloj de la historia.");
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
      const currentStats = { ...initialStats, ...base.stats };
      const currentCharacterStates = playerCharacter
        ? statesForCharacter(playerHistory, playerCharacter.id)
        : [];
      const next = await askAI(story, playerHistory.slice(summarized), {
        memory, affinity: affinityOf(playerHistory), stats: currentStats,
        characterStates: currentCharacterStates, playerCharacter,
        worldTimeMinutes: requestWorldTime ?? undefined,
        characterLocations: requestWorldLocations,
      }, key, model);
      if (!alive.current) return;
      const statedTime = parseStartTime(next.statedTime);
      const nextWorldTime = statedTime !== undefined
        ? (requestWorldTime === null ? 0 : Math.floor(requestWorldTime / (24 * 60)) * 24 * 60) + statedTime
        : requestWorldTime === null
          ? (parseStartTime(next.initialTime) ?? 8 * 60) + (next.timeAdvanceMinutes ?? 0)
          : requestWorldTime + (next.timeAdvanceMinutes ?? 5);
      const nextWorldLocations = { ...requestWorldLocations };
      for (const update of next.characterLocations ?? []) {
        const character = findCharacter(update.character);
        if (character && !same(update.location, "sin determinar"))
          nextWorldLocations[character.id] = update.location;
      }
      next.previousWorldTimeMinutes = requestWorldTime;
      next.worldTimeMinutes = nextWorldTime;
      next.previousWorldLocations = { ...requestWorldLocations };
      next.worldLocations = nextWorldLocations;
      persistWorldTime(nextWorldTime);
      persistCharacterLocations(nextWorldLocations);
      next.characterStates ??= currentCharacterStates;
      next.characterStateCharacterId = playerCharacter?.id;
      const updatedStats = { ...currentStats };
      const knownStats = new Set((story.stats ?? []).map((stat) => stat.id));
      for (const change of next.stats ?? []) {
        if (!knownStats.has(change.statId)) continue;
        updatedStats[change.statId] = Math.max(0, Math.min(100,
          (updatedStats[change.statId] ?? 50) + Math.max(-100, Math.min(100, change.delta))));
      }
      const reachedStats = (story.stats ?? []).filter((stat) =>
        (currentStats[stat.id] ?? stat.initialValue ?? 50) < 100 && updatedStats[stat.id] === 100);
      const reachedStates = (next.characterStates ?? []).filter((state) =>
        state.value === 100 && !currentCharacterStates.some((previous) => previous.name === state.name && previous.value === 100));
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
        ...base, memoryByCharacter, history: completedHistory, stats: updatedStats,
        index: 0,
      };
      nextChat.participants = participantsIn(nextChat, story, playerCharacter?.id);
      nextChat.participants.forEach((id) => setPref(threadMapKey(story.id, id), threadId));
      keep(nextChat);
      const notices = [
        reachedStats.length && `${reachedStats.map((stat) => stat.name).join(", ")} llegó al 100%.`,
        reachedStates.length && `Estado crítico: ${reachedStates.map((state) => state.name).join(", ")}.`,
      ].filter(Boolean);
      if (notices.length) setNotice(`${notices.join(" ")} La historia continúa.`);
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
    keep({ ...chat, participants }, character.id, threadId);
    setNotice(`Continúas el hilo compartido${otherParticipants.length ? ` con ${otherParticipants.join(", ")}` : ""}.`);
  };
  const send = (text: string) => {
    if (text.trim() && !reachedEnding) ask(chat, [...chat.history, {
      role: "user", text: text.trim(), characterId: selectedCharacter?.id, characterName: selectedCharacter?.name,
    }]);
  };
  const clamp = (n: number | undefined, max: number) => Math.min(n ?? 0, Math.max(max, 0));
  const regenerate = () => {
    const history = tagHistory(chat.history.slice(0, -1), story);
    const previousReply = parse(chat.history.at(-1));
    const lastTurn = history.at(-1);
    if (lastTurn?.role === "user") {
      history[history.length - 1] = {
        ...lastTurn,
        participants: selectedCharacter ? [selectedCharacter.id] : [],
      };
    }
    const regenerateFromTime = previousReply?.worldTimeMinutes === worldTimeRef.current
      && previousReply.previousWorldTimeMinutes !== undefined
      ? previousReply.previousWorldTimeMinutes
      : worldTimeRef.current;
    const regenerateFromLocations = previousReply?.worldLocations
      && sameLocations(worldLocationsRef.current, previousReply.worldLocations)
      ? previousReply.previousWorldLocations ?? worldLocationsRef.current
      : worldLocationsRef.current;
    ask({ ...chat, memoryByCharacter: {}, stats: statsFromHistory(history, story) }, history,
      selectedCharacter?.id, regenerateFromTime, regenerateFromLocations);
  };
  const undo = () => {
    const history = tagHistory(chat.history.slice(0, -2), story);
    const removedReply = parse(chat.history.at(-1));
    if (removedReply?.worldTimeMinutes === worldTimeRef.current
      && removedReply.previousWorldTimeMinutes !== undefined)
      persistWorldTime(removedReply.previousWorldTimeMinutes);
    if (removedReply?.worldLocations
      && sameLocations(worldLocationsRef.current, removedReply.worldLocations)
      && removedReply.previousWorldLocations)
      persistCharacterLocations(removedReply.previousWorldLocations);
    const previous = parse(history.at(-1));
    const participants = participantsIn({ ...chat, history, participants: [] }, story,
      story.characters.some((c) => c.id === threadId) ? threadId : undefined);
    keep({ ...chat, history, participants, memoryByCharacter: {}, stats: statsFromHistory(history, story), index: previous ? previous.lines.length - 1 : 0,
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

  const loadAISave = (save: AISaveGame) => {
    if ((save.characterId && !story.characters.some((character) => character.id === save.characterId))
      || !Array.isArray(save.chat?.history)) {
      setError("Esta ranura de IA no pertenece a una partida válida de esta historia.");
      return;
    }
    const restored: Chat = {
      ...save.chat,
      stats: { ...initialStats, ...save.chat.stats },
    };
    if (typeof save.worldTimeMinutes === "number" && Number.isFinite(save.worldTimeMinutes) && save.worldTimeMinutes >= 0)
      persistWorldTime(save.worldTimeMinutes);
    if (save.characterLocations)
      persistCharacterLocations(save.characterLocations);
    if (save.threadId !== threadId) skipNextThreadLoad.current = true;
    setSelectedCharacterId(save.characterId);
    setThreadId(save.threadId);
    setPref(`ia-personaje:${story.id}`, save.characterId);
    setPref(threadMapKey(story.id, save.characterId), save.threadId);
    setChat(restored);
    setView("");
    setError("");
    setNotice("Partida de IA cargada.");
    write(`ia:${story.id}:${save.threadId}`, restored).catch(() => setError("No se pudo restaurar el hilo de IA."));
    write(`ia-autoguardado:${story.id}`, {
      ...save,
      chat: restored,
      worldTimeMinutes: worldTimeRef.current ?? undefined,
      characterLocations: worldLocationsRef.current,
    }).catch(() => setError("No se pudo actualizar el autoguardado de IA."));
  };
  const currentSave: AISaveGame = {
    threadId,
    characterId: selectedCharacterId,
    chat,
    savedAt: new Date().toISOString(),
    worldTimeMinutes: worldTimeRef.current ?? undefined,
    characterLocations: worldLocationsRef.current,
  };
  const activeStats = { ...initialStats, ...chat.stats };

  const submit = (e: FormEvent) => { e.preventDefault(); send(input); };
  const transcript = activeHistory.flatMap((t) => {
    if (t.role === "user") {
      const name = t.characterName ?? story.characters.find((c) => c.id === t.characterId)?.name ?? "Tú";
      return [`${name}: ${t.text}`];
    }
    return (JSON.parse(t.text) as AIReply).lines.map((l) => `${l.speaker || "Narrador"}: ${l.text}`);
  });

  return (
    <div className={`player ${videoCallActive ? "ai-video-call-active" : ""}`}
      onClick={() => !done && keep({ ...chat, index: chat.index + 1 })}>
      <div className={`backdrop ${background ? "photo" : ""}`} style={background ? { backgroundImage: `url(${background.image})` } : undefined} />
      <div className={`cast ${visible.length === 2 ? "duo" : visible.length > 2 ? "ensemble" : ""} ${videoCallActive ? "ai-call-hidden" : ""}`}>
        {visible.map(([id, expressionId], i) => {
          const c = story.characters.find((x) => x.id === id)!;
          return <Sprite key={id} character={c} expressionId={expressionId} position={positions[i]}
            active={!line || speaker?.id === id} slotCount={visible.length} />;
        })}
      </div>
      <div className="scene-title ai-scene-title">{story.title}</div>
      <div className="ai-world-clock" role="status" aria-live="polite">
        <span>HORA DE LA HISTORIA</span>
        <strong>{worldClockReady ? formatWorldTime(worldTimeMinutes) : "Cargando reloj..."}</strong>
      </div>
      {videoCallActive && selectedCharacter && speaker && line && (
        <section className="ai-call-view" aria-label={`Conversación entre ${selectedCharacter.name} y ${speaker.name}`}>
          <article className="ai-call-person ai-call-listener">
            <div className="ai-call-person-heading">
              <Face character={selectedCharacter} />
              <div><small>TU PERSONAJE</small><strong>{selectedCharacter.name}</strong></div>
            </div>
            <p className="ai-call-caption">{playerUtterance || "Escucha la respuesta..."}</p>
          </article>
          <article className="ai-call-person ai-call-speaker">
            <div className="ai-call-person-heading">
              <Face character={speaker} expressionId={expressionOf(line.speaker, line.expression)} />
              <div><small>HABLANDO</small><strong>{speaker.name}</strong></div>
            </div>
            <p className="ai-call-caption" aria-live="polite">{line.text}</p>
          </article>
        </section>
      )}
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
          <button onClick={() => setView("estadisticas")}>Estado del personaje</button>
          <button onClick={() => setView("guardar")}>Guardar partida</button>
          <button onClick={() => setView("cargar")}>Cargar partida</button>
          <button onClick={() => setView("perfiles")}>Personajes</button>
          <details className="ai-options-group">
            <summary>Respuesta y escena</summary>
            <div className="ai-options-group-actions">
              <button disabled={busy || !reply || Boolean(reachedEnding)} onClick={regenerate}>Regenerar respuesta</button>
              <button disabled={busy || chat.history.length < 2} onClick={undo}>Deshacer turno</button>
              <button disabled={busy || !reply} onClick={toScenes}>Guardar como escena</button>
            </div>
          </details>
          <details className="ai-options-group">
            <summary>Información e IA</summary>
            <div className="ai-options-group-actions">
              <button onClick={() => setView("afinidad")}>Afinidad</button>
              <button onClick={() => setView("memoria")}>Memoria</button>
              <button onClick={() => setView("historial")}>Historial</button>
              <button aria-pressed={voice} onClick={() => { setVoice(!voice); setPref("vineta-voz", voice ? "" : "1"); }}>Voz</button>
              <button onClick={() => setSetup(true)}>Contexto y clave</button>
            </div>
          </details>
          <details className="ai-options-group">
            <summary>Salir o reiniciar</summary>
            <div className="ai-options-group-actions">
              <button disabled={busy} onClick={() => confirm("¿Empezar de cero esta conversación?") && keep({ ...empty, stats: initialStats })}>Reiniciar partida</button>
              <button onClick={onExit}>Salir</button>
            </div>
          </details>
        </div>
      </div>

      {reply && done && !busy && !videoCallActive && !reachedEnding && (
        <div className="choices" onClick={(e) => e.stopPropagation()}>
          {reply.suggestions.map((s) => <button key={s} onClick={() => send(s)}>{s}</button>)}
        </div>
      )}

      <div className={`textbox ai ${speaker ? "" : "narrador"} ${line?.thought ? "thought" : ""} ${videoCallActive ? "call-dialog" : ""}`}>
        {speaker && line && !videoCallActive && (
          <div className="nameplate">
            <Face character={speaker} expressionId={expressionOf(line.speaker, line.expression)} />
            <strong style={{ background: speaker.color }}>{speaker.name}</strong>
          </div>
        )}
        {videoCallActive
          ? !done && <p className="ai-call-continue">Toca para continuar la conversación <span className="next">▼</span></p>
          : <p aria-live="polite">
            {busy ? "Escribiendo…" : line?.text ?? "Escribe qué haces o qué dices para empezar."}
            {!busy && !done && <span className="next">▼</span>}
          </p>}
        {error && <div className="ai-error" role="alert">{error}</div>}
        {done && reachedEnding && (
          <div className="ai-ending-result" role="status"><strong>Final: {reachedEnding.title}</strong></div>
        )}
        {done && !reachedEnding && (
          <>
            {videoCallActive && reply && reply.suggestions.length > 0 && (
              <div className="ai-call-suggestions" onClick={(e) => e.stopPropagation()}>
                {reply.suggestions.map((suggestion) => (
                  <button type="button" key={suggestion} onClick={() => send(suggestion)}>{suggestion}</button>
                ))}
              </div>
            )}
            <form onSubmit={submit} onClick={(e) => e.stopPropagation()}>
              <input aria-label="Tu respuesta" placeholder="¿Qué dices o haces?" value={input} onChange={(e) => setInput(e.target.value)} />
              <button className="primary" disabled={busy || !worldClockReady}>Enviar</button>
            </form>
          </>
        )}
      </div>

      {view && (
        <div className="overlay" onClick={(e) => e.stopPropagation()}>
          <button className="ai-picker-close" onClick={() => setView("")}>Cerrar</button>
          {view === "guardar" && (
            <>
              <h3>Guardar partida de IA</h3>
              <AISlots story={story} current={currentSave} onSaved={(message) => { setNotice(message); setView(""); }} />
            </>
          )}
          {view === "cargar" && (
            <>
              <h3>Cargar partida de IA</h3>
              <AISlots story={story} onLoad={loadAISave} />
            </>
          )}
          {view === "estadisticas" && (
            <>
              <h3>Estado de {selectedCharacter?.name ?? "tu personaje"}</h3>
              <p className="muted">La IA actualiza estas condiciones según lo que ocurre en la historia.</p>
              {activeCharacterStates.length
                ? activeCharacterStates.map((state) => (
                  <div key={state.name} className="stat-meter">
                    <div className="stat-meter-label"><strong>{state.name}</strong><strong>{state.value}%</strong></div>
                    <progress max={100} value={state.value} aria-label={`${state.name}: ${state.value}%`} />
                    <p className="muted">{state.description}</p>
                  </div>
                ))
                : <p className="muted">Aún no hay condiciones destacables. La IA las detectará al avanzar la historia.</p>}
              {!!story.stats?.length && (
                <>
                  <h3>Indicadores de la historia</h3>
                  {(story.stats ?? []).map((stat) => {
                    const value = activeStats[stat.id] ?? stat.initialValue ?? 50;
                    return <div key={stat.id} className="stat-meter">
                      <div className="stat-meter-label"><strong>{stat.name}</strong><strong>{value}%</strong></div>
                      <progress max={100} value={value} aria-label={`${stat.name}: ${value}%`} />
                      <p className="muted">{stat.description}</p>
                    </div>;
                  })}
                </>
              )}
            </>
          )}
          {view === "historial" && (transcript.length ? transcript.map((t, i) => <p key={i}>{t}</p>) : <p>Todavía no hay historial.</p>)}
          {view === "afinidad" && story.characters.map((c) => <p key={c.id}>{c.name}: {affinity[c.name]} ♥</p>)}
          {view === "perfiles" && (
            <>
              <h3>Personajes</h3>
              {story.characters.map((c) => (
                <article key={c.id} className="profile">
                  <Face character={c} />
                  <div>
                    <h3>{c.name}</h3>
                    <p>{[c.age && `${c.age} años`, c.gender, c.role].filter(Boolean).join(", ")}</p>
                    <p><strong>Ubicación actual:</strong> {characterLocations[c.id] ?? "Sin determinar"}</p>
                    {c.personality && <p><strong>Personalidad:</strong> {c.personality}</p>}
                    {c.appearance && <p><strong>Apariencia:</strong> {c.appearance}</p>}
                    {c.backstory && <p><strong>Historia:</strong> {c.backstory}</p>}
                    {c.speech && <p><strong>Forma de hablar:</strong> {c.speech}</p>}
                    <p className="hearts">Afinidad: {affinity[c.name] ?? 0} ♥</p>
                  </div>
                </article>
              ))}
            </>
          )}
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
