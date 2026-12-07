import type { Story } from "./types";

// Crea un HTML autónomo con la historia dentro. Solo funciona desde la versión de un archivo.
export function exportGame(story: Story): boolean {
  const app = document.getElementById("app")?.textContent;
  const css = document.getElementById("css")?.textContent;
  if (!app || !css) return false;
  const data = JSON.stringify({ ...story, aiContext: undefined }).replace(/</g, "\\u003c");
  const title = story.title.replace(/[<>&]/g, "");
  const end = "</" + "script>";
  const html = `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Bangers&family=Comic+Neue:wght@400;700&display=swap"><style id="css">${css}</style></head><body><div id="r"></div><script>window.__STORY__=${data}${end}<script id="app">${app}${end}</body></html>`;
  download(`${title || "novela"}.html`, html, "text/html");
  return true;
}

export function download(name: string, content: string, type: string) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name.replace(/[^\p{L}\p{N} ._-]/gu, "");
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
