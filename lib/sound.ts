export const SOUNDS = ["puerta", "campana", "golpe", "latido"] as const;
export const MOODS = ["calma", "tensión", "romance", "alegría", "tristeza"] as const;

let ctx: AudioContext | undefined;

// Efectos sintetizados: no necesitan archivos.
export function playSound(name?: string) {
  if (!name || !(SOUNDS as readonly string[]).includes(name)) return;
  try {
    ctx ??= new AudioContext();
    const a = ctx;
    void a.resume();
    const tone = (freq: number, at: number, length: number, volume: number, type: OscillatorType = "sine") => {
      const o = a.createOscillator(), g = a.createGain(), t = a.currentTime + at;
      o.type = type;
      o.frequency.value = freq;
      g.gain.setValueAtTime(volume, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + length);
      o.connect(g).connect(a.destination);
      o.start(t);
      o.stop(t + length);
    };
    if (name === "campana") { tone(880, 0, 1.4, 0.2); tone(1320, 0, 1, 0.1); }
    if (name === "golpe") tone(70, 0, 0.35, 0.5, "square");
    if (name === "latido") for (const at of [0, 0.22, 0.9, 1.12]) tone(55, at, 0.18, 0.6);
    if (name === "puerta") { tone(130, 0, 0.12, 0.3, "triangle"); tone(90, 0.14, 0.25, 0.4, "triangle"); }
  } catch { /* sin audio */ }
}

export function speak(text: string, pitch = 1) {
  if (typeof speechSynthesis === "undefined") return;
  speechSynthesis.cancel();
  if (!text) return;
  const u = new SpeechSynthesisUtterance(text);
  u.lang = "es-ES";
  u.pitch = pitch;
  speechSynthesis.speak(u);
}
