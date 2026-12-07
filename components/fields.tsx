"use client";
import type { ReactNode } from "react";
import { fileToDataUrl } from "@/lib/storage";

export function Text({ label, value, onChange, area }: { label: string; value: string; onChange: (v: string) => void; area?: boolean }) {
  return (
    <label className="field">
      <span>{label}</span>
      {area
        ? <textarea rows={3} value={value} onChange={(e) => onChange(e.target.value)} />
        : <input value={value} onChange={(e) => onChange(e.target.value)} />}
    </label>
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
