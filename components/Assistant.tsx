"use client";
import { useState, type ReactNode } from "react";
import { MODELS } from "@/lib/ai";
import { getPref, setPref, KEY, MODEL } from "@/lib/prefs";

// Pide una propuesta a la IA y la muestra antes de aplicarla.
export default function Assistant<T>({ label, placeholder, ask, preview, apply, disabled = false }: {
  label: string; placeholder: string;
  ask: (idea: string, key: string, model: string) => Promise<T>;
  preview: (result: T) => ReactNode;
  apply: (result: T) => void;
  disabled?: boolean;
}) {
  const [idea, setIdea] = useState("");
  const [key, setKey] = useState(() => getPref(KEY));
  const [needsKey, setNeedsKey] = useState(() => !getPref(KEY));
  const [result, setResult] = useState<T | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const run = async () => {
    setBusy(true); setError("");
    setPref(KEY, key);
    try { setResult(await ask(idea, key, getPref(MODEL) || MODELS[0])); }
    catch (e) { setError((e as Error).message); }
    setBusy(false);
  };

  return (
    <details className="framing" onToggle={() => { const k = getPref(KEY); if (k) setKey(k); setNeedsKey(!k); }}>
      <summary>{label}</summary>
      {needsKey && (
        <label className="field"><span>Clave de API de Gemini (lo que escribas se envía a Google)</span>
          <input type="password" value={key} onChange={(e) => setKey(e.target.value.trim())} />
        </label>
      )}
      <label className="field"><span>Indicaciones (opcional)</span>
        <textarea rows={2} placeholder={placeholder} value={idea} onChange={(e) => setIdea(e.target.value)} />
      </label>
      <button disabled={busy || !key || disabled} onClick={run}>{busy ? "Pensando…" : result ? "Otra propuesta" : "Proponer"}</button>
      {error && <p className="ai-error" role="alert">{error}</p>}
      {result !== null && (
        <div className="proposal">
          {preview(result)}
          <div className="row">
            <button className="primary" onClick={() => { apply(result); setResult(null); }}>Aplicar</button>
            <button onClick={() => setResult(null)}>Descartar</button>
          </div>
        </div>
      )}
    </details>
  );
}
