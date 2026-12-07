export const IMAGE_MODEL = "gemini-3.1-flash-lite-image";

export async function generateImage(prompt: string, key: string, model: string, reference?: string): Promise<string> {
  const parts: unknown[] = [{ text: prompt }];
  const match = reference?.match(/^data:([^;]+);base64,(.+)$/);
  if (match) parts.push({ inlineData: { mimeType: match[1], data: match[2] } });

  const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-goog-api-key": key },
    body: JSON.stringify({ contents: [{ role: "user", parts }], generationConfig: { responseModalities: ["TEXT", "IMAGE"] } }),
  }).catch(() => { throw new Error("No hay conexión con Gemini."); });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(res.status === 429
    ? "Sin cupo para imágenes. La generación de imágenes requiere facturación activada en tu clave."
    : `Error ${res.status}: ${data?.error?.message ?? "revisa la clave y el modelo"}`);
  const found = data.candidates?.[0]?.content?.parts?.find((p: { inlineData?: unknown }) => p.inlineData)?.inlineData;
  if (!found) throw new Error("No se generó ninguna imagen, quizá por los filtros. Cambia la descripción.");
  return `data:${found.mimeType};base64,${found.data}`;
}
