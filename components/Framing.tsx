"use client";
import type { Character } from "@/lib/types";
import { Face, Sprite, faceDefaults, imageOf, useTall } from "./art";

export default function Framing({ character, set }: { character: Character; set: (p: Partial<Character>) => void }) {
  const d = faceDefaults(useTall(imageOf(character)));
  const slider = (label: string, key: "scale" | "offsetY" | "faceX" | "faceY" | "faceZoom", min: number, max: number, step: number, fallback: number) => (
    <label className="field"><span>{label}</span>
      <input type="range" min={min} max={max} step={step} value={character[key] ?? fallback} onChange={(e) => set({ [key]: Number(e.target.value) })} />
    </label>
  );
  return (
    <details className="framing">
      <summary>Ajustar encuadre y cara</summary>
      <div className="columns">
        <div className="preview">
          <Sprite character={character} expressionId="" position="centro" active />
          <div className="preview-box" />
        </div>
        <div>
          {slider("Tamaño", "scale", 0.5, 1.8, 0.05, 1)}
          {slider("Altura", "offsetY", -50, 30, 1, 0)}
          <Face character={character} />
          {slider("Cara: acercar", "faceZoom", 1, 6, 0.1, d.faceZoom)}
          {slider("Cara: izquierda o derecha", "faceX", 0, 100, 1, d.faceX)}
          {slider("Cara: arriba o abajo", "faceY", 0, 100, 1, d.faceY)}
          <button onClick={() => set({ scale: undefined, offsetY: undefined, faceX: undefined, faceY: undefined, faceZoom: undefined })}>Restablecer</button>
        </div>
      </div>
    </details>
  );
}
