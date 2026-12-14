import { useEffect, useState, type CSSProperties } from "react";
import { Check, Maximize2, Pause, Play, Save, X } from "lucide-react";
import { fmtClock, useTimer } from "../../contexts/TimerContext";
import { CATEGORIES, PROFILES } from "../../lib/profiles";
import type { Profile } from "../../types";
import { fmtMinutes } from "../../utils/format";
import { AmbientSoundControl } from "../focus/AmbientSoundControl";

/**
 * Pílula flutuante do cronômetro: visível em qualquer aba enquanto houver
 * uma sessão em andamento (o App a esconde só na própria tela do timer).
 */
export function FloatingTimer({
  profile,
  onExpand,
}: {
  profile: Profile;
  onExpand: () => void;
}) {
  const timer = useTimer();
  const meta = PROFILES[profile];
  if (!timer.isActive || timer.finishOpen) return null;

  const isBreak = timer.mode === "pomodoro" && timer.phase === "pausa";
  const subjectName = timer.subject?.name ?? "Estudo livre";

  return (
    <div
      role="status"
      aria-label={`Cronômetro ${timer.running ? "rodando" : "pausado"}: ${subjectName}, ${fmtClock(timer.displaySeconds)}`}
      style={{ "--profile": meta.color } as CSSProperties}
      className="rise fixed inset-x-4 bottom-safe-offset-20 z-50 flex items-center gap-2 rounded-full border border-white/[0.1] bg-[#111116]/85 py-2 pl-3.5 pr-2 shadow-2xl shadow-black/60 backdrop-blur-xl md:inset-x-auto md:bottom-6 md:left-auto md:right-6 md:max-w-[calc(100vw-3rem)] md:gap-2.5 md:pl-4"
    >
      <span className="relative flex h-2.5 w-2.5 shrink-0" aria-hidden>
        {timer.running && (
          <span
            className="absolute inline-flex h-full w-full animate-ping rounded-full opacity-60"
            style={{ background: isBreak ? "#F59E0B" : meta.color }}
          />
        )}
        <span
          className="relative inline-flex h-2.5 w-2.5 rounded-full"
          style={{ background: isBreak ? "#F59E0B" : meta.color }}
        />
      </span>
      <span className="min-w-0 flex-1 md:flex-none">
        <span className="block truncate text-xs font-medium text-[#A1A1AA] md:max-w-[10rem]">
          {isBreak ? "Pausa · " : ""}
          {subjectName}
        </span>
        <span className="font-display block text-base font-bold leading-tight tabular-nums tracking-tight text-white">
          {fmtClock(timer.displaySeconds)}
        </span>
      </span>
      <span className="flex shrink-0 items-center gap-1">
        <AmbientSoundControl profile={profile} placement="up" />
        <button
          type="button"
          onClick={timer.toggleRunning}
          aria-label={timer.running ? "Pausar cronômetro" : "Retomar cronômetro"}
          title={timer.running ? "Pausar" : "Retomar"}
          className="flex h-10 w-10 items-center justify-center rounded-full border border-white/[0.08] bg-white/[0.04] text-white transition hover:bg-white/[0.1] md:h-9 md:w-9"
        >
          {timer.running ? <Pause size={16} aria-hidden /> : <Play size={16} aria-hidden />}
        </button>
        <button
          type="button"
          onClick={() => {
            timer.setNotice("");
            timer.setFinishOpen(true);
          }}
          aria-label="Concluir e salvar sessão"
          className="btn-profile flex h-10 items-center gap-1.5 rounded-full px-3.5 text-sm font-semibold md:h-9"
        >
          <Check size={16} strokeWidth={2.5} aria-hidden />
          <span>Concluir</span>
        </button>
        <button
          type="button"
          onClick={onExpand}
          aria-label="Abrir o cronômetro em Foco & Erros"
          title="Abrir cronômetro"
          className="flex h-10 w-10 items-center justify-center rounded-full text-[#71717A] transition hover:bg-white/[0.06] hover:text-white md:h-9 md:w-9"
        >
          <Maximize2 size={15} aria-hidden />
        </button>
      </span>
    </div>
  );
}

/** Modal rápido de finalizar sessão, aberto pelo widget flutuante. */
export function FinishSessionModal({ profile }: { profile: Profile }) {
  const timer = useTimer();
  const meta = PROFILES[profile];
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    if (timer.finishOpen) setSaved(false);
  }, [timer.finishOpen]);

  useEffect(() => {
    if (timer.finishOpen && !timer.isActive && !timer.saving && timer.notice.startsWith("Sessão salva")) {
      setSaved(true);
    }
  }, [timer.finishOpen, timer.isActive, timer.saving, timer.notice]);

  if (!timer.finishOpen) return null;

  const close = () => timer.setFinishOpen(false);
  const theoryToggleDisabled = !timer.topic || timer.topic.theory;

  return (
    <div
      className="fixed inset-0 z-[60] flex items-end justify-center bg-black/70 p-3 backdrop-blur-sm sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Concluir e salvar sessão"
      style={{ "--profile": meta.color } as CSSProperties}
      onClick={close}
    >
      <div
        className="rise max-h-[85dvh] w-full max-w-md overflow-y-auto overscroll-contain rounded-3xl border border-white/[0.1] bg-[#111116]/90 p-5 pb-safe-offset-5 shadow-2xl shadow-black/60 backdrop-blur-xl md:max-h-[92dvh] sm:p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="font-display text-lg font-bold tracking-tight text-white">Concluir sessão</h2>
            <p className="mt-0.5 truncate text-sm text-[#71717A]">
              {timer.subject?.name ?? "Estudo livre"}
              {timer.topic ? ` · ${timer.topic.name}` : ""}
            </p>
          </div>
          <button
            type="button"
            onClick={close}
            aria-label="Fechar e continuar estudando"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[#71717A] transition hover:bg-white/[0.06] hover:text-white"
          >
            <X size={18} aria-hidden />
          </button>
        </div>

        {saved ? (
          <div className="mt-5">
            <p role="status" className="rounded-2xl border border-white/[0.06] bg-black/30 px-4 py-3 text-sm leading-relaxed">
              {timer.notice}
            </p>
            <button
              type="button"
              onClick={close}
              className="btn-profile font-display mt-4 flex w-full items-center justify-center gap-2 rounded-full py-3 text-base font-bold"
            >
              <Check size={18} aria-hidden /> Fechar
            </button>
          </div>
        ) : (
          <>
            <p className="font-display mt-4 text-4xl font-bold tabular-nums tracking-tight text-white">
              {fmtClock(timer.displaySeconds)}
              <span className="ml-2 align-middle text-sm font-medium text-[#71717A]">
                {timer.mode === "pomodoro" ? "restantes no ciclo" : "de foco"}
                {timer.focusSeconds > 0 ? ` · ${fmtMinutes(Math.floor(timer.focusSeconds / 60))} líquidos` : ""}
              </span>
            </p>

            <div className="mt-4">
              <span className="mb-1.5 block text-xs font-medium text-[#71717A]">Categoria</span>
              <div className="flex flex-wrap gap-1.5" role="group" aria-label="Categoria da sessão">
                {CATEGORIES.map((c) => {
                  const active = timer.category === c;
                  return (
                    <button
                      key={c}
                      type="button"
                      aria-pressed={active}
                      onClick={() => timer.setCategory(c)}
                      className="rounded-full border px-3 py-1.5 text-[13px] font-medium transition hover:text-white"
                      style={
                        active
                          ? { background: meta.soft, borderColor: `${meta.color}66`, color: "#fff" }
                          : {
                              background: "rgba(255,255,255,0.03)",
                              borderColor: "rgba(255,255,255,0.07)",
                              color: "#71717A",
                            }
                      }
                    >
                      {c}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="mt-4 grid grid-cols-3 gap-2 md:gap-3">
              <label className="block">
                <span className="mb-1.5 block text-xs font-medium text-[#71717A]">Minutos líquidos</span>
                <input
                  aria-label="Minutos líquidos da sessão"
                  type="number"
                  inputMode="numeric"
                  min={0}
                  max={1440}
                  placeholder="0"
                  value={timer.minutesValue}
                  onChange={(e) => timer.setMinutesOverride(e.target.value)}
                  className="!rounded-xl !border-white/[0.06] !bg-black/30 tabular-nums"
                />
              </label>
              <label className="block">
                <span className="mb-1.5 block text-xs font-medium text-[#71717A]">Questões feitas</span>
                <input
                  aria-label="Total de questões feitas"
                  type="number"
                  inputMode="numeric"
                  min={0}
                  placeholder="0"
                  value={timer.questions}
                  onChange={(e) => timer.setQuestions(e.target.value)}
                  className="!rounded-xl !border-white/[0.06] !bg-black/30 tabular-nums"
                />
              </label>
              <label className="block">
                <span className="mb-1.5 block text-xs font-medium text-[#71717A]">Acertos</span>
                <input
                  aria-label="Total de acertos"
                  type="number"
                  inputMode="numeric"
                  min={0}
                  placeholder="0"
                  value={timer.correct}
                  onChange={(e) => timer.setCorrect(e.target.value)}
                  className="!rounded-xl !border-white/[0.06] !bg-black/30 tabular-nums"
                />
              </label>
            </div>

            <label className="mt-4 block">
              <span className="mb-1.5 block text-xs font-medium text-[#71717A]">Anotação rápida</span>
              <textarea
                aria-label="Anotação rápida da sessão"
                rows={2}
                placeholder="O que ficou de mais importante dessa sessão?"
                value={timer.notes}
                onChange={(e) => timer.setNotes(e.target.value)}
                className="!rounded-xl !border-white/[0.06] !bg-black/30"
              />
            </label>

            <div className="mt-4 flex items-center justify-between gap-3 rounded-2xl border border-white/[0.06] bg-white/[0.02] px-4 py-3">
              <p className="min-w-0 text-sm font-medium">
                Marcar teoria como concluída
                <span className="mt-0.5 block text-xs font-normal text-[#71717A]">
                  {!timer.topic
                    ? "Sem tópico selecionado nesta sessão."
                    : timer.topic.theory
                      ? "A teoria deste tópico já está marcada."
                      : timer.topic.name}
                </span>
              </p>
              <button
                type="button"
                role="switch"
                aria-checked={timer.topic?.theory ? true : timer.markTheory}
                aria-label="Marcar teoria como concluída no edital ao salvar"
                disabled={theoryToggleDisabled}
                onClick={() => timer.setMarkTheory(!timer.markTheory)}
                className="relative h-7 w-12 shrink-0 rounded-full transition disabled:cursor-not-allowed disabled:opacity-50"
                style={{
                  background: timer.topic?.theory || timer.markTheory ? meta.color : "rgba(255,255,255,0.1)",
                }}
              >
                <span
                  aria-hidden
                  className="absolute top-0.5 flex h-6 w-6 items-center justify-center rounded-full bg-white text-black shadow transition-all"
                  style={{ left: timer.topic?.theory || timer.markTheory ? "calc(100% - 1.625rem)" : "0.125rem" }}
                >
                  {(timer.topic?.theory || timer.markTheory) && <Check size={13} strokeWidth={3} />}
                </span>
              </button>
            </div>

            {timer.notice && (
              <p role="alert" className="mt-4 rounded-2xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm">
                {timer.notice}
              </p>
            )}

            <div className="mt-5 flex gap-2">
              <button
                type="button"
                onClick={close}
                className="flex-1 rounded-full border border-white/[0.1] bg-white/[0.03] py-3 text-sm font-semibold transition hover:bg-white/[0.06]"
              >
                Continuar estudando
              </button>
              <button
                type="button"
                onClick={timer.submit}
                disabled={timer.saving}
                className="btn-profile font-display flex flex-1 items-center justify-center gap-2 rounded-full py-3 text-base font-bold disabled:opacity-50"
              >
                <Save size={18} aria-hidden />
                {timer.saving ? "Salvando…" : "Salvar sessão"}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

