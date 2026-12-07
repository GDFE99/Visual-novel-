"use client";
import type { Story } from "@/lib/types";

const W = 170, H = 54, GX = 40, GY = 50;

export default function SceneMap({ story, onOpen }: { story: Story; onOpen: (id: string) => void }) {
  const targets = (id: string) => {
    const s = story.scenes.find((x) => x.id === id)!;
    const ids = s.choices.length ? s.choices.map((c) => c.targetId) : [s.nextId];
    return [...new Set(ids.filter((t) => story.scenes.some((x) => x.id === t)))];
  };
  // Nivel de cada escena según su distancia desde el inicio.
  const level = new Map<string, number>([[story.scenes[0].id, 0]]);
  const queue = [story.scenes[0].id];
  while (queue.length) {
    const id = queue.shift()!;
    for (const t of targets(id)) if (!level.has(t)) { level.set(t, level.get(id)! + 1); queue.push(t); }
  }
  const loose = Math.max(...level.values()) + 1;
  const rows: string[][] = [];
  for (const s of story.scenes) (rows[level.get(s.id) ?? loose] ??= []).push(s.id);
  const pos = new Map<string, [number, number]>();
  rows.forEach((row, y) => row.forEach((id, x) => pos.set(id, [x * (W + GX) + 10, y * (H + GY) + 10])));
  const width = Math.max(...rows.map((r) => r.length)) * (W + GX);
  const height = rows.length * (H + GY);

  return (
    <section className="panel map">
      <p className="muted">Pulsa una escena para editarla. Las de borde discontinuo no se pueden alcanzar desde el inicio.</p>
      <div>
        <svg width={width} height={height}>
          <defs><marker id="flecha" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L10 5L0 10Z" /></marker></defs>
          {story.scenes.flatMap((s) => targets(s.id).map((t) => {
            const [ax, ay] = pos.get(s.id)!, [bx, by] = pos.get(t)!;
            const down = by > ay;
            const d = down
              ? `M${ax + W / 2} ${ay + H} C${ax + W / 2} ${ay + H + 30} ${bx + W / 2} ${by - 30} ${bx + W / 2} ${by}`
              : `M${ax + W} ${ay + H / 2} C${ax + W + 50} ${ay} ${bx + W + 50} ${by + H} ${bx + W} ${by + H / 2}`;
            return <path key={s.id + t} d={d} fill="none" stroke="currentColor" strokeWidth="2" markerEnd="url(#flecha)" />;
          }))}
          {story.scenes.map((s) => {
            const [x, y] = pos.get(s.id)!;
            return (
              <g key={s.id} className="node" role="button" tabIndex={0} onClick={() => onOpen(s.id)} onKeyDown={(e) => e.key === "Enter" && onOpen(s.id)}>
                <rect x={x} y={y} width={W} height={H} strokeDasharray={level.has(s.id) ? undefined : "6 4"} fill={s.id === story.scenes[0].id ? "#ffd60a" : "#fff"} />
                <text x={x + W / 2} y={y + H / 2 + 5} textAnchor="middle">{s.title.slice(0, 20)}</text>
              </g>
            );
          })}
        </svg>
      </div>
    </section>
  );
}
