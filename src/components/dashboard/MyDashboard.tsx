import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ArrowRight, Check } from "lucide-react";
import { useTimer } from "../../contexts/TimerContext";
import { PROFILES } from "../../lib/profiles";
import { api } from "../../services/api";
import type { Profile, State } from "../../types";
import { fmtHours, pct } from "../../utils/format";
import { topPriorities } from "../../utils/priorityCalculator";
import { editalProgress, pendingReviews, sessionsOf, weekMinutes } from "../../utils/stats";
import { DpdfPlanSummary } from "./DpdfPlan";
import { ExamCountdownPill } from "./ExamCountdownModal";
import { SURFACE, ThinBar } from "./shared";

export function MyDashboard({
  state,
  profile,
  onStartStudy,
  onOpenPlan,
}: {
  state: State;
  profile: Profile;
  onStartStudy: () => void;
  onOpenPlan?: () => void;
}) {
  const queryClient = useQueryClient();
  const meta = PROFILES[profile];
  const mine = sessionsOf(state, profile);
  const weekMin = weekMinutes(state, profile);
  const totalQuestions = mine.reduce((a, s) => a + s.questions, 0);
  const totalCorrect = mine.reduce((a, s) => a + s.correct, 0);
  const accuracy = pct(totalCorrect, totalQuestions);
  const edital = editalProgress(state, profile);
  const reviews = pendingReviews(state, profile);
  const priorities = topPriorities(state, profile, 3);
  const hasWeightedSubject = state.subjects.some((s) => s.profile === profile && s.weight >= 2);
  const timer = useTimer();

  const markReview = useMutation({
    mutationFn: (args: { topicId: string; field: "rev24" | "rev7" | "rev30" }) =>
      api.toggleTopic({ topicId: args.topicId, field: args.field, value: true }),
    onSettled: () => queryClient.invalidateQueries({ queryKey: ["state"] }),
  });

  const numbers = [
    {
      label: "Horas na Semana",
      value: fmtHours(weekMin),
      hint: "desde segunda-feira",
    },
    {
      label: "Taxa de Acerto",
      value: totalQuestions > 0 ? `${accuracy}%` : "—",
      hint:
        totalQuestions > 0
          ? `${totalCorrect.toLocaleString("pt-BR")} de ${totalQuestions.toLocaleString("pt-BR")} questões`
          : "nenhuma questão ainda",
    },
  ];

  return (
    <div className="space-y-8 md:space-y-10">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-2xl font-semibold tracking-tight text-[#FAFAFA]">Meu Painel</h1>
          <p className="mt-1 text-sm text-[#71717A]">
            {meta.name} · {new Date().toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long" })}
          </p>
        </div>
        <ExamCountdownPill state={state} profile={profile} />
      </header>

      <section aria-label="Meus números" className="grid grid-cols-1 gap-4 md:grid-cols-3">
        {numbers.map((n) => (
          <div key={n.label} className={`${SURFACE} p-6`}>
            <p className="text-sm text-[#71717A]">{n.label}</p>
            <p className="mt-3 text-5xl font-semibold tabular-nums tracking-tight text-[#FAFAFA]">{n.value}</p>
            <p className="mt-2 text-sm tabular-nums text-[#71717A]">{n.hint}</p>
          </div>
        ))}
        <div className={`${SURFACE} p-6`}>
          <p className="text-sm text-[#71717A]">Edital Concluído</p>
          <p className="mt-3 text-5xl font-semibold tabular-nums tracking-tight text-[#FAFAFA]">{edital}%</p>
          <div className="mt-4">
            <ThinBar value={edital} color={meta.color} label={`Edital concluído: ${edital}%`} />
          </div>
        </div>
      </section>

      {profile === "nathaly" && onOpenPlan && (
        <DpdfPlanSummary state={state} onOpenPlan={onOpenPlan} />
      )}

      <section aria-label="Prioridades de hoje" className={`${SURFACE} p-6`}>
        <h2 className="text-base font-semibold text-[#FAFAFA]">Prioridades de Hoje</h2>
        <p className="mt-1 text-sm text-[#71717A]">O que estudar hoje, pelo peso da disciplina, seu acerto e revisões vencidas.</p>
        {priorities.length === 0 ? (
          <p className="mt-4 text-sm text-[#71717A]">
            {state.topics.some((t) => t.profile === profile)
              ? "Nenhum tópico pendente. Edital em dia por aqui."
              : "Adicione matérias e tópicos no Meu Edital para ver suas prioridades aqui."}
          </p>
        ) : (
          <ol className="mt-2 divide-y divide-white/[0.06]">
            {priorities.map((p, i) => {
              const focusing = timer.running && timer.topicId === p.topic.id;
              return (
                <li key={p.topic.id} className="flex flex-wrap items-center gap-3.5 py-4 md:flex-nowrap">
                  <span
                    aria-hidden
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border text-sm font-semibold tabular-nums"
                    style={{ borderColor: meta.color, color: meta.accent }}
                  >
                    {i + 1}
                  </span>
                  <div className="min-w-0 flex-1 max-md:basis-[calc(100%-2.875rem)]">
                    <p className="text-sm font-medium leading-snug text-[#FAFAFA]">{p.topic.name}</p>
                    <p className="mt-0.5 text-xs tabular-nums text-[#71717A]">
                      {p.subject.name} · {p.reason}
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={focusing}
                    aria-label={
                      focusing
                        ? `Já focando em ${p.topic.name}`
                        : `Focar agora em ${p.topic.name}, de ${p.subject.name}`
                    }
                    onClick={() =>
                      timer.startFocus({
                        subjectId: p.subject.id,
                        topicId: p.topic.id,
                        category: p.category,
                      })
                    }
                    className="ml-11 flex min-h-9 shrink-0 items-center gap-1 rounded-full px-3.5 py-2 text-xs font-semibold text-white transition hover:brightness-110 disabled:cursor-default disabled:opacity-70 md:ml-0"
                    style={{ background: meta.color }}
                  >
                    {focusing ? "Focando…" : "Focar Agora"}
                    {!focusing && <ArrowRight size={14} aria-hidden />}
                  </button>
                </li>
              );
            })}
          </ol>
        )}
        {priorities.length > 0 && !hasWeightedSubject && (
          <p className="mt-3 text-xs text-[#71717A]">
            Dica: defina Peso 2 ou Peso 3 nas disciplinas que mais caem na prova, no Meu Edital, para afinar esta lista.
          </p>
        )}
      </section>

      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-2">
        <section aria-label="Revisões de hoje" className={`${SURFACE} p-6`}>
          <h2 className="text-base font-semibold text-[#FAFAFA]">
            Revisões de Hoje
            {reviews.length > 0 && (
              <span className="ml-2 text-sm font-medium tabular-nums" style={{ color: meta.accent }}>
                {reviews.length}
              </span>
            )}
          </h2>
          {reviews.length === 0 ? (
            <p className="mt-4 text-sm text-[#71717A]">Nada para revisar hoje.</p>
          ) : (
            <ul className="mt-2 divide-y divide-white/[0.06]">
              {reviews.slice(0, 8).map((r) => (
                <li key={`${r.topic.id}-${r.stage}`} className="flex items-center gap-3 py-3.5">
                  <button
                    type="button"
                    aria-label={`Marcar ${r.label} de ${r.topic.name} como feita`}
                    disabled={markReview.isPending}
                    onClick={() => markReview.mutate({ topicId: r.topic.id, field: r.stage })}
                    className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-white/15 text-[#71717A] transition hover:text-white disabled:opacity-50"
                    onMouseEnter={(e) => (e.currentTarget.style.borderColor = meta.color)}
                    onMouseLeave={(e) => (e.currentTarget.style.borderColor = "")}
                  >
                    <Check size={14} />
                  </button>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-[#FAFAFA]">{r.topic.name}</p>
                    <p className="text-xs tabular-nums text-[#71717A]">
                      {r.subjectName} · {r.label}
                      {r.overdueDays > 0 ? ` · atrasada há ${r.overdueDays}d` : ""}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          )}
          {markReview.isError && (
            <p role="alert" className="mt-3 text-sm text-red-400">
              Não consegui marcar a revisão. Tente de novo.
            </p>
          )}
        </section>

        <section aria-label="Estudar agora" className={`${SURFACE} p-6`}>
          <h2 className="text-base font-semibold text-[#FAFAFA]">Estudar agora</h2>
          <p className="mt-2 text-sm text-[#71717A]">Cronômetro, pomodoro ou registro manual.</p>
          <button
            type="button"
            onClick={onStartStudy}
            className="mt-6 flex w-full items-center justify-center gap-2 rounded-xl px-5 py-3.5 text-sm font-semibold text-white transition hover:brightness-110"
            style={{ background: meta.color }}
          >
            Iniciar Sessão de Estudo
            <ArrowRight size={16} aria-hidden />
          </button>
        </section>
      </div>
    </div>
  );
}

/* ----------------------------------- Nós Duas ----------------------------------- */

