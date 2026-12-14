import type { PendingReview, Profile, State, SubjectWeight, TopicPriority } from "../types";
import { pct } from "./format";
import { pendingReviews } from "./stats";

/* ---------------- Filtro inteligente de prioridade (Peso × Acerto) ---------------- */


const REVIEW_STAGE_SHORT: Record<PendingReview["stage"], string> = {
  rev24: "24h",
  rev7: "7d",
  rev30: "30d",
};

/**
 * Score de prioridade de cada tópico do perfil, do mais urgente ao menos:
 * 1) revisão vencida (ou para hoje) manda em tudo;
 * 2) depois cruza o Peso da disciplina com a taxa de acerto — Peso 2/3 com
 *    acerto abaixo de 70%, ou ainda sem questões e sem teoria, fica no topo.
 * Tópicos totalmente concluídos (revisão de 30d feita) ficam de fora.
 */
export function topicPriorities(state: State, profile: Profile): TopicPriority[] {
  const subjectsById = new Map(state.subjects.filter((s) => s.profile === profile).map((s) => [s.id, s]));
  const reviewByTopic = new Map(pendingReviews(state, profile).map((r) => [r.topic.id, r]));
  const out: TopicPriority[] = [];

  for (const topic of state.topics) {
    if (topic.profile !== profile || topic.rev30) continue;
    const subject = subjectsById.get(topic.subjectId);
    if (!subject) continue;
    const weight: SubjectWeight = subject.weight === 2 || subject.weight === 3 ? subject.weight : 1;
    const accuracy = topic.questionsDone > 0 ? pct(topic.questionsCorrect, topic.questionsDone) : null;
    const review = reviewByTopic.get(topic.id) ?? null;

    const weakByAccuracy = accuracy !== null && accuracy < 70;
    const untouched = topic.questionsDone === 0 && !topic.theory;
    const critical = review !== null || (weight >= 2 && (weakByAccuracy || untouched));

    let weakness: number;
    if (accuracy !== null && accuracy < 70) weakness = 45 + (70 - accuracy);
    else if (untouched) weakness = 55;
    else if (topic.questionsDone === 0) weakness = 40; // teoria feita, sem questões ainda
    else weakness = Math.max(5, 30 - ((accuracy ?? 70) - 70)); // acerto saudável: urgência baixa

    const weightFactor = weight === 3 ? 1.8 : weight === 2 ? 1.35 : 1;
    let score = weakness * weightFactor + (weight - 1) * 5;
    if (review) {
      // Revisão vencida/para hoje: prioridade máxima, desempatada por atraso e peso.
      score = 1000 + Math.min(review.overdueDays, 60) * 2 + weight * 10 + (accuracy !== null ? (100 - accuracy) / 10 : 5);
    }

    let tag: string | null = null;
    let reason: string;
    let category: string;
    if (review) {
      const stage = REVIEW_STAGE_SHORT[review.stage];
      const overdue = review.overdueDays > 0;
      tag = overdue ? "Revisão Vencida" : "Revisão hoje";
      reason = overdue ? `Revisão de ${stage} vencida` : `Revisão de ${stage} para hoje`;
      category = "Revisão";
    } else if (accuracy !== null) {
      tag = critical ? `Prioridade Alta • ${accuracy}% acerto` : null;
      reason = `Peso ${weight} • ${accuracy}% de acerto`;
      category = accuracy < 70 ? "Questões" : topic.theory ? "Questões" : "Teoria/PDF";
    } else if (!topic.theory) {
      tag = critical ? "Prioridade Alta • teoria pendente" : null;
      reason = `Peso ${weight} • teoria pendente`;
      category = "Teoria/PDF";
    } else {
      tag = critical ? "Prioridade Alta • sem questões" : null;
      reason = `Peso ${weight} • sem questões ainda`;
      category = "Questões";
    }

    out.push({ topic, subject, weight, score, critical, tag, reason, accuracy, review, category });
  }

  return out.sort(
    (a, b) =>
      b.score - a.score ||
      b.weight - a.weight ||
      (a.accuracy ?? -1) - (b.accuracy ?? -1) ||
      a.topic.sort - b.topic.sort,
  );
}

/** Os tópicos mais críticos do perfil ("O que estudar hoje?"). */
export function topPriorities(state: State, profile: Profile, limit = 3): TopicPriority[] {
  return topicPriorities(state, profile).slice(0, limit);
}

