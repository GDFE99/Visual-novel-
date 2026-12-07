"use client";
import { useState } from "react";
import { generateImage, IMAGE_MODEL } from "@/lib/image";
import { getPref, setPref, KEY } from "@/lib/prefs";

export default function Generator({ label, suffix, reference, onImage }: {
  label: string; suffix: string; reference?: string; onImage: (data: string, name: string) => void | Promise<void>;
}) {
  const [prompt, setPrompt] = useState("");
  const [key, setKey] = useState(() => getPref(KEY));
  const [model, setModel] = useState(() => getPref("vineta-modelo-imagen") || IMAGE_MODEL);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const run = async () => {
    setBusy(true); setError("");
    setPref(KEY, key); setPref("vineta-modelo-imagen", model);
    try {
      await onImage(await generateImage(`${prompt}. ${suffix}`, key, model, reference), prompt.slice(0, 24));
      setPrompt("");
    } catch (e) { setError((e as Error).message); }
    setBusy(false);
  };

  return (
    <details className="framing">
      <summary>{label}</summary>
      <p className="muted">Cada imagen tiene un costo en tu cuenta de Google: no hay nivel gratuito para imágenes.</p>
      <label className="field"><span>Descripción</span><textarea rows={2} value={prompt} onChange={(e) => setPrompt(e.target.value)} /></label>
      <div className="columns">
        <label className="field"><span>Clave de API</span><input type="password" value={key} onChange={(e) => setKey(e.target.value.trim())} /></label>
        <label className="field"><span>Modelo de imagen</span><input value={model} onChange={(e) => setModel(e.target.value.trim())} /></label>
      </div>
      <button disabled={busy || !key || !prompt.trim()} onClick={run}>{busy ? "Generando…" : "Generar imagen"}</button>
      {error && <p className="ai-error" role="alert">{error}</p>}
    </details>
  );
}
