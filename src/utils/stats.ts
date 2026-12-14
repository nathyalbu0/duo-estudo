import type { PendingReview, Profile, Session, State } from "../types";
import { dayKey, pct, startOfWeek } from "./format";

/** Estatísticas derivadas do estado: semana, sequência, edital e revisões. */

export function sessionsOf(state: State, profile: Profile): Session[] {
  return state.sessions.filter((s) => s.profile === profile);
}

export function weekMinutes(state: State, profile: Profile): number {
  const start = startOfWeek().getTime();
  return sessionsOf(state, profile)
    .filter((s) => new Date(s.createdAt).getTime() >= start)
    .reduce((acc, s) => acc + s.minutes, 0);
}

export function streakDays(state: State, profile: Profile): number {
  const days = new Set(
    sessionsOf(state, profile)
      .filter((s) => s.minutes > 0 || s.questions > 0)
      .map((s) => dayKey(new Date(s.createdAt))),
  );
  let streak = 0;
  const cursor = new Date();
  if (!days.has(dayKey(cursor))) cursor.setDate(cursor.getDate() - 1);
  while (days.has(dayKey(cursor))) {
    streak += 1;
    cursor.setDate(cursor.getDate() - 1);
  }
  return streak;
}

export function editalProgress(state: State, profile: Profile): number {
  const topics = state.topics.filter((t) => t.profile === profile);
  if (topics.length === 0) return 0;
  const checks = topics.reduce(
    (acc, t) => acc + (t.theory ? 1 : 0) + (t.rev24 ? 1 : 0) + (t.rev7 ? 1 : 0) + (t.rev30 ? 1 : 0),
    0,
  );
  return pct(checks, topics.length * 4);
}


export function pendingReviews(state: State, profile: Profile): PendingReview[] {
  const now = Date.now();
  const out: PendingReview[] = [];
  const subjectName = (id: string) => state.subjects.find((s) => s.id === id)?.name ?? "";
  for (const topic of state.topics.filter((t) => t.profile === profile && t.theory)) {
    const stages: Array<{ stage: PendingReview["stage"]; label: string; days: number; done: boolean }> = [
      { stage: "rev24", label: "Rev. 24h", days: 1, done: topic.rev24 },
      { stage: "rev7", label: "Rev. 7 dias", days: 7, done: topic.rev7 },
      { stage: "rev30", label: "Rev. 30 dias", days: 30, done: topic.rev30 },
    ];
    // syllabus_topics não guarda a data da teoria: quando ela é conhecida
    // (marcada neste aparelho) o vencimento é exato; sem a data, a primeira
    // revisão ainda não feita aparece como pendente para hoje.
    const base = topic.theoryAt ? new Date(topic.theoryAt).getTime() : null;
    for (const s of stages) {
      if (s.done) continue;
      const due = base === null ? now : base + s.days * 24 * 60 * 60 * 1000;
      if (due <= now) {
        out.push({
          topic,
          subjectName: subjectName(topic.subjectId),
          stage: s.stage,
          label: s.label,
          dueAt: new Date(due),
          overdueDays: Math.floor((now - due) / (24 * 60 * 60 * 1000)),
        });
      }
      break; // só a revisão mais antiga pendente de cada tópico
    }
  }
  return out.sort((a, b) => a.dueAt.getTime() - b.dueAt.getTime());
}

/* ---------------- Filtro inteligente de prioridade (Peso × Acerto) ---------------- */
