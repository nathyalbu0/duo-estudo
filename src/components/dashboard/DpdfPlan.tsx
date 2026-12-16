import { useState } from "react";
import { ArrowRight, Check, ExternalLink } from "lucide-react";
import { PROFILES } from "../../lib/profiles";
import type { State } from "../../types";
import {
  BASE_COMMON_SUBJECTS,
  DPDF_EXAM,
  DPDF_MILESTONES,
  DPDF_PHASES,
  DPDF_SUBJECTS,
  DPDF_WEEK,
  EXAM_TARGETS,
  SUBJECT_CONTESTS,
  currentDpdfPhase,
  type ContestId,
} from "../../utils/dpdfPlan";
import { countdownLabel, daysUntilExam, fmtHours } from "../../utils/format";
import { weekMinutes } from "../../utils/stats";
import { SURFACE, ThinBar } from "./shared";

/**
 * Plano da Nathaly em trilha dupla: DPDF (foco até 21/02/2027), CONFEF
 * Assistente Administrativo (07/03/2027) e TJDFT no radar de 2027, com
 * base comum, fases, rodízio semanal, distribuição das questões da DPDF
 * (com o progresso real do edital dela) e marcos. Só aparece no perfil dela.
 */

function ContestTags({ contests }: { contests: ContestId[] }) {
  return (
    <span className="inline-flex flex-wrap gap-1">
      {contests.map((contest) => (
        <span
          key={contest}
          className="rounded-full border border-white/[0.08] bg-white/[0.03] px-1.5 py-0.5 text-[10px] font-semibold tracking-wide text-[#A1A1AA]"
        >
          {contest}
        </span>
      ))}
    </span>
  );
}

/** Como usar a conta do Gran Cursos em cada matéria do plano. */
function granHint(subjectName: string): string {
  const specific = DPDF_SUBJECTS.find((s) => s.name === subjectName);
  if (specific?.block === "Específicos") {
    return "Gran: aula e questões da disciplina no curso pós-edital DPDF — Desenvolvimento de Sistemas.";
  }
  if (specific?.block === "Básicos") {
    return "Gran: aula e questões da disciplina nos básicos do curso pós-edital DPDF.";
  }
  return "Gran: questões da disciplina na base comum (CONFEF/TJDFT), filtrando pela banca da prova da vez.";
}

const MILESTONES_KEY = "duo-dpdf-milestones-v1";

function readCheckedMilestones(): Record<string, boolean> {
  try {
    const raw = window.localStorage.getItem(MILESTONES_KEY);
    return raw ? (JSON.parse(raw) as Record<string, boolean>) : {};
  } catch {
    return {};
  }
}

function fmtDate(iso: string): string {
  return new Date(`${iso}T12:00:00`).toLocaleDateString("pt-BR", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function nextMilestone() {
  const today = new Date();
  const todayKey = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
  return DPDF_MILESTONES.find((m) => m.date >= todayKey) ?? null;
}

/** Card-resumo do plano no Meu Painel da Nathaly. */
export function DpdfPlanSummary({
  state,
  onOpenPlan,
}: {
  state: State;
  onOpenPlan: () => void;
}) {
  const meta = PROFILES.nathaly;
  const days = daysUntilExam(DPDF_EXAM.examDate);
  const phase = currentDpdfPhase();
  const weekMin = weekMinutes(state, "nathaly");
  const weekPct = Math.min(100, Math.round((weekMin / (DPDF_EXAM.weeklyHoursGoal * 60)) * 100));
  const milestone = nextMilestone();

  const confefDays = daysUntilExam("2027-03-07");
  return (
    <section aria-label="Meu plano de concursos" className={`${SURFACE} p-6`}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-base font-semibold text-[#FAFAFA]">Meu Plano</h2>
          <p className="mt-1 text-sm leading-relaxed text-[#71717A]">
            DPDF em {fmtDate(DPDF_EXAM.examDate)}
            {days !== null && days >= 0 ? (
              <>
                {" ("}
                <strong className="font-semibold tabular-nums" style={{ color: meta.accent }}>
                  {countdownLabel(days).toLowerCase()}
                </strong>
                {")"}
              </>
            ) : null}
            {" · "}CONFEF Assistente em 07 de mar. de 2027
            {confefDays !== null && confefDays >= 0 ? ` (${countdownLabel(confefDays).toLowerCase()})` : ""}
            {" · "}TJDFT no radar de 2027
          </p>
        </div>
        <button
          type="button"
          onClick={onOpenPlan}
          className="flex min-h-9 shrink-0 items-center gap-1 rounded-full px-3.5 py-2 text-xs font-semibold text-white transition hover:brightness-110"
          style={{ background: meta.color }}
        >
          Ver plano completo
          <ArrowRight size={14} aria-hidden />
        </button>
      </div>

      <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div>
          <p className="text-xs text-[#71717A]">Fase atual</p>
          <p className="mt-1 text-sm font-medium text-[#FAFAFA]">
            {phase ? phase.title : "Reta final concluída"}
          </p>
          <p className="text-xs text-[#71717A]">{phase?.period ?? "Boa prova!"}</p>
        </div>
        <div>
          <p className="text-xs text-[#71717A]">Sua semana</p>
          <p className="mt-1 text-sm font-medium tabular-nums text-[#FAFAFA]">
            {fmtHours(weekMin)} de {DPDF_EXAM.weeklyHoursGoal}h
          </p>
          <div className="mt-2 max-w-40">
            <ThinBar value={weekPct} color={meta.color} label={`Meta semanal do plano: ${weekPct}%`} />
          </div>
        </div>
        <div>
          <p className="text-xs text-[#71717A]">Próximo marco</p>
          <p className="mt-1 text-sm font-medium text-[#FAFAFA]">
            {milestone ? milestone.label : "Prova realizada"}
          </p>
          {milestone && (
            <p className="text-xs tabular-nums text-[#71717A]">
              {milestone.dateLabel ?? fmtDate(milestone.date)}
            </p>
          )}
        </div>
      </div>
    </section>
  );
}

export function DpdfPlanView({
  state,
  onOpenEdital,
  onOpenGran,
}: {
  state: State;
  onOpenEdital: () => void;
  onOpenGran: () => void;
}) {
  const meta = PROFILES.nathaly;
  const phase = currentDpdfPhase();
  const weekMin = weekMinutes(state, "nathaly");
  const [checked, setChecked] = useState<Record<string, boolean>>(readCheckedMilestones);

  const toggleMilestone = (id: string) => {
    setChecked((prev) => {
      const next = { ...prev, [id]: !prev[id] };
      try {
        window.localStorage.setItem(MILESTONES_KEY, JSON.stringify(next));
      } catch {
        // sem localStorage neste aparelho: o marco fica só nesta sessão
      }
      return next;
    });
  };

  const subjectProgress = (name: string) => {
    const subject = state.subjects.find((s) => s.profile === "nathaly" && s.name === name);
    if (!subject) return null;
    const topics = state.topics.filter((t) => t.subjectId === subject.id);
    if (topics.length === 0) return { done: 0, total: 0, pct: 0 };
    const done = topics.filter((t) => t.theory).length;
    return { done, total: topics.length, pct: Math.round((done / topics.length) * 100) };
  };

  return (
    <div className="space-y-8 md:space-y-10">
      <header>
        <h1 className="text-2xl font-semibold tracking-tight text-[#FAFAFA]">Meu Plano</h1>
        <p className="mt-1 max-w-2xl text-sm leading-relaxed text-[#71717A]">
          Trilha dupla com base comum: foco principal na DPDF até 21 de fevereiro, virada de duas
          semanas para o CONFEF e manutenção para o TJDFT ao longo de 2027. Meta de{" "}
          {DPDF_EXAM.weeklyHoursGoal}h por semana (mínimo viável de {DPDF_EXAM.weeklyHoursMinimum}h
          numa semana corrida de estágio, freelance e faculdade).
        </p>
      </header>

      <section aria-label="Meus três alvos" className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        {EXAM_TARGETS.map((target) => {
          const targetDays = daysUntilExam(target.examDate);
          return (
            <article key={target.id} className={`${SURFACE} flex flex-col p-5`}>
              <div className="flex items-baseline justify-between gap-2">
                <h2 className="text-lg font-semibold tracking-tight text-[#FAFAFA]">{target.name}</h2>
                {target.examDate ? (
                  <span
                    className="shrink-0 text-xs font-semibold tabular-nums"
                    style={{ color: meta.accent }}
                  >
                    {targetDays !== null && targetDays >= 0
                      ? countdownLabel(targetDays)
                      : fmtDate(target.examDate)}
                  </span>
                ) : (
                  <span className="shrink-0 text-xs font-semibold text-[#A1A1AA]">previsto 2027</span>
                )}
              </div>
              <p className="mt-1 text-sm font-medium leading-snug text-[#FAFAFA]">{target.role}</p>
              <p className="mt-1 text-xs text-[#71717A]">
                {target.status} · banca {target.board}
              </p>
              <dl className="mt-4 space-y-1.5 text-xs leading-relaxed text-[#71717A]">
                {target.examDate && (
                  <div className="flex gap-2">
                    <dt className="shrink-0 font-medium text-[#A1A1AA]">Prova</dt>
                    <dd className="tabular-nums">{fmtDate(target.examDate)}</dd>
                  </div>
                )}
                {target.registrationDeadline && (
                  <div className="flex gap-2">
                    <dt className="shrink-0 font-medium text-[#A1A1AA]">Inscrições até</dt>
                    <dd className="tabular-nums">{fmtDate(target.registrationDeadline)}</dd>
                  </div>
                )}
                <div className="flex gap-2">
                  <dt className="shrink-0 font-medium text-[#A1A1AA]">Salário</dt>
                  <dd>{target.salary}</dd>
                </div>
              </dl>
              <p className="mt-3 text-xs leading-relaxed text-[#71717A]">{target.detail}</p>
              {target.warning && (
                <p className="mt-3 rounded-xl border border-amber-400/25 bg-amber-400/[0.08] px-3 py-2.5 text-xs leading-relaxed text-amber-100">
                  {target.warning}
                </p>
              )}
            </article>
          );
        })}
      </section>

      <section aria-label="Base comum da trilha dupla" className={`${SURFACE} p-6`}>
        <h2 className="text-base font-semibold text-[#FAFAFA]">Base comum</h2>
        <p className="mt-1 max-w-2xl text-sm leading-relaxed text-[#71717A]">
          O mesmo estudo servindo a mais de um concurso: Português, Raciocínio Lógico, Informática
          e Direito Administrativo/Constitucional entram no rodízio em doses pequenas desde já,
          com Peso 1 no edital até a prova da DPDF — presença garantida sem roubar a prioridade
          dos específicos de TI.
        </p>
        <ul className="mt-2 divide-y divide-white/[0.06]">
          {[
            ...BASE_COMMON_SUBJECTS.map((s) => ({
              name: s.name,
              contests: s.contests,
              note: s.note,
            })),
            {
              name: "Língua Portuguesa",
              contests: SUBJECT_CONTESTS["Língua Portuguesa"] ?? ["DPDF"],
              note: "Básicos dos três concursos e a discursiva de todos eles.",
            },
            {
              name: "Noções de Informática",
              contests: SUBJECT_CONTESTS["Noções de Informática"] ?? ["DPDF"],
              note: "Básicos da DPDF e do CONFEF Assistente, e base do TJDFT.",
            },
            {
              name: "Direito Administrativo",
              contests: SUBJECT_CONTESTS["Direito Administrativo"] ?? ["CONFEF"],
              note: "Complementares do CONFEF (legislação e ética) e específico do TJDFT.",
            },
          ].map((subject) => {
            const progress = subjectProgress(subject.name);
            return (
              <li key={subject.name} className="flex flex-wrap items-center gap-x-3 gap-y-1.5 py-3">
                <div className="min-w-0 flex-1 basis-56">
                  <p className="text-sm font-medium leading-snug text-[#FAFAFA]">{subject.name}</p>
                  <p className="mt-0.5 text-xs leading-relaxed text-[#71717A]">{subject.note}</p>
                  <p className="mt-0.5 text-xs leading-relaxed text-[#52525B]">{granHint(subject.name)}</p>
                </div>
                <ContestTags contests={subject.contests} />
                <span className="w-16 text-right text-xs tabular-nums text-[#71717A]">
                  {progress ? `${progress.done}/${progress.total} tópicos` : "—"}
                </span>
              </li>
            );
          })}
        </ul>
      </section>

      <section aria-label="Gran Cursos como fonte principal" className={`${SURFACE} p-6`}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 max-w-2xl">
            <h2 className="text-base font-semibold text-[#FAFAFA]">Gran Cursos: sua fonte principal</h2>
            <p className="mt-1 text-sm leading-relaxed text-[#71717A]">
              Aulas e questões vêm da sua conta do Gran: nos específicos e básicos da DPDF, o curso
              pós-edital de Desenvolvimento de Sistemas; na base comum, as questões da disciplina
              filtradas pela banca da prova da vez (Quadrix no CONFEF). Cada matéria do plano abaixo
              indica o uso correspondente.
            </p>
            <p className="mt-2 text-sm leading-relaxed text-[#71717A]">
              <strong className="font-medium text-[#FAFAFA]">Lembrete semanal:</strong> todo sábado,
              depois do bloco de questões, importe o relatório do Gran em{" "}
              <strong className="font-medium text-[#FAFAFA]">Foco &amp; Erros &gt; Gran Cursos</strong>{" "}
              para as questões entrarem no seu histórico e no gráfico da dupla.
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenGran}
            className="flex min-h-9 shrink-0 items-center gap-1 rounded-full px-3.5 py-2 text-xs font-semibold text-white transition hover:brightness-110"
            style={{ background: meta.color }}
          >
            Abrir importação do Gran
            <ArrowRight size={14} aria-hidden />
          </button>
        </div>
      </section>

      <section aria-label="Fases do plano" className={`${SURFACE} p-6`}>
        <h2 className="text-base font-semibold text-[#FAFAFA]">Fases do plano</h2>
        <div className="mt-2 divide-y divide-white/[0.06]">
          {DPDF_PHASES.map((p) => {
            const isCurrent = phase?.id === p.id;
            return (
              <article key={p.id} className="py-5 first:pt-4 last:pb-1">
                <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                  <h3 className="text-sm font-semibold text-[#FAFAFA]">{p.title}</h3>
                  <p className="text-xs tabular-nums text-[#71717A]">{p.period}</p>
                  {isCurrent && (
                    <span
                      className="rounded-full px-2 py-0.5 text-[11px] font-semibold text-white"
                      style={{ background: meta.color }}
                    >
                      Você está aqui
                    </span>
                  )}
                </div>
                <p className="mt-1.5 text-sm text-[#A1A1AA]">{p.goal}</p>
                <ul className="mt-3 space-y-1.5">
                  {p.bullets.map((bullet) => (
                    <li key={bullet} className="flex gap-2 text-sm leading-relaxed text-[#71717A]">
                      <span
                        aria-hidden
                        className="mt-[9px] h-1 w-1 shrink-0 rounded-full"
                        style={{ background: isCurrent ? meta.color : "#3F3F46" }}
                      />
                      {bullet}
                    </li>
                  ))}
                </ul>
              </article>
            );
          })}
        </div>
      </section>

      <section aria-label="Rodízio semanal" className={`${SURFACE} p-6`}>
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-base font-semibold text-[#FAFAFA]">Rodízio da semana</h2>
          <p className="text-xs tabular-nums text-[#71717A]">
            Esta semana: {fmtHours(weekMin)} de {DPDF_EXAM.weeklyHoursGoal}h
          </p>
        </div>
        <p className="mt-1 text-sm text-[#71717A]">
          2h30 nos dias úteis, sábado de simulado/questões e domingo de discursiva e revisão.
        </p>
        <ol className="mt-2 divide-y divide-white/[0.06]">
          {DPDF_WEEK.map((day) => (
            <li key={day.day} className="flex gap-4 py-3.5">
              <div className="w-20 shrink-0">
                <p className="text-sm font-semibold text-[#FAFAFA]">{day.day}</p>
                <p className="text-xs tabular-nums" style={{ color: meta.accent }}>
                  {day.hours}
                </p>
              </div>
              <div className="min-w-0">
                <p className="text-sm font-medium leading-snug text-[#FAFAFA]">{day.focus}</p>
                <p className="mt-0.5 text-xs leading-relaxed text-[#71717A]">{day.detail}</p>
              </div>
            </li>
          ))}
        </ol>
      </section>

      <section aria-label="Questões da DPDF por disciplina" className={`${SURFACE} p-6`}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-[#FAFAFA]">Questões da DPDF por disciplina</h2>
            <p className="mt-1 max-w-xl text-sm text-[#71717A]">
              Distribuição do edital da DPDF, o Peso 1/2/3 de prioridade no seu edital
              verticalizado e as etiquetas de quais concursos cada disciplina também atende. A
              barra mostra os tópicos com teoria concluída.
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenEdital}
            className="flex min-h-9 shrink-0 items-center gap-1 rounded-full border border-white/[0.1] bg-white/[0.03] px-3.5 py-2 text-xs font-semibold text-zinc-200 transition hover:bg-white/[0.06] hover:text-white"
          >
            Abrir Meu Edital
            <ArrowRight size={14} aria-hidden />
          </button>
        </div>

        {(["Específicos", "Básicos"] as const).map((block) => (
          <div key={block} className="mt-6">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-[#71717A]">
              Conhecimentos {block} ·{" "}
              {DPDF_SUBJECTS.filter((s) => s.block === block).reduce((a, s) => a + s.questions, 0)}{" "}
              questões
            </h3>
            <ul className="mt-1 divide-y divide-white/[0.06]">
              {DPDF_SUBJECTS.filter((s) => s.block === block).map((subject) => {
                const progress = subjectProgress(subject.name);
                return (
                  <li key={subject.name} className="py-3">
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
                      <p className="min-w-0 flex-1 basis-56 text-sm font-medium leading-snug text-[#FAFAFA]">
                        {subject.name}{" "}
                        <ContestTags contests={SUBJECT_CONTESTS[subject.name] ?? ["DPDF"]} />
                      </p>
                      <span className="text-xs tabular-nums text-[#71717A]">
                        {subject.questions} {subject.questions === 1 ? "questão" : "questões"}
                      </span>
                      <span
                        className="rounded-full px-2 py-0.5 text-[11px] font-semibold tabular-nums"
                        style={
                          subject.weight === 3
                            ? { background: meta.color, color: "#fff" }
                            : subject.weight === 2
                              ? { background: meta.soft, color: meta.accent }
                              : { background: "rgba(255,255,255,0.05)", color: "#A1A1AA" }
                        }
                      >
                        Peso {subject.weight}
                      </span>
                      <span className="w-16 text-right text-xs tabular-nums text-[#71717A]">
                        {progress ? `${progress.done}/${progress.total} tópicos` : "—"}
                      </span>
                    </div>
                    <p className="mt-1 text-xs leading-relaxed text-[#52525B]">{granHint(subject.name)}</p>
                    <div className="mt-2">
                      <ThinBar
                        value={progress?.pct ?? 0}
                        color={meta.color}
                        label={`Teoria concluída em ${subject.name}: ${progress?.pct ?? 0}%`}
                      />
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}

        <p className="mt-5 text-xs leading-relaxed text-[#71717A]">
          Mínimos da objetiva: 50% da pontuação total, 50% nos básicos, 50% nos específicos e
          nota diferente de zero em Língua Portuguesa. Só tem a discursiva corrigida quem ficar
          entre os 85 mais bem classificados da especialidade.
        </p>
      </section>

      <section aria-label="Marcos do concurso" className={`${SURFACE} p-6`}>
        <h2 className="text-base font-semibold text-[#FAFAFA]">Marcos</h2>
        <ul className="mt-2 divide-y divide-white/[0.06]">
          {DPDF_MILESTONES.map((milestone) => {
            const done = Boolean(checked[milestone.id]);
            return (
              <li key={milestone.id} className="flex items-start gap-3 py-3.5">
                <button
                  type="button"
                  aria-pressed={done}
                  aria-label={`Marcar marco “${milestone.label}” como ${done ? "não feito" : "feito"}`}
                  onClick={() => toggleMilestone(milestone.id)}
                  className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full border transition"
                  style={
                    done
                      ? { background: meta.color, borderColor: meta.color, color: "#fff" }
                      : { borderColor: "rgba(255,255,255,0.15)", color: "#71717A" }
                  }
                >
                  {done && <Check size={14} strokeWidth={3} aria-hidden />}
                </button>
                <div className="min-w-0">
                  <p
                    className={`text-sm font-medium leading-snug ${
                      done ? "text-[#71717A] line-through" : "text-[#FAFAFA]"
                    }`}
                  >
                    {milestone.label}
                    <span className="ml-2 text-xs font-normal tabular-nums text-[#71717A]">
                      {milestone.dateLabel ?? fmtDate(milestone.date)}
                    </span>
                  </p>
                  <p className="mt-0.5 text-xs leading-relaxed text-[#71717A]">{milestone.detail}</p>
                </div>
              </li>
            );
          })}
        </ul>
        <a
          href={DPDF_EXAM.editalUrl}
          target="_blank"
          rel="noreferrer"
          className="mt-4 inline-flex items-center gap-1.5 text-sm font-medium transition hover:text-white"
          style={{ color: meta.accent }}
        >
          Edital oficial consolidado (Instituto Access)
          <ExternalLink size={14} aria-hidden />
        </a>
      </section>
    </div>
  );
}
