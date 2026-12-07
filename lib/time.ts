const MINUTES_PER_DAY = 24 * 60;

export function formatWorldTime(totalMinutes: number | null): string {
  if (totalMinutes === null) return "Hora por definir";
  const day = Math.floor(totalMinutes / MINUTES_PER_DAY) + 1;
  const minuteOfDay = totalMinutes % MINUTES_PER_DAY;
  const hour24 = Math.floor(minuteOfDay / 60);
  const hour12 = hour24 % 12 || 12;
  const minutes = String(minuteOfDay % 60).padStart(2, "0");
  return `Día ${day} · ${hour12}:${minutes} ${hour24 < 12 ? "AM" : "PM"}`;
}

export function parseStartTime(value?: string): number | undefined {
  if (!value) return undefined;
  const twelveHour = value.trim().match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i);
  if (twelveHour) {
    const hour = Number(twelveHour[1]);
    const minute = Number(twelveHour[2]);
    if (hour < 1 || hour > 12 || minute > 59) return undefined;
    const normalizedHour = hour % 12 + (twelveHour[3].toUpperCase() === "PM" ? 12 : 0);
    return normalizedHour * 60 + minute;
  }

  const twentyFourHour = value.trim().match(/^(\d{1,2}):(\d{2})$/);
  if (!twentyFourHour) return undefined;
  const hour = Number(twentyFourHour[1]);
  const minute = Number(twentyFourHour[2]);
  if (hour > 23 || minute > 59) return undefined;
  return hour * 60 + minute;
}
