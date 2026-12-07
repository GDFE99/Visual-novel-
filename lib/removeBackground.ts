// Quita un fondo liso: borra desde los bordes los píxeles parecidos al color del borde.
// El mismo color dentro del personaje (ojos, ropa) se conserva si el contorno lo separa.
// Devuelve null si no hay nada que quitar. Con force = false solo actúa si el borde es uniforme.
export async function removeBackground(src: string, force = false): Promise<string | null> {
  const img = new Image();
  img.src = src;
  await img.decode();
  const w = img.naturalWidth, h = img.naturalHeight;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d")!;
  ctx.drawImage(img, 0, 0);
  const data = ctx.getImageData(0, 0, w, h);
  const px = data.data;

  const border: number[] = [];
  for (let x = 0; x < w; x++) border.push(x, (h - 1) * w + x);
  for (let y = 1; y < h - 1; y++) border.push(y * w, y * w + w - 1);

  const opaque = border.filter((i) => px[i * 4 + 3] > 250);
  if (!force && opaque.length < border.length * 0.8) return null; // ya es transparente
  if (!opaque.length) return null;

  const median = (c: number) => opaque.map((i) => px[i * 4 + c]).sort((a, b) => a - b)[opaque.length >> 1];
  const bg = [median(0), median(1), median(2)];
  const limit = force ? 70 : 40;
  const similar = (i: number) =>
    px[i * 4 + 3] > 0 && Math.hypot(px[i * 4] - bg[0], px[i * 4 + 1] - bg[1], px[i * 4 + 2] - bg[2]) <= limit;

  if (!force && opaque.filter(similar).length < opaque.length * 0.6) return null; // fondo complejo

  const seen = new Uint8Array(w * h);
  const stack: number[] = [];
  const visit = (i: number) => {
    if (!seen[i] && similar(i)) { seen[i] = 1; stack.push(i); }
  };
  border.forEach(visit);
  let removed = 0;
  while (stack.length) {
    const i = stack.pop()!;
    px[i * 4 + 3] = 0;
    removed++;
    const x = i % w;
    if (x > 0) visit(i - 1);
    if (x < w - 1) visit(i + 1);
    if (i >= w) visit(i - w);
    if (i < w * (h - 1)) visit(i + w);
  }
  if (!removed) return null;
  ctx.putImageData(data, 0, 0);
  return canvas.toDataURL("image/png");
}

// Recorta los márgenes transparentes para que el personaje se encuadre bien.
export async function trimTransparent(src: string): Promise<string> {
  const img = new Image();
  img.src = src;
  await img.decode();
  const w = img.naturalWidth, h = img.naturalHeight;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d")!;
  ctx.drawImage(img, 0, 0);
  const px = ctx.getImageData(0, 0, w, h).data;
  let left = w, top = h, right = -1, bottom = -1;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++)
      if (px[(y * w + x) * 4 + 3] > 16) {
        if (x < left) left = x;
        if (x > right) right = x;
        if (y < top) top = y;
        if (y > bottom) bottom = y;
      }
  if (right < 0 || (left === 0 && top === 0 && right === w - 1 && bottom === h - 1)) return src;
  const out = document.createElement("canvas");
  out.width = right - left + 1;
  out.height = bottom - top + 1;
  out.getContext("2d")!.drawImage(canvas, left, top, out.width, out.height, 0, 0, out.width, out.height);
  return out.toDataURL("image/png");
}
