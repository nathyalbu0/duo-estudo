/** Formatação e datas (pt-BR) usadas em toda a interface. */

/**
 * Dias de calendário até a prova (0 = hoje, negativo = já passou).
 * null quando a data não foi definida ou é inválida.
 */
export function daysUntilExam(examDate: string | null | undefined): number | null {
  if (!examDate) return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(examDate);
  if (!match) return null;
  const target = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  if (Number.isNaN(target.getTime())) return null;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return Math.round((target.getTime() - today.getTime()) / 86_400_000);
}

/** "Faltam 84 dias", "Falta 1 dia", "É hoje!", "Prova foi há 3 dias". */
export function countdownLabel(days: number): string {
  if (days === 0) return "É hoje!";
  if (days === 1) return "Falta 1 dia";
  if (days > 1) return `Faltam ${days} dias`;
  if (days === -1) return "Prova foi ontem";
  return `Prova foi há ${-days} dias`;
}

export const EXAM_BANKS = ["Cebraspe", "FCC", "FGV", "IBFC", "Outra"] as const;

/** Percentual (0–100, uma casa) de uma nota sobre o máximo; null sem máximo válido. */
export function scorePct(score: number | null, max: number | null): number | null {
  if (score === null || max === null || !Number.isFinite(score) || !Number.isFinite(max) || max <= 0) return null;
  return Math.round((score / max) * 1000) / 10;
}

/** Número no padrão pt-BR: 8.5 -> "8,5"; 72 -> "72". */
export function fmtScore(value: number): string {
  return Number.isInteger(value) ? String(value) : value.toFixed(1).replace(".", ",");
}


export function fmtMinutes(min: number): string {
  if (min <= 0) return "0min";
  const h = Math.floor(min / 60);
  const m = Math.round(min % 60);
  if (h === 0) return `${m}min`;
  return m === 0 ? `${h}h` : `${h}h${String(m).padStart(2, "0")}`;
}

export function fmtHours(min: number): string {
  return `${(min / 60).toFixed(1).replace(".", ",")}h`;
}

export function pct(part: number, total: number): number {
  if (total <= 0) return 0;
  return Math.round((part / total) * 100);
}

export function dayKey(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export function startOfWeek(now = new Date()): Date {
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const dow = (d.getDay() + 6) % 7; // segunda = 0
  d.setDate(d.getDate() - dow);
  return d;
}


export function relativeTime(iso: string): string {
  const diffMs = Date.now() - new Date(iso).getTime();
  const minutes = Math.floor(diffMs / 60_000);
  if (minutes < 1) return "agora mesmo";
  if (minutes < 60) return `há ${minutes}min`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `há ${hours}h`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `há ${days}d`;
  return new Date(iso).toLocaleDateString("pt-BR", { day: "2-digit", month: "short" });
}

export function relativeDay(iso: string): string {
  const d = new Date(iso);
  const today = dayKey(new Date());
  const yesterday = dayKey(new Date(Date.now() - 24 * 60 * 60 * 1000));
  const time = d.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
  if (dayKey(d) === today) return `hoje, ${time}`;
  if (dayKey(d) === yesterday) return `ontem, ${time}`;
  return `${d.toLocaleDateString("pt-BR", { day: "2-digit", month: "short" })}, ${time}`;
}

