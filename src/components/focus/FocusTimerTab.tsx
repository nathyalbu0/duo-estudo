import { Check, Coffee, Pause, Play, RotateCcw, Save } from "lucide-react";
import {
  BREAK_SECONDS,
  FOCUS_SECONDS,
  fmtClock,
  useTimer,
  type TimerMode,
} from "../../contexts/TimerContext";
import { CATEGORIES, PROFILES } from "../../lib/profiles";
import { dayKey, fmtMinutes } from "../../utils/format";
import { weekMinutes } from "../../utils/stats";
import { type Profile, type State } from "../../types";
import { AmbientSoundControl } from "./AmbientSoundControl";

const MODES: Array<{ id: TimerMode; label: string }> = [
  { id: "livre", label: "Livre (Cronômetro)" },
  { id: "pomodoro", label: "Pomodoro (50/10)" },
  { id: "manual", label: "Registro Manual" },
];

/**
 * Tela do cronômetro. Todo o estado (tempo, modo, disciplina, tópico...)
 * vive no TimerProvider global: sair desta aba não pausa nem zera nada, e o
 * widget flutuante acompanha a sessão nas outras telas.
 */
export function FocusTimerTab({ state, profile }: { state: State; profile: Profile }) {
  const meta = PROFILES[profile];
  const timer = useTimer();
  const {
    mode,
    switchMode,
    topicId,
    category,
    running,
    focusSeconds,
    phase,
    phaseSeconds,
    cycles,
    manualHours,
    manualMins,
    questions,
    correct,
    notes,
    markTheory,
    notice,
    subjects,
    topics,
    subject,
    topic,
    minutesValue,
    manualMinutes,
  } = timer;
  const activeSubjectId = subject?.id ?? null;

  const todayMinutes = state.sessions
    .filter((s) => s.profile === profile && dayKey(new Date(s.createdAt)) === dayKey(new Date()))
    .reduce((acc, s) => acc + s.minutes, 0);

  const isBreak = mode === "pomodoro" && phase === "pausa";
  const displaySeconds = timer.displaySeconds;
  const ringProgress =
    mode === "livre"
      ? (focusSeconds % FOCUS_SECONDS) / FOCUS_SECONDS
      : phaseSeconds / (phase === "foco" ? FOCUS_SECONDS : BREAK_SECONDS);
  const R = 118;
  const circumference = 2 * Math.PI * R;
  const ringColor = isBreak ? "#F59E0B" : meta.color;

  const theoryToggleDisabled = !topic || topic.theory;

  return (
    <div className="mx-auto max-w-2xl">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <p className="text-xs font-medium tabular-nums text-[var(--dim)]">
          Hoje <strong className="text-white">{fmtMinutes(todayMinutes)}</strong> · Semana{" "}
          <strong className="text-white">{fmtMinutes(weekMinutes(state, profile))}</strong>
        </p>
      </div>

      <section className="relative mt-5 overflow-hidden rounded-3xl border border-white/[0.06] bg-[#111114]">

        <div className="relative px-4 pb-6 pt-5 md:px-8">
          {/* Modos em pílulas */}
          <div
            className="mx-auto flex w-fit max-w-full flex-wrap justify-center gap-1 rounded-3xl border border-white/[0.06] bg-black/30 p-1 sm:rounded-full"
            role="group"
            aria-label="Modo de registro da sessão"
          >
            {MODES.map((m) => {
              const active = mode === m.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => switchMode(m.id)}
                  className="min-h-9 rounded-full px-3 py-1.5 text-[13px] font-semibold transition-all duration-300 hover:text-white md:px-4 md:text-sm"
                  style={
                    active
                      ? {
                          background: meta.color,
                          color: "#fff",
                          
                        }
                      : { color: "var(--dim)" }
                  }
                >
                  {m.label}
                </button>
              );
            })}
          </div>

          {mode === "manual" ? (
            <div className="mx-auto mt-8 max-w-sm text-center">
              <p className="text-xs font-medium uppercase tracking-wider text-[var(--dim)]">
                Quanto tempo você já estudou?
              </p>
              <div className="mt-3 flex items-center justify-center gap-2">
                <label className="block">
                  <span className="sr-only">Horas estudadas</span>
                  <input
                    aria-label="Horas estudadas"
                    type="number"
                    inputMode="numeric"
                    min={0}
                    max={24}
                    placeholder="0"
                    value={manualHours}
                    onChange={(e) => timer.setManualHours(e.target.value)}
                    className="font-display !w-24 !rounded-2xl !bg-black/30 !py-3 text-center !text-4xl font-bold tabular-nums tracking-tight"
                  />
                  <span className="mt-1 block text-xs text-[var(--dim)]">horas</span>
                </label>
                <span aria-hidden className="font-display pb-6 text-4xl font-bold text-[var(--dim)]">
                  :
                </span>
                <label className="block">
                  <span className="sr-only">Minutos estudados</span>
                  <input
                    aria-label="Minutos estudados"
                    type="number"
                    inputMode="numeric"
                    min={0}
                    max={59}
                    placeholder="00"
                    value={manualMins}
                    onChange={(e) => timer.setManualMins(e.target.value)}
                    className="font-display !w-24 !rounded-2xl !bg-black/30 !py-3 text-center !text-4xl font-bold tabular-nums tracking-tight"
                  />
                  <span className="mt-1 block text-xs text-[var(--dim)]">minutos</span>
                </label>
              </div>
              <div className="mt-4 flex flex-wrap justify-center gap-2">
                {[30, 60, 90, 120].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => {
                      timer.setManualHours(String(Math.floor(preset / 60)));
                      timer.setManualMins(String(preset % 60));
                    }}
                    className="rounded-full border border-white/[0.06] bg-white/[0.03] px-3.5 py-1 text-xs font-semibold tabular-nums text-[var(--dim)] transition hover:border-white/[0.18] hover:text-white"
                  >
                    {fmtMinutes(preset)}
                  </button>
                ))}
              </div>
              {manualMinutes > 0 && (
                <p className="mt-3 text-sm font-medium tabular-nums" style={{ color: meta.accent }}>
                  Total: {fmtMinutes(manualMinutes)} líquidos
                </p>
              )}
            </div>
          ) : (
            <>
              {/* Anel circular de progresso + display */}
              <div className="relative mx-auto mt-6 h-56 w-56 min-[400px]:h-64 min-[400px]:w-64 md:h-72 md:w-72">
                <svg viewBox="0 0 260 260" className="h-full w-full -rotate-90" aria-hidden>
                  <defs>
                    <linearGradient id="timer-ring-gradient" x1="0%" y1="0%" x2="100%" y2="100%">
                      <stop offset="0%" stopColor={isBreak ? "#FBBF24" : meta.accent} />
                      <stop offset="100%" stopColor={ringColor} />
                    </linearGradient>
                  </defs>
                  <circle cx="130" cy="130" r={R} fill="none" stroke="rgba(255,255,255,0.06)" strokeWidth="5" />
                  <circle
                    cx="130"
                    cy="130"
                    r={R}
                    fill="none"
                    stroke="url(#timer-ring-gradient)"
                    strokeWidth="5"
                    strokeLinecap="round"
                    strokeDasharray={circumference}
                    strokeDashoffset={circumference * (1 - ringProgress)}
                    style={{
                      transition: "stroke-dashoffset 1s linear",
                    }}
                  />
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center px-6 text-center">
                  <p
                    className="font-display text-5xl font-bold tabular-nums tracking-tight text-white min-[400px]:text-6xl"
                    aria-label={`Tempo ${mode === "pomodoro" ? "restante" : "decorrido"}: ${fmtClock(displaySeconds)}`}
                  >
                    {fmtClock(displaySeconds)}
                  </p>
                  <p className="mt-2 flex items-center gap-1.5 text-xs font-medium tabular-nums text-[var(--dim)]">
                    {isBreak ? (
                      <>
                        <Coffee size={13} className="text-amber-400" /> pausa de 10min — respira
                      </>
                    ) : mode === "pomodoro" ? (
                      `foco · ciclo ${cycles + 1} de 50min`
                    ) : focusSeconds >= FOCUS_SECONDS ? (
                      `bloco de 50min nº ${Math.floor(focusSeconds / FOCUS_SECONDS) + 1}`
                    ) : (
                      "tempo líquido de estudo"
                    )}
                  </p>
                  {focusSeconds > 0 && (
                    <p className="mt-1 text-xs font-semibold tabular-nums" style={{ color: meta.accent }}>
                      {fmtMinutes(Math.floor(focusSeconds / 60))} líquidos acumulados
                    </p>
                  )}
                </div>
              </div>

              {/* Controles */}
              <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={timer.toggleRunning}
                  className="btn-profile font-display flex min-h-12 items-center gap-2 rounded-full px-8 py-3 text-base font-bold"
                >
                  {running ? <Pause size={19} /> : <Play size={19} />}
                  {running ? "Pausar" : focusSeconds > 0 || phaseSeconds > 0 ? "Continuar" : "Iniciar"}
                </button>
                <AmbientSoundControl profile={profile} placement="down" align="right" />
                <button
                  type="button"
                  onClick={timer.resetTimer}
                  className="flex min-h-12 items-center gap-2 rounded-full border border-white/[0.1] bg-white/[0.03] px-5 py-3 text-sm font-semibold transition hover:border-white/[0.2] hover:bg-white/[0.06]"
                >
                  <RotateCcw size={16} /> Reiniciar
                </button>
              </div>
            </>
          )}

          {/* Contexto da sessão */}
          <div className="mt-8 border-t border-white/[0.06] pt-6">
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              <label className="block">
                <span className="mb-1.5 block text-xs font-medium text-[var(--dim)]">Disciplina</span>
                <select
                  aria-label="Disciplina da sessão"
                  value={activeSubjectId ?? ""}
                  onChange={(e) => timer.setSubjectId(e.target.value)}
                  className="!rounded-xl !border-white/[0.06] !bg-black/30"
                >
                  {subjects.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block">
                <span className="mb-1.5 block text-xs font-medium text-[var(--dim)]">Tópico do edital</span>
                <select
                  aria-label="Tópico do edital"
                  value={topicId ?? ""}
                  onChange={(e) => timer.setTopicId(e.target.value ? e.target.value : null)}
                  className="!rounded-xl !border-white/[0.06] !bg-black/30"
                >
                  <option value="">Sem tópico específico</option>
                  {topics.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.theory ? "✓ " : ""}
                      {t.name}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <div className="mt-4">
              <span className="mb-1.5 block text-xs font-medium text-[var(--dim)]">Categoria</span>
              <div className="flex flex-wrap gap-1.5" role="group" aria-label="Categoria da sessão">
                {CATEGORIES.map((c) => {
                  const active = category === c;
                  return (
                    <button
                      key={c}
                      type="button"
                      aria-pressed={active}
                      onClick={() => timer.setCategory(c)}
                      className="min-h-9 rounded-full border px-3.5 py-1.5 text-[13px] font-medium transition-all duration-300 hover:text-white"
                      style={
                        active
                          ? {
                              background: meta.soft,
                              borderColor: `${meta.color}66`,
                              color: "#fff",
                              
                            }
                          : {
                              background: "rgba(255,255,255,0.03)",
                              borderColor: "rgba(255,255,255,0.07)",
                              color: "var(--dim)",
                            }
                      }
                    >
                      {c}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className={`mt-4 grid gap-3 ${mode === "manual" ? "grid-cols-2" : "grid-cols-3"}`}>
              {mode !== "manual" && (
                <label className="block">
                  <span className="mb-1.5 block text-xs font-medium text-[var(--dim)]">Minutos líquidos</span>
                  <input
                    aria-label="Minutos líquidos da sessão"
                    type="number"
                    min={0} max={1440} step={1}
                    inputMode="numeric"
                    placeholder="0"
                    value={minutesValue}
                    onChange={(e) => timer.setMinutesOverride(e.target.value)}
                    className="!rounded-xl !border-white/[0.06] !bg-black/30 tabular-nums"
                  />
                </label>
              )}
              <label className="block">
                <span className="mb-1.5 block text-xs font-medium text-[var(--dim)]">Questões feitas</span>
                <input
                  aria-label="Total de questões feitas"
                  type="number"
                  min={0} max={10000} step={1}
                  inputMode="numeric"
                  placeholder="0"
                  value={questions}
                  onChange={(e) => timer.setQuestions(e.target.value)}
                  className="!rounded-xl !border-white/[0.06] !bg-black/30 tabular-nums"
                />
              </label>
              <label className="block">
                <span className="mb-1.5 block text-xs font-medium text-[var(--dim)]">Acertos</span>
                <input
                  aria-label="Total de acertos"
                  type="number"
                  min={0} max={10000} step={1}
                  inputMode="numeric"
                  placeholder="0"
                  value={correct}
                  onChange={(e) => timer.setCorrect(e.target.value)}
                  className="!rounded-xl !border-white/[0.06] !bg-black/30 tabular-nums"
                />
              </label>
            </div>
            {(Number(questions) || 0) > 0 && (
              <p className="mt-2 text-xs font-medium tabular-nums" style={{ color: meta.accent }}>
                Desempenho: {Math.min(Number(correct) || 0, Number(questions) || 0)}/{Number(questions) || 0} ·{" "}
                {Math.round(
                  (Math.min(Number(correct) || 0, Number(questions) || 0) / (Number(questions) || 1)) * 100,
                )}
                % de acerto
              </p>
            )}

            <label className="mt-4 block">
              <span className="mb-1.5 block text-xs font-medium text-[var(--dim)]">Anotação rápida da sessão</span>
              <textarea
                aria-label="Anotação rápida da sessão"
                rows={2}
                maxLength={1000}
                placeholder="O que ficou de mais importante dessa sessão?"
                value={notes}
                onChange={(e) => timer.setNotes(e.target.value)}
                className="!rounded-xl !border-white/[0.06] !bg-black/30"
              />
            </label>

            {/* Toggle: marcar teoria no edital */}
            <div className="mt-4 flex items-center justify-between gap-3 rounded-2xl border border-white/[0.06] bg-white/[0.02] px-4 py-3">
              <div className="min-w-0">
                <p className="text-sm font-medium">Marcar teoria como concluída no edital</p>
                <p className="mt-0.5 text-xs text-[var(--dim)]">
                  {!topic
                    ? "Selecione um tópico do edital para ativar."
                    : topic.theory
                      ? "A teoria deste tópico já está marcada."
                      : "Ao salvar, o tópico ganha o check de Teoria e entra no ciclo de revisões."}
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={topic?.theory ? true : markTheory}
                aria-label="Marcar teoria como concluída no edital ao salvar"
                disabled={theoryToggleDisabled}
                onClick={() => timer.setMarkTheory(!markTheory)}
                className="relative h-7 w-12 shrink-0 rounded-full transition-all duration-300 disabled:cursor-not-allowed disabled:opacity-50"
                style={{
                  background:
                    topic?.theory || markTheory
                      ? meta.color
                      : "rgba(255,255,255,0.1)",
                  
                }}
              >
                <span
                  aria-hidden
                  className="absolute top-0.5 flex h-6 w-6 items-center justify-center rounded-full bg-white text-black shadow transition-all duration-300"
                  style={{ left: topic?.theory || markTheory ? "calc(100% - 1.625rem)" : "0.125rem" }}
                >
                  {(topic?.theory || markTheory) && <Check size={13} strokeWidth={3} />}
                </span>
              </button>
            </div>

            <button
              type="button"
              onClick={timer.submit}
              disabled={timer.saving}
              className="btn-profile font-display mt-5 flex min-h-12 w-full items-center justify-center gap-2 rounded-full py-3.5 text-base font-bold disabled:opacity-50"
            >
              <Save size={18} />
              {timer.saving
                ? "Salvando…"
                : mode === "manual"
                  ? "Salvar Registro Manual"
                  : "Concluir & Salvar Sessão"}
            </button>

            {notice && (
              <p
                role="status"
                className="rise mt-4 rounded-2xl border border-white/[0.06] bg-black/30 px-4 py-3 text-sm leading-relaxed tabular-nums"
              >
                {notice}
              </p>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
