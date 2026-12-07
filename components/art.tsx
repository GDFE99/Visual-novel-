"use client";
import { useEffect, useState } from "react";
import type { Character } from "@/lib/types";

export const imageOf = (c: Character, expressionId = "") =>
  (c.expressions.find((x) => x.id === expressionId) ?? c.expressions[0])?.image;

// Una imagen muy alargada se trata como cuerpo entero.
export function useTall(src?: string) {
  const [tall, setTall] = useState(false);
  useEffect(() => {
    if (!src) return;
    const img = new Image();
    img.onload = () => setTall(img.naturalHeight / img.naturalWidth > 1.8);
    img.src = src;
  }, [src]);
  return tall;
}

export const faceDefaults = (tall: boolean) => ({ faceX: 50, faceY: tall ? 14 : 25, faceZoom: tall ? 1.7 : 1.6 });

export function Face({ character, expressionId }: { character: Character; expressionId?: string }) {
  const src = imageOf(character, expressionId);
  const d = faceDefaults(useTall(src));
  const x = character.faceX ?? d.faceX, y = character.faceY ?? d.faceY, zoom = character.faceZoom ?? d.faceZoom;
  return (
    <span className="face" style={{ background: character.color }}>
      {src
        ? <img src={src} alt="" style={{ width: `${zoom * 100}%`, transform: `translate(-${x}%, -${y}%)` }} />
        : character.name.charAt(0)}
    </span>
  );
}

// Plano medio como en las novelas japonesas: las piernas quedan fuera de pantalla.
export function Sprite({ character, expressionId, position, active, slotCount = 1 }: {
  character: Character;
  expressionId: string;
  position: string;
  active: boolean;
  slotCount?: number;
}) {
  const src = imageOf(character, expressionId);
  const tall = useTall(src);
  if (!src) return null;
  const height = (tall ? 145 : 90) * (character.scale ?? 1);
  const split = slotCount > 1;
  const renderedHeight = split ? "auto" : `${height}%`;
  const bottom = split
    ? `${character.offsetY ?? 0}%`
    : `${(tall ? 90 - height : 0) + (character.offsetY ?? 0)}%`;
  return (
    <div className={`sprite ${position} ${active ? "talking" : "dim"} ${split ? "split" : ""}`} style={{ height: renderedHeight, bottom }}>
      <img src={src} alt={character.name}
        style={split ? { width: `${Math.min(character.scale ?? 1, 1) * 100}%` } : undefined} />
    </div>
  );
}
