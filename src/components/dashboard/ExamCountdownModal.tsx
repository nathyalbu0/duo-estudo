import { useState, type CSSProperties, type FormEvent } from "react";
import { createPortal } from "react-dom";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { CalendarDays, Loader2, Pencil, X } from "lucide-react";
import { PROFILES } from "../../lib/profiles";
import { api } from "../../services/api";
import type { Profile, State } from "../../types";
import { DPDF_EXAM } from "../../utils/dpdfPlan";
import { countdownLabel, daysUntilExam } from "../../utils/format";

export function ExamCountdownPill({ state, profile }: { state: State; profile: Profile }) {
  const queryClient = useQueryClient();
  const meta = PROFILES[profile];
  const stored = state.examCountdowns?.[profile] ?? { targetExam: "", examDate: null };
  // Garantia de exibição para a Nathaly: se a contagem ainda não foi gravada
  // (Supabase recusou/sem coluna exam_date), o painel mostra a contagem da
  // DPDF do plano em vez de "Definir data da prova". Um alvo diferente que
  // ela mesma escolheu, sem data, continua sendo respeitado.
  const storedTarget = stored.targetExam
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase();
  const countdown =
    profile === "nathaly" &&
    !stored.examDate &&
    (!storedTarget ||
      storedTarget.includes("dpdf") ||
      storedTarget.includes("defensoria") ||
      storedTarget.includes("desenvolvimento de sistemas") ||
      storedTarget.includes("trt"))
      ? { targetExam: DPDF_EXAM.targetExam, examDate: DPDF_EXAM.examDate }
      : stored;
  const days = daysUntilExam(countdown.examDate);
  const urgent = days !== null && days >= 0 && days < 30;
  const [open, setOpen] = useState(false);
  const [targetExam, setTargetExam] = useState("");
  const [examDate, setExamDate] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const save = useMutation({
    mutationFn: (args: { targetExam: string; examDate: string | null }) =>
      api.setExamCountdown({ profile, ...args }),
    onSuccess: (result) => {
      if (result.savedLocally) {
        setNotice(
          "Salvo neste aparelho. A data passa a gravar no Supabase (profiles.exam_date) assim que a coluna existir / o login real estiver ativo.",
        );
      } else {
        setOpen(false);
      }
    },
    onError: (err) =>
      setError(
        err instanceof Error && err.message
          ? err.message
          : "Não consegui salvar agora. Verifique a conexão e tente de novo.",
      ),
    onSettled: () => queryClient.invalidateQueries({ queryKey: ["state"] }),
  });

  const openModal = () => {
    setTargetExam(countdown.targetExam);
    setExamDate(countdown.examDate ?? "");
    setError("");
    setNotice("");
    setOpen(true);
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!targetExam.trim()) {
      setError("Escreva o concurso ou cargo alvo, por exemplo “TRT 8ª Região”.");
      return;
    }
    if (!examDate) {
      setError("Escolha a data prevista da prova.");
      return;
    }
    setError("");
    setNotice("");
    save.mutate({ targetExam: targetExam.trim(), examDate });
  };

  const formattedDate = countdown.examDate
    ? new Date(`${countdown.examDate}T12:00:00`).toLocaleDateString("pt-BR", {
        day: "2-digit",
        month: "short",
        year: "numeric",
      })
    : "";

  return (
    <>
      <button
        type="button"
        onClick={openModal}
        aria-label={
          days === null
            ? "Definir data da prova"
            : `Editar contagem regressiva: ${countdownLabel(days)}${countdown.targetExam ? ` para ${countdown.targetExam}` : ""}, prova em ${formattedDate}`
        }
        className="flex min-h-11 max-w-full items-center gap-2.5 rounded-full border border-white/[0.08] bg-[#111116]/80 px-3.5 py-2 text-sm backdrop-blur-md transition hover:border-white/[0.16]"
      >
        {days === null ? (
          <>
            <CalendarDays size={16} aria-hidden style={{ color: meta.accent }} />
            <span className="font-medium text-[#FAFAFA]">Definir data da prova</span>
          </>
        ) : (
          <>
            <span
              aria-hidden
              className="h-2 w-2 shrink-0 rounded-full"
              style={{ background: meta.color, boxShadow: `0 0 10px ${meta.glow}` }}
            />
            <span className="min-w-0 truncate text-left">
              <strong
                className="font-semibold tabular-nums text-[#FAFAFA]"
                style={
                  urgent
                    ? { color: meta.accent, textShadow: `0 0 14px ${meta.glow}` }
                    : undefined
                }
              >
                {countdownLabel(days)}
              </strong>
              {countdown.targetExam && (
                <span className="text-[#71717A]"> • {countdown.targetExam}</span>
              )}
            </span>
            <Pencil size={13} aria-hidden className="shrink-0 text-[#71717A]" />
          </>
        )}
      </button>

      {open &&
        createPortal(
          <div
            className="fixed inset-0 z-[60] flex items-end justify-center bg-black/70 p-3 backdrop-blur-sm sm:items-center sm:p-4"
            role="dialog"
            aria-modal="true"
            aria-label="Configurar contagem regressiva para a prova"
            onClick={() => setOpen(false)}
          >
            <div
              className="rise max-h-[85dvh] w-full max-w-md overflow-y-auto overscroll-contain rounded-3xl border border-white/[0.1] bg-[#111116]/90 shadow-2xl shadow-black/60 backdrop-blur-xl md:max-h-[92dvh]"
              style={{ "--profile": meta.color } as CSSProperties}
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-start justify-between gap-3 px-5 pt-5 sm:px-6">
                <div>
                  <h2 className="text-lg font-semibold tracking-tight text-white">Data da prova</h2>
                  <p className="mt-0.5 text-sm text-[#71717A]">
                    A contagem aparece no seu painel e em Nós Duas.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  aria-label="Fechar configuração da data da prova"
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-[#71717A] transition hover:bg-white/[0.06] hover:text-white md:h-9 md:w-9"
                >
                  <X size={18} aria-hidden />
                </button>
              </div>

              <form className="space-y-4 px-5 pb-6 pt-5 sm:px-6" onSubmit={submit}>
                <label className="block">
                  <span className="mb-1.5 block text-xs font-medium text-[#71717A]">
                    Concurso / cargo alvo
                  </span>
                  <input
                    aria-label="Concurso ou cargo alvo"
                    placeholder={profile === "camille" ? "Ex.: TRT 8ª Região" : "Ex.: Analista de TI · TRT 8ª Região"}
                    value={targetExam}
                    onChange={(e) => setTargetExam(e.target.value)}
                    maxLength={120}
                    className="!rounded-xl !border-white/[0.06] !bg-black/30 placeholder:text-[#52525B]"
                  />
                </label>
                <label className="block">
                  <span className="mb-1.5 block text-xs font-medium text-[#71717A]">
                    Data prevista da prova
                  </span>
                  <input
                    type="date"
                    aria-label="Data prevista da prova"
                    value={examDate}
                    onChange={(e) => setExamDate(e.target.value)}
                    className="!rounded-xl !border-white/[0.06] !bg-black/30 tabular-nums"
                  />
                </label>

                {examDate && daysUntilExam(examDate) !== null && (
                  <p role="status" className="text-sm tabular-nums text-[#71717A]">
                    <strong className="font-semibold" style={{ color: meta.accent }}>
                      {countdownLabel(daysUntilExam(examDate) ?? 0)}
                    </strong>
                    {targetExam.trim() ? ` • ${targetExam.trim()}` : ""}
                  </p>
                )}
                {error && (
                  <p role="alert" className="rounded-2xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm leading-relaxed">
                    {error}
                  </p>
                )}
                {notice && (
                  <p role="status" className="rounded-2xl border border-white/[0.06] bg-black/30 px-4 py-3 text-sm leading-relaxed text-[#A1A1AA]">
                    {notice}
                  </p>
                )}

                <div className="flex flex-wrap gap-2 pb-safe">
                  {countdown.examDate && (
                    <button
                      type="button"
                      disabled={save.isPending}
                      onClick={() => {
                        setError("");
                        setNotice("");
                        save.mutate({ targetExam: targetExam.trim(), examDate: null });
                      }}
                      className="min-h-11 rounded-full border border-white/[0.1] bg-white/[0.03] px-4 text-sm font-medium text-[#A1A1AA] transition hover:bg-white/[0.06] hover:text-white disabled:opacity-50"
                    >
                      Remover data
                    </button>
                  )}
                  <button
                    type="submit"
                    disabled={save.isPending}
                    className="btn-profile flex min-h-11 flex-1 items-center justify-center gap-2 rounded-full px-5 text-base font-semibold disabled:opacity-50"
                  >
                    {save.isPending ? (
                      <>
                        <Loader2 size={18} aria-hidden className="animate-spin" /> Salvando…
                      </>
                    ) : (
                      "Salvar contagem"
                    )}
                  </button>
                </div>
              </form>
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}

/* ---------------------------------- Meu Painel ---------------------------------- */
