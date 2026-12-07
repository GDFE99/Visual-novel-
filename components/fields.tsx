"use client";
import { useId, useState, type ReactNode } from "react";
import { MODELS } from "@/lib/ai";
import { getPref, setPref, KEY, MODEL } from "@/lib/prefs";
import { fileToDataUrl } from "@/lib/storage";

export function Text({ label, value, onChange, area, suggest }: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  area?: boolean;
  suggest?: (key: string, model: string) => Promise<string>;
}) {
  const id = useId();
  const [apiKey, setApiKey] = useState(() => getPref(KEY));
  const [needsKey, setNeedsKey] = useState(false);
  const [proposal, setProposal] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const propose = async () => {
    if (!suggest || busy) return;
    const key = getPref(KEY) || apiKey.trim();
    if (!key) {
      setNeedsKey(true);
      return;
    }
    setNeedsKey(false);
    setPref(KEY, key);
    setBusy(true);
    setError("");
    try {
      const result = await suggest(key, getPref(MODEL) || MODELS[0]);
      setProposal(result);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className={`field ${suggest ? "ai-text-field" : ""}`}>
      <div className="ai-text-field-heading">
        <label htmlFor={id}>{label}</label>
        {suggest && <button type="button" className="ai-field-propose" disabled={busy} onClick={propose}>
          {busy ? "Pensando…" : "Proponer"}
        </button>}
      </div>
      {area
        ? <textarea id={id} rows={3} value={value} onChange={(e) => onChange(e.target.value)} />
        : <input id={id} value={value} onChange={(e) => onChange(e.target.value)} />}
      {needsKey && !getPref(KEY) && (
        <div className="ai-field-key">
          <input type="password" aria-label="Clave de API de Gemini" placeholder="Clave de API de Gemini" value={apiKey}
            onChange={(e) => setApiKey(e.target.value.trim())} />
          <button type="button" disabled={busy || !apiKey.trim()} onClick={propose}>Generar</button>
        </div>
      )}
      {error && <p className="ai-field-error" role="alert">{error}</p>}
      {proposal && (
        <div className="ai-field-proposal">
          <p>{proposal}</p>
          <div className="row">
            <button type="button" className="primary" onClick={() => { onChange(proposal); setProposal(""); }}>Aplicar</button>
            <button type="button" onClick={() => setProposal("")}>Descartar</button>
          </div>
        </div>
      )}
    </div>
  );
}

export function Select({ label, value, onChange, children }: { label: string; value: string; onChange: (v: string) => void; children: ReactNode }) {
  return (
    <label className="field">
      <span>{label}</span>
      <select value={value} onChange={(e) => onChange(e.target.value)}>{children}</select>
    </label>
  );
}

export function Upload({ label, accept = "image/*", onFile }: { label: string; accept?: string; onFile: (data: string, name: string) => void }) {
  return (
    <label className="button">
      {label}
      <input type="file" accept={accept} hidden onChange={async (e) => {
        const input = e.target;
        const f = input.files?.[0];
        if (f) onFile(await fileToDataUrl(f), f.name.replace(/\.[^.]+$/, ""));
        input.value = "";
      }} />
    </label>
  );
}
