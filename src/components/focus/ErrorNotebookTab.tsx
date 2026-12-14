import { useMemo, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Check, ChevronDown, Lightbulb, NotebookPen, Plus, RotateCcw, Trash2, X } from "lucide-react";
import { api } from "../../services/api";
import { ERROR_REASONS, PROFILES } from "../../lib/profiles";
import { relativeTime } from "../../utils/format";
import { type Profile, type State } from "../../types";

/** Cor de cada motivo do erro: âmbar, rosa e ciano. */
const REASON_STYLE: Record<string, { text: string; bg: string; border: string }> = {
  "Lacuna teórica": { text: "#FBBF24", bg: "rgba(245,158,11,0.13)", border: "rgba(245,158,11,0.4)" },
  "Falta de atenção": { text: "#FB7185", bg: "rgba(244,63,94,0.13)", border: "rgba(244,63,94,0.4)" },
  "Pegadinha da banca": { text: "#22D3EE", bg: "rgba(6,182,212,0.13)", border: "rgba(6,182,212,0.4)" },
};
const FALLBACK_REASON = { text: "#A1A1AA", bg: "rgba(255,255,255,0.06)", border: "rgba(255,255,255,0.14)" };

const GLASS_CARD =
  "rounded-2xl border border-white/[0.06] bg-[#111114]";

export function ErrorNotebookTab({ state, profile }: { state: State; profile: Profile }) {
  const queryClient = useQueryClient();
  const meta = PROFILES[profile];
  const subjects = state.subjects.filter((s) => s.profile === profile);
  const mine = state.errors.filter((e) => e.profile === profile);

  const [formOpen, setFormOpen] = useState(mine.length === 0);
  const [subjectName, setSubjectName] = useState("");
  const [summary, setSummary] = useState("");
  const [reason, setReason] = useState<string>("Lacuna teórica");
  const [answer, setAnswer] = useState("");
  const [filter, setFilter] = useState("todas");
  const [showMastered, setShowMastered] = useState(false);
  const [revealed, setRevealed] = useState<Set<string>>(new Set());
  const [notice, setNotice] = useState("");

  const invalidate = () => queryClient.invalidateQueries({ queryKey: ["state"] });
  const add = useMutation({
    mutationFn: () =>
      api.addError({
        profile,
        subjectName: subjectName || subjects[0]?.name || "Geral",
        summary: summary.trim(),
        reason,
        answer: answer.trim(),
      }),
    onSuccess: () => {
      setSummary("");
      setAnswer("");
      setFilter("todas");
      setNotice("Erro registrado! Pode lançar o próximo ou fechar o formulário e revisar o bizú.");
    },
    onError: () => setNotice("Não consegui salvar agora. Confira os campos e tente de novo."),
    onSettled: invalidate,
  });
  const toggleMastered = useMutation({
    mutationFn: (args: { errorId: string; mastered: boolean }) => api.toggleErrorMastered(args),
    onSettled: invalidate,
  });
  const remove = useMutation({
    mutationFn: (errorId: string) => api.deleteError({ errorId }),
    onSettled: invalidate,
  });

  const filterOptions = useMemo(
    () => [...new Set(mine.map((e) => e.subjectName))].sort((a, b) => a.localeCompare(b, "pt-BR")),
    [mine],
  );
  const visible = mine.filter(
    (e) => (filter === "todas" || e.subjectName === filter) && (showMastered || !e.mastered),
  );
  const pendingCount = mine.filter((e) => !e.mastered).length;
  const masteredCount = mine.filter((e) => e.mastered).length;

  const toggleReveal = (id: string) =>
    setRevealed((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="mt-1 text-sm tabular-nums text-[var(--dim)]">
            <strong className="text-white">{pendingCount}</strong> para dominar ·{" "}
            <strong className="text-white">{masteredCount}</strong> dominados.
          </p>
        </div>
        <button
          type="button"
          aria-expanded={formOpen}
          onClick={() => setFormOpen((v) => !v)}
          className="btn-profile font-display flex min-h-11 w-full items-center justify-center gap-1.5 rounded-full px-5 py-2.5 text-sm font-bold md:w-auto"
        >
          {formOpen ? <X size={16} /> : <Plus size={16} />}
          {formOpen ? "Fechar formulário" : "Registrar Erro"}
        </button>
      </div>

      {/* Formulário rápido de novo erro */}
      {formOpen && (
        <form
          className={`${GLASS_CARD} rise p-5 sm:p-6`}
          onSubmit={(e) => {
            e.preventDefault();
            if (!summary.trim()) {
              setNotice("Descreva o enunciado ou o conceito do erro antes de salvar.");
              return;
            }
            add.mutate();
          }}
        >
          <h3 className="font-display flex items-center gap-2 text-base font-bold">
            <NotebookPen size={18} style={{ color: meta.accent }} /> Novo erro para revisar
          </h3>

          <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
            <label className="block">
              <span className="mb-1.5 block text-xs font-medium text-[var(--dim)]">Disciplina</span>
              <select
                aria-label="Disciplina do erro"
                value={subjectName || subjects[0]?.name || ""}
                onChange={(e) => setSubjectName(e.target.value)}
                className="!rounded-xl !border-white/[0.06] !bg-black/30"
              >
                {subjects.map((s) => (
                  <option key={s.id} value={s.name}>
                    {s.name}
                  </option>
                ))}
              </select>
            </label>
            <div>
              <span className="mb-1.5 block text-xs font-medium text-[var(--dim)]">Motivo do erro</span>
              <div className="flex flex-wrap gap-1.5" role="group" aria-label="Motivo do erro">
                {ERROR_REASONS.map((r) => {
                  const style = REASON_STYLE[r] ?? FALLBACK_REASON;
                  const active = reason === r;
                  return (
                    <button
                      key={r}
                      type="button"
                      aria-pressed={active}
                      onClick={() => setReason(r)}
                      className="min-h-9 rounded-full border px-3.5 py-2 text-[13px] font-semibold transition-all duration-300"
                      style={
                        active
                          ? {
                              background: style.bg,
                              borderColor: style.border,
                              color: style.text,
                              boxShadow: `0 0 16px -6px ${style.border}`,
                            }
                          : {
                              background: "rgba(255,255,255,0.03)",
                              borderColor: "rgba(255,255,255,0.07)",
                              color: "var(--dim)",
                            }
                      }
                    >
                      {r}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <label className="mt-4 block">
            <span className="mb-1.5 block text-xs font-medium text-[var(--dim)]">
              Resumo do enunciado / conceito
            </span>
            <textarea
              aria-label="Resumo do enunciado ou conceito do erro"
              rows={3}
              maxLength={1000} required
              placeholder="Ex.: Confundi os prazos do recurso ordinário com os do agravo de petição…"
              value={summary}
              onChange={(e) => setSummary(e.target.value)}
              className="!rounded-xl !border-white/[0.06] !bg-black/30"
            />
          </label>
          <label className="mt-3 block">
            <span className="mb-1.5 block text-xs font-medium text-[var(--dim)]">Bizú / resposta correta</span>
            <textarea
              aria-label="Bizú ou resposta correta"
              rows={2}
              maxLength={1000}
              placeholder="A regra certa, do jeito que você vai lembrar na prova."
              value={answer}
              onChange={(e) => setAnswer(e.target.value)}
              className="!rounded-xl !border-white/[0.06] !bg-black/30"
            />
          </label>

          <div className="mt-4 flex flex-wrap items-center gap-3">
            <button
              type="submit"
              disabled={add.isPending}
              className="btn-profile font-display flex min-h-11 w-full items-center justify-center gap-2 rounded-full px-6 py-2.5 font-bold disabled:opacity-50 md:w-auto"
            >
              <Plus size={17} /> {add.isPending ? "Salvando…" : "Adicionar ao caderno"}
            </button>
            {notice && (
              <p role="status" className="text-sm text-[var(--dim)]">
                {notice}
              </p>
            )}
          </div>
        </form>
      )}

      {/* Filtros por disciplina */}
      {mine.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filtrar erros por disciplina">
          {["todas", ...filterOptions].map((name) => {
            const active = filter === name;
            const count =
              name === "todas"
                ? mine.filter((e) => showMastered || !e.mastered).length
                : mine.filter((e) => e.subjectName === name && (showMastered || !e.mastered)).length;
            return (
              <button
                key={name}
                type="button"
                aria-pressed={active}
                onClick={() => setFilter(name)}
                className="min-h-9 rounded-full border px-3.5 py-1.5 text-[13px] font-medium tabular-nums transition-all duration-300 hover:text-white"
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
                {name === "todas" ? "Todas" : name}
                <span className="ml-1.5 opacity-70">{count}</span>
              </button>
            );
          })}
          <button
            type="button"
            aria-pressed={showMastered}
            onClick={() => setShowMastered((v) => !v)}
            className="flex min-h-9 items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-[13px] font-medium transition-all duration-300 hover:text-white md:ml-auto"
            style={
              showMastered
                ? { background: meta.soft, borderColor: `${meta.color}66`, color: "#fff" }
                : {
                    background: "rgba(255,255,255,0.03)",
                    borderColor: "rgba(255,255,255,0.07)",
                    color: "var(--dim)",
                  }
            }
          >
            <Check size={13} /> Dominados
          </button>
        </div>
      )}

      {/* Grid de revisão */}
      {visible.length === 0 ? (
        <div className={`${GLASS_CARD} p-6 text-sm leading-relaxed text-[var(--dim)]`}>
          {mine.length === 0 ? (
            <>
              <p className="font-display text-base font-bold text-white">Nenhum erro registrado ainda</p>
              <p className="mt-1">
                Na próxima bateria de questões, anote aqui o que errou e o porquê — revisar o bizú depois é o atalho
                mais rápido para subir a taxa de acerto.
              </p>
            </>
          ) : (
            <p>
              Nada neste filtro.{" "}
              {masteredCount > 0 && !showMastered
                ? "Os dominados estão ocultos — ative o filtro “Dominados” para vê-los."
                : "Troque a disciplina para ver outros erros."}
            </p>
          )}
        </div>
      ) : (
        <ul className="grid grid-cols-1 items-start gap-4 md:grid-cols-2">
          {visible.map((error) => {
            const isRevealed = revealed.has(error.id);
            const reasonStyle = REASON_STYLE[error.reason] ?? FALLBACK_REASON;
            return (
              <li
                key={error.id}
                className={`${GLASS_CARD} p-5 transition-all duration-300 hover:-translate-y-0.5 hover:border-white/[0.14] ${
                  error.mastered ? "opacity-60" : ""
                }`}
              >
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className="rounded-full px-2.5 py-0.5 text-xs font-semibold"
                    style={{ background: meta.soft, color: meta.accent }}
                  >
                    {error.subjectName}
                  </span>
                  <span
                    className="rounded-full border px-2.5 py-0.5 text-xs font-semibold"
                    style={{ background: reasonStyle.bg, borderColor: reasonStyle.border, color: reasonStyle.text }}
                  >
                    {error.reason}
                  </span>
                  {error.mastered && (
                    <span
                      className="flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold"
                      style={{ background: meta.soft, color: meta.accent }}
                    >
                      <Check size={12} strokeWidth={3} /> Dominado
                    </span>
                  )}
                  <span className="ml-auto text-xs tabular-nums text-[var(--dim)]">
                    {relativeTime(error.createdAt)}
                  </span>
                </div>

                <p className="mt-3 text-sm leading-relaxed">{error.summary}</p>

                {error.answer && (
                  <>
                    <button
                      type="button"
                      aria-expanded={isRevealed}
                      onClick={() => toggleReveal(error.id)}
                      className="mt-3.5 flex min-h-9 items-center gap-1.5 rounded-full border border-white/[0.1] bg-white/[0.03] px-4 py-1.5 text-sm font-medium transition-all duration-300 hover:border-white/[0.2] hover:bg-white/[0.06]"
                      style={isRevealed ? { color: meta.accent, borderColor: `${meta.color}55` } : undefined}
                    >
                      <Lightbulb size={15} style={{ color: meta.accent }} />
                      {isRevealed ? "Esconder bizú" : "Ver bizú / resposta certa"}
                      <ChevronDown
                        size={15}
                        className="transition-transform duration-300"
                        style={{ transform: isRevealed ? "rotate(180deg)" : "none" }}
                      />
                    </button>
                    {isRevealed && (
                      <div
                        className="rise mt-3 rounded-xl border px-4 py-3"
                        style={{ background: meta.soft, borderColor: `${meta.color}33` }}
                      >
                        <p className="text-xs font-bold uppercase tracking-wider" style={{ color: meta.accent }}>
                          Bizú
                        </p>
                        <p className="mt-1 text-sm leading-relaxed">{error.answer}</p>
                      </div>
                    )}
                  </>
                )}

                <div className="mt-4 flex items-center gap-2 border-t border-white/[0.06] pt-3.5">
                  <button
                    type="button"
                    onClick={() => toggleMastered.mutate({ errorId: error.id, mastered: !error.mastered })}
                    className="flex min-h-9 items-center gap-1.5 rounded-full border px-4 py-1.5 text-sm font-semibold transition-all duration-300"
                    style={
                      error.mastered
                        ? {
                            background: "rgba(255,255,255,0.04)",
                            borderColor: "rgba(255,255,255,0.1)",
                            color: "var(--dim)",
                          }
                        : {
                            background: meta.soft,
                            borderColor: `${meta.color}55`,
                            color: meta.accent,
                          }
                    }
                  >
                    {error.mastered ? <RotateCcw size={14} /> : <Check size={14} strokeWidth={3} />}
                    {error.mastered ? "Reabrir" : "Marcar como dominado"}
                  </button>
                  <button
                    type="button"
                    aria-label={`Excluir erro de ${error.subjectName}`}
                    onClick={() => remove.mutate(error.id)}
                    className="ml-auto flex h-9 w-9 items-center justify-center rounded-lg text-[var(--dim)] transition hover:bg-white/[0.05] hover:text-red-400"
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
