import { useMemo, useState, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { CalendarDays, Clock3, Eye, Loader2, PenLine, Plus, Target, Trash2, Trophy, X } from "lucide-react";
import { api } from "../../services/api";
import { EXAM_BANKS, PROFILES } from "../../lib/profiles";
import { fmtMinutes, fmtScore, scorePct } from "../../utils/format";
import { type MockExam, type Profile, type State } from "../../types";

/**
 * Simulados & Discursiva: indicadores limpos, gráfico de evolução (objetiva
 * na cor do perfil, discursiva em branco) e histórico em cards. Os registros
 * vivem na tabela mock_exams do Supabase, com fallback em localStorage
 * (ver api.ts) quando o preview não tem acesso externo.
 */

const CARD = "rounded-2xl border border-white/[0.06] bg-[#111114]";

function fmtDate(isoDate: string): string {
  const d = new Date(`${isoDate}T12:00:00`);
  if (Number.isNaN(d.getTime())) return isoDate;
  return d.toLocaleDateString("pt-BR", { day: "2-digit", month: "short", year: "numeric" });
}
function fmtDateShort(isoDate: string): string {
  const d = new Date(`${isoDate}T12:00:00`);
  if (Number.isNaN(d.getTime())) return isoDate;
  return d.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" });
}
function parseDecimal(raw: string): number | null {
  const value = Number(raw.trim().replace(/\s/g, "").replace(",", "."));
  return raw.trim() !== "" && Number.isFinite(value) ? value : null;
}
function avg(values: number[]): number | null {
  return values.length ? values.reduce((a, b) => a + b, 0) / values.length : null;
}

export function MockExamsTab({ state, profile }: { state: State; profile: Profile }) {
  const queryClient = useQueryClient();
  const meta = PROFILES[profile];
  const mine = useMemo(
    () =>
      (state.mockExams ?? [])
        .filter((m) => m.profile === profile)
        .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt)),
    [state.mockExams, profile],
  );
  const chronological = useMemo(() => [...mine].reverse(), [mine]);

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<MockExam | null>(null);
  const [viewing, setViewing] = useState<MockExam | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [notice, setNotice] = useState("");

  const objectivePcts = mine
    .map((m) => scorePct(m.objectiveScore, m.objectiveMax))
    .filter((v): v is number => v !== null);
  const essayExams = mine.filter((m) => scorePct(m.essayScore, m.essayMax) !== null);
  const essayPcts = essayExams
    .map((m) => scorePct(m.essayScore, m.essayMax))
    .filter((v): v is number => v !== null);
  const objectiveAvg = avg(objectivePcts);
  const essayAvg = avg(essayPcts);
  const essayRawAvg = avg(essayExams.map((m) => m.essayScore ?? 0));
  const essayMaxAvg = avg(essayExams.map((m) => m.essayMax ?? 0));
  const firstObjective = chronological[0] ? scorePct(chronological[0].objectiveScore, chronological[0].objectiveMax) : null;
  const lastObjective = chronological.length
    ? scorePct(chronological[chronological.length - 1]?.objectiveScore ?? null, chronological[chronological.length - 1]?.objectiveMax ?? null)
    : null;
  const objectiveDelta =
    firstObjective !== null && lastObjective !== null && chronological.length > 1
      ? Math.round((lastObjective - firstObjective) * 10) / 10
      : null;

  const invalidate = () => queryClient.invalidateQueries({ queryKey: ["state"] });
  const remove = useMutation({
    mutationFn: (id: string) => api.deleteMockExam({ id }),
    onSuccess: () => {
      setConfirmDeleteId(null);
      setViewing(null);
      setNotice("Simulado excluído.");
    },
    onError: (err) =>
      setNotice(err instanceof Error && err.message ? err.message : "Não consegui excluir agora. Tente de novo."),
    onSettled: invalidate,
  });

  const openNew = () => {
    setEditing(null);
    setNotice("");
    setFormOpen(true);
  };
  const openEdit = (exam: MockExam) => {
    setViewing(null);
    setEditing(exam);
    setNotice("");
    setFormOpen(true);
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <p className="text-sm text-[#71717A]">
          {mine.length === 0
            ? "Registre seu primeiro simulado e acompanhe a evolução."
            : "Sua evolução na objetiva e na discursiva, simulado a simulado."}
        </p>
        <button
          type="button"
          onClick={openNew}
          className="btn-profile flex min-h-11 w-full items-center justify-center gap-1.5 rounded-full px-5 py-2.5 text-sm font-semibold md:w-auto"
        >
          <Plus size={16} aria-hidden /> Registrar Simulado
        </button>
      </div>

      {notice && (
        <p role="status" className="rounded-2xl border border-white/[0.06] bg-[#111114] px-4 py-3 text-sm text-[#A1A1AA]">
          {notice}
        </p>
      )}

      {/* Indicadores */}
      <section aria-label="Indicadores de simulados" className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <div className={`${CARD} p-4 sm:p-5`}>
          <p className="flex items-start gap-1.5 text-[11px] font-medium leading-tight text-[#71717A] sm:text-xs">
            <Target size={13} aria-hidden className="mt-px shrink-0" style={{ color: meta.accent }} />
            <span>Média na Objetiva</span>
          </p>
          <p className="mt-2 text-2xl font-semibold tabular-nums tracking-tight text-white sm:text-3xl">
            {objectiveAvg === null ? "—" : `${fmtScore(Math.round(objectiveAvg * 10) / 10)}%`}
          </p>
          <p className="mt-1 text-xs tabular-nums text-[#71717A]">
            {objectiveDelta === null
              ? "prova objetiva"
              : `${objectiveDelta >= 0 ? "+" : ""}${fmtScore(objectiveDelta)} p.p. desde o 1º`}
          </p>
        </div>
        <div className={`${CARD} p-4 sm:p-5`}>
          <p className="flex items-start gap-1.5 text-[11px] font-medium leading-tight text-[#71717A] sm:text-xs">
            <PenLine size={13} aria-hidden className="mt-px shrink-0" style={{ color: meta.accent }} />
            <span>Média na Discursiva</span>
          </p>
          <p className="mt-2 text-2xl font-semibold tabular-nums tracking-tight text-white sm:text-3xl">
            {essayAvg === null ? "—" : `${fmtScore(Math.round(essayAvg * 10) / 10)}%`}
          </p>
          <p className="mt-1 text-xs tabular-nums text-[#71717A]">
            {essayRawAvg === null || essayMaxAvg === null
              ? "redação / estudo de caso"
              : `${fmtScore(Math.round(essayRawAvg * 10) / 10)} de ${fmtScore(Math.round(essayMaxAvg * 10) / 10)} em média`}
          </p>
        </div>
        <div className={`${CARD} p-4 sm:p-5`}>
          <p className="flex items-start gap-1.5 text-[11px] font-medium leading-tight text-[#71717A] sm:text-xs">
            <Trophy size={13} aria-hidden className="mt-px shrink-0" style={{ color: meta.accent }} />
            <span>Simulados Feitos</span>
          </p>
          <p className="mt-2 text-2xl font-semibold tabular-nums tracking-tight text-white sm:text-3xl">
            {mine.length}
          </p>
          <p className="mt-1 text-xs tabular-nums text-[#71717A]">
            {essayExams.length === 0
              ? "nenhuma discursiva ainda"
              : `${essayExams.length} com discursiva`}
          </p>
        </div>
      </section>

      {/* Gráfico de evolução */}
      <section aria-label="Gráfico de evolução dos simulados" className={`${CARD} p-5 sm:p-6`}>
        <div className="flex flex-wrap items-center gap-x-5 gap-y-1">
          <h2 className="text-sm font-semibold text-white">Evolução</h2>
          <span className="flex items-center gap-1.5 text-xs text-[#71717A]">
            <span className="h-2 w-2 rounded-full" style={{ background: meta.color }} aria-hidden />
            Objetiva (%)
          </span>
          <span className="flex items-center gap-1.5 text-xs text-[#71717A]">
            <span className="h-2 w-2 rounded-full bg-[#FAFAFA]" aria-hidden />
            Discursiva (%)
          </span>
        </div>
        {chronological.length === 0 ? (
          <div className="py-10 text-center">
            <p className="text-sm font-medium text-white">Nenhum simulado registrado ainda</p>
            <p className="mx-auto mt-1 max-w-sm text-sm leading-relaxed text-[#71717A]">
              Ao registrar o primeiro, o gráfico passa a mostrar sua curva na objetiva e na
              redação/discursiva.
            </p>
            <button
              type="button"
              onClick={openNew}
              className="btn-profile mt-4 rounded-full px-5 py-2.5 text-sm font-semibold"
            >
              + Registrar Simulado
            </button>
          </div>
        ) : (
          <EvolutionChart exams={chronological} color={meta.color} accent={meta.accent} />
        )}
      </section>

      {/* Histórico */}
      {mine.length > 0 && (
        <section aria-label="Histórico de simulados">
          <h2 className="text-sm font-semibold text-white">Histórico</h2>
          <ul className="mt-4 space-y-3">
            {mine.map((exam) => {
              const objective = scorePct(exam.objectiveScore, exam.objectiveMax);
              const essay = scorePct(exam.essayScore, exam.essayMax);
              const confirming = confirmDeleteId === exam.id;
              return (
                <li key={exam.id} className={`${CARD} p-5`}>
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="min-w-0 flex-1 break-words text-[15px] font-semibold text-white">{exam.name}</h3>
                    <span className="shrink-0 rounded-full border border-white/[0.08] bg-white/[0.03] px-2.5 py-0.5 text-[11px] font-medium text-[#A1A1AA]">
                      {exam.bank}
                    </span>
                    <span className="flex shrink-0 items-center gap-1 text-xs tabular-nums text-[#71717A]">
                      <CalendarDays size={12} aria-hidden /> {fmtDate(exam.date)}
                    </span>
                  </div>

                  <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
                    <div>
                      <p className="flex items-baseline justify-between text-xs text-[#71717A]">
                        <span>Objetiva</span>
                        <span className="tabular-nums">
                          <strong className="text-sm font-semibold text-white">
                            {fmtScore(exam.objectiveScore)}
                          </strong>{" "}
                          de {fmtScore(exam.objectiveMax)}
                          {objective !== null && (
                            <span className="ml-1.5 font-semibold" style={{ color: meta.accent }}>
                              {fmtScore(objective)}%
                            </span>
                          )}
                        </span>
                      </p>
                      <div
                        className="mt-2 h-1 overflow-hidden rounded-full bg-white/[0.06]"
                        role="img"
                        aria-label={`Objetiva: ${fmtScore(exam.objectiveScore)} de ${fmtScore(exam.objectiveMax)}${objective !== null ? `, ${fmtScore(objective)} por cento` : ""}`}
                      >
                        <div
                          className="progress-fill h-full rounded-full"
                          style={{
                            width: `${Math.min(100, Math.max(0, objective ?? 0))}%`,
                            background: meta.color,
                          }}
                        />
                      </div>
                    </div>
                    <div>
                      <p className="flex items-baseline justify-between text-xs text-[#71717A]">
                        <span>Redação / Discursiva</span>
                        {exam.essayScore !== null && exam.essayMax !== null ? (
                          <span className="tabular-nums">
                            <strong className="text-sm font-semibold" style={{ color: meta.accent }}>
                              {fmtScore(exam.essayScore)}
                            </strong>{" "}
                            de {fmtScore(exam.essayMax)}
                            {essay !== null && <span className="ml-1.5 font-semibold text-white">{fmtScore(essay)}%</span>}
                          </span>
                        ) : (
                          <span>sem nota</span>
                        )}
                      </p>
                      <div
                        className="mt-2 h-1 overflow-hidden rounded-full bg-white/[0.06]"
                        role="img"
                        aria-label={
                          exam.essayScore !== null && exam.essayMax !== null
                            ? `Discursiva: ${fmtScore(exam.essayScore)} de ${fmtScore(exam.essayMax)}${essay !== null ? `, ${fmtScore(essay)} por cento` : ""}`
                            : "Discursiva sem nota registrada"
                        }
                      >
                        <div
                          className="progress-fill h-full rounded-full bg-[#FAFAFA]"
                          style={{ width: `${Math.min(100, Math.max(0, essay ?? 0))}%` }}
                        />
                      </div>
                    </div>
                  </div>

                  {(exam.durationMinutes > 0 || exam.notes) && (
                    <p className="mt-3.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs leading-relaxed text-[#71717A]">
                      {exam.durationMinutes > 0 && (
                        <span className="flex shrink-0 items-center gap-1 tabular-nums">
                          <Clock3 size={12} aria-hidden /> {fmtMinutes(exam.durationMinutes)}
                        </span>
                      )}
                      {exam.notes && <span className="min-w-0">{exam.notes}</span>}
                    </p>
                  )}

                  <div className="mt-4 flex items-center gap-2 border-t border-white/[0.06] pt-3.5">
                    <button
                      type="button"
                      onClick={() => setViewing(exam)}
                      className="flex items-center gap-1.5 rounded-full border border-white/[0.1] bg-white/[0.03] px-4 py-1.5 text-sm font-medium text-white transition hover:bg-white/[0.06]"
                    >
                      <Eye size={14} aria-hidden /> Visualizar
                    </button>
                    {confirming ? (
                      <span className="ml-auto flex flex-wrap items-center justify-end gap-2">
                        <span className="text-xs text-[#A1A1AA]">Excluir este simulado?</span>
                        <button
                          type="button"
                          disabled={remove.isPending}
                          onClick={() => remove.mutate(exam.id)}
                          className="rounded-full border border-red-500/40 bg-red-500/10 px-3.5 py-1.5 text-sm font-semibold text-red-300 transition hover:bg-red-500/20 disabled:opacity-50"
                        >
                          {remove.isPending ? "Excluindo…" : "Excluir"}
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="rounded-full border border-white/[0.1] px-3.5 py-1.5 text-sm font-medium text-[#A1A1AA] transition hover:text-white"
                        >
                          Cancelar
                        </button>
                      </span>
                    ) : (
                      <button
                        type="button"
                        aria-label={`Excluir simulado ${exam.name}`}
                        onClick={() => setConfirmDeleteId(exam.id)}
                        className="ml-auto flex h-9 w-9 items-center justify-center rounded-lg text-[#71717A] transition hover:bg-white/[0.05] hover:text-red-400"
                      >
                        <Trash2 size={15} aria-hidden />
                      </button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {formOpen && (
        <MockExamFormModal
          profile={profile}
          editing={editing}
          onClose={() => setFormOpen(false)}
          onSaved={(savedLocally) => {
            setFormOpen(false);
            setNotice(
              savedLocally
                ? "Simulado salvo neste aparelho (preview sem acesso ao Supabase ou tabela mock_exams ainda não criada)."
                : editing
                  ? "Simulado atualizado."
                  : "Simulado registrado. Boa evolução!",
            );
            invalidate();
          }}
        />
      )}
      {viewing && (
        <MockExamDetailModal
          exam={viewing}
          profile={profile}
          onClose={() => setViewing(null)}
          onEdit={() => openEdit(viewing)}
          onDelete={() => {
            setViewing(null);
            setConfirmDeleteId(viewing.id);
          }}
        />
      )}
    </div>
  );
}

/** Linha minimalista em SVG: objetiva na cor do perfil, discursiva em branco. */
function EvolutionChart({ exams, color, accent }: { exams: MockExam[]; color: string; accent: string }) {
  const width = 640;
  const height = 220;
  const pad = { top: 18, right: 16, bottom: 30, left: 36 };
  const innerW = width - pad.left - pad.right;
  const innerH = height - pad.top - pad.bottom;
  const x = (i: number) => pad.left + (exams.length === 1 ? innerW / 2 : (i / (exams.length - 1)) * innerW);
  const y = (pctValue: number) => pad.top + innerH - (Math.min(100, Math.max(0, pctValue)) / 100) * innerH;

  const series = (pick: (exam: MockExam) => number | null) =>
    exams
      .map((exam, i) => {
        const value = pick(exam);
        return value === null ? null : { exam, i, value };
      })
      .filter((p): p is { exam: MockExam; i: number; value: number } => p !== null);

  const objectivePoints = series((e) => scorePct(e.objectiveScore, e.objectiveMax));
  const essayPoints = series((e) => scorePct(e.essayScore, e.essayMax));
  const line = (points: typeof objectivePoints) =>
    points.map((p) => `${x(p.i).toFixed(1)},${y(p.value).toFixed(1)}`).join(" ");

  return (
    <div className="mt-4">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="h-auto w-full"
        role="img"
        aria-label={`Gráfico de evolução com ${exams.length} ${exams.length === 1 ? "simulado" : "simulados"}: objetiva em percentual e discursiva em percentual ao longo do tempo.`}
      >
        {[0, 25, 50, 75, 100].map((grid) => (
          <g key={grid}>
            <line
              x1={pad.left}
              x2={width - pad.right}
              y1={y(grid)}
              y2={y(grid)}
              stroke="rgba(255,255,255,0.05)"
              strokeDasharray="3 4"
            />
            <text x={pad.left - 8} y={y(grid) + 3} textAnchor="end" fontSize="10" fill="#52525B">
              {grid}
            </text>
          </g>
        ))}

        {essayPoints.length > 1 && (
          <polyline points={line(essayPoints)} fill="none" stroke="#FAFAFA" strokeWidth="1.8" strokeLinejoin="round" strokeLinecap="round" opacity="0.85" />
        )}
        {objectivePoints.length > 1 && (
          <polyline points={line(objectivePoints)} fill="none" stroke={color} strokeWidth="2.2" strokeLinejoin="round" strokeLinecap="round" />
        )}

        {essayPoints.map((p) => (
          <circle key={`essay-${p.exam.id}`} cx={x(p.i)} cy={y(p.value)} r="3.5" fill="#09090B" stroke="#FAFAFA" strokeWidth="1.8">
            <title>{`${p.exam.name} · ${fmtDate(p.exam.date)} · Discursiva ${fmtScore(p.exam.essayScore ?? 0)} de ${fmtScore(p.exam.essayMax ?? 0)} (${fmtScore(p.value)}%)`}</title>
          </circle>
        ))}
        {objectivePoints.map((p) => (
          <circle key={`obj-${p.exam.id}`} cx={x(p.i)} cy={y(p.value)} r="4" fill={color} stroke="#09090B" strokeWidth="1.5">
            <title>{`${p.exam.name} · ${fmtDate(p.exam.date)} · Objetiva ${fmtScore(p.exam.objectiveScore)} de ${fmtScore(p.exam.objectiveMax)} (${fmtScore(p.value)}%)`}</title>
          </circle>
        ))}

        {exams.map((exam, i) =>
          exams.length <= 8 || i === 0 || i === exams.length - 1 || i % Math.ceil(exams.length / 6) === 0 ? (
            <text key={`label-${exam.id}`} x={x(i)} y={height - 8} textAnchor="middle" fontSize="10" fill="#71717A">
              {fmtDateShort(exam.date)}
            </text>
          ) : null,
        )}
      </svg>
      {exams.length === 1 && (
        <p className="mt-1 text-center text-xs text-[#71717A]">
          Com o próximo simulado, a linha de evolução aparece aqui.
          {objectivePoints[0] && (
            <>
              {" "}
              Objetiva atual:{" "}
              <strong className="tabular-nums" style={{ color: accent }}>
                {fmtScore(objectivePoints[0].value)}%
              </strong>
              .
            </>
          )}
        </p>
      )}
    </div>
  );
}

function MockExamFormModal({
  profile,
  editing,
  onClose,
  onSaved,
}: {
  profile: Profile;
  editing: MockExam | null;
  onClose: () => void;
  onSaved: (savedLocally: boolean) => void;
}) {
  const meta = PROFILES[profile];
  const [name, setName] = useState(editing?.name ?? "");
  const [bank, setBank] = useState<string>(editing?.bank ?? "Cebraspe");
  const [date, setDate] = useState(editing?.date ?? new Date().toISOString().slice(0, 10));
  const [objectiveScore, setObjectiveScore] = useState(editing ? String(editing.objectiveScore).replace(".", ",") : "");
  const [objectiveMax, setObjectiveMax] = useState(editing ? String(editing.objectiveMax) : "100");
  const [essayScore, setEssayScore] = useState(
    editing?.essayScore !== null && editing?.essayScore !== undefined
      ? String(editing.essayScore).replace(".", ",")
      : "",
  );
  const [essayMax, setEssayMax] = useState(
    editing?.essayMax !== null && editing?.essayMax !== undefined ? String(editing.essayMax).replace(".", ",") : "",
  );
  const [hours, setHours] = useState(editing ? String(Math.floor(editing.durationMinutes / 60)) : "");
  const [minutes, setMinutes] = useState(editing ? String(editing.durationMinutes % 60) : "");
  const [notes, setNotes] = useState(editing?.notes ?? "");
  const [error, setError] = useState("");

  const objectivePct = scorePct(parseDecimal(objectiveScore), parseDecimal(objectiveMax));
  const essayPct = scorePct(parseDecimal(essayScore), parseDecimal(essayMax));

  const save = useMutation({
    mutationFn: async () => {
      const payload = {
        profile,
        name: name.trim(),
        bank,
        date,
        objectiveScore: parseDecimal(objectiveScore) ?? 0,
        objectiveMax: parseDecimal(objectiveMax) ?? 0,
        essayScore: essayScore.trim() === "" ? null : parseDecimal(essayScore),
        essayMax: essayMax.trim() === "" ? null : parseDecimal(essayMax),
        durationMinutes: (parseDecimal(hours) ?? 0) * 60 + (parseDecimal(minutes) ?? 0),
        notes: notes.trim(),
      };
      return editing ? api.updateMockExam({ id: editing.id, ...payload }) : api.addMockExam(payload);
    },
    onSuccess: (result) => onSaved(result.savedLocally),
    onError: (err) =>
      setError(
        err instanceof Error && err.message
          ? `Não consegui salvar agora. ${err.message}`
          : "Não consegui salvar agora. Verifique a conexão e tente de novo.",
      ),
  });

  const submit = () => {
    const objScore = parseDecimal(objectiveScore);
    const objMax = parseDecimal(objectiveMax);
    const essScore = essayScore.trim() === "" ? null : parseDecimal(essayScore);
    const essMax = essayMax.trim() === "" ? null : parseDecimal(essayMax);
    if (!name.trim()) return setError("Dê um nome ao simulado, por exemplo “Simulado TRT-8 #01”.");
    if (!date) return setError("Informe a data da realização.");
    if (objScore === null || objMax === null || objMax <= 0)
      return setError("Informe a pontuação obtida e a pontuação máxima da prova objetiva.");
    if (objScore < 0 || objScore > objMax)
      return setError("A pontuação obtida não pode passar da pontuação máxima da objetiva.");
    if ((essayScore.trim() === "") !== (essayMax.trim() === ""))
      return setError("Na discursiva, preencha a nota obtida e a nota máxima — ou deixe as duas em branco.");
    if (essScore !== null && essMax !== null && (essMax <= 0 || essScore < 0 || essScore > essMax))
      return setError("A nota da discursiva precisa estar entre zero e a nota máxima.");
    const totalMinutes = (parseDecimal(hours) ?? 0) * 60 + (parseDecimal(minutes) ?? 0);
    if (totalMinutes < 0 || totalMinutes > 24 * 60)
      return setError("Confira o tempo total gasto (horas e minutos).");
    setError("");
    save.mutate();
  };

  const inputClass = "!rounded-xl !border-white/[0.06] !bg-black/30 tabular-nums";
  const labelClass = "mb-1.5 block text-xs font-medium text-[#71717A]";

  return createPortal(
    <div
      className="fixed inset-0 z-[60] flex items-end justify-center bg-black/70 p-3 backdrop-blur-sm sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={editing ? "Editar simulado" : "Registrar novo simulado"}
      onClick={onClose}
    >
      <div
        className="rise max-h-[85dvh] w-full max-w-lg overflow-y-auto overscroll-contain rounded-3xl border border-white/[0.1] bg-[#111116]/90 shadow-2xl shadow-black/60 backdrop-blur-xl md:max-h-[92dvh]"
        style={{ "--profile": meta.color } as CSSProperties}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 px-5 pt-5 sm:px-6">
          <div>
            <h2 className="text-lg font-semibold tracking-tight text-white">
              {editing ? "Editar Simulado" : "Novo Simulado"}
            </h2>
            <p className="mt-0.5 text-sm text-[#71717A]">Objetiva, discursiva e o que aprendeu com ele.</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar formulário de simulado"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[#71717A] transition hover:bg-white/[0.06] hover:text-white"
          >
            <X size={18} aria-hidden />
          </button>
        </div>

        <form
          className="space-y-5 px-5 pb-6 pt-5 sm:px-6"
          onSubmit={(e) => {
            e.preventDefault();
            submit();
          }}
        >
          <label className="block">
            <span className={labelClass}>Nome / identificação do simulado</span>
            <input
              aria-label="Nome ou identificação do simulado"
              placeholder="Ex.: Simulado TRT-8 #01"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className={inputClass}
            />
          </label>

          <div>
            <span className={labelClass}>Banca</span>
            <div className="flex flex-wrap gap-1.5" role="group" aria-label="Banca do simulado">
              {EXAM_BANKS.map((option) => {
                const active = bank === option;
                return (
                  <button
                    key={option}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setBank(option)}
                    className="rounded-full border px-3.5 py-2 text-[13px] font-semibold transition hover:text-white"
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
                    {option}
                  </button>
                );
              })}
            </div>
          </div>

          <label className="block">
            <span className={labelClass}>Data da realização</span>
            <input
              type="date"
              aria-label="Data da realização do simulado"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className={inputClass}
            />
          </label>

          <fieldset>
            <legend className="text-xs font-medium text-[#71717A]">
              Prova objetiva
              {objectivePct !== null && (
                <span className="ml-2 font-semibold tabular-nums" style={{ color: meta.accent }}>
                  = {fmtScore(objectivePct)}%
                </span>
              )}
            </legend>
            <div className="mt-1.5 grid grid-cols-2 gap-3">
              <label className="block">
                <span className={labelClass}>Pontuação obtida</span>
                <input
                  aria-label="Pontuação obtida na prova objetiva"
                  inputMode="decimal"
                  placeholder="72"
                  value={objectiveScore}
                  onChange={(e) => setObjectiveScore(e.target.value)}
                  className={inputClass}
                />
              </label>
              <label className="block">
                <span className={labelClass}>Pontuação máxima</span>
                <input
                  aria-label="Pontuação máxima da prova objetiva"
                  inputMode="decimal"
                  placeholder="100"
                  value={objectiveMax}
                  onChange={(e) => setObjectiveMax(e.target.value)}
                  className={inputClass}
                />
              </label>
            </div>
          </fieldset>

          <fieldset>
            <legend className="text-xs font-medium text-[#71717A]">
              Redação / discursiva <span className="text-[#52525B]">(opcional)</span>
              {essayPct !== null && (
                <span className="ml-2 font-semibold tabular-nums text-white">= {fmtScore(essayPct)}%</span>
              )}
            </legend>
            <div className="mt-1.5 grid grid-cols-2 gap-3">
              <label className="block">
                <span className={labelClass}>Nota obtida</span>
                <input
                  aria-label="Nota obtida na redação ou discursiva"
                  inputMode="decimal"
                  placeholder="8,5"
                  value={essayScore}
                  onChange={(e) => setEssayScore(e.target.value)}
                  className={inputClass}
                />
              </label>
              <label className="block">
                <span className={labelClass}>Nota máxima</span>
                <input
                  aria-label="Nota máxima da redação ou discursiva"
                  inputMode="decimal"
                  placeholder="10"
                  value={essayMax}
                  onChange={(e) => setEssayMax(e.target.value)}
                  className={inputClass}
                />
              </label>
            </div>
          </fieldset>

          <fieldset>
            <legend className="text-xs font-medium text-[#71717A]">Tempo total gasto</legend>
            <div className="mt-1.5 grid grid-cols-2 gap-3">
              <label className="block">
                <span className={labelClass}>Horas</span>
                <input
                  aria-label="Horas gastas no simulado"
                  inputMode="numeric"
                  placeholder="3"
                  value={hours}
                  onChange={(e) => setHours(e.target.value)}
                  className={inputClass}
                />
              </label>
              <label className="block">
                <span className={labelClass}>Minutos</span>
                <input
                  aria-label="Minutos gastos no simulado"
                  inputMode="numeric"
                  placeholder="30"
                  value={minutes}
                  onChange={(e) => setMinutes(e.target.value)}
                  className={inputClass}
                />
              </label>
            </div>
          </fieldset>

          <label className="block">
            <span className={labelClass}>Observações estratégicas</span>
            <textarea
              aria-label="Observações estratégicas do simulado"
              rows={3}
              placeholder="Ex.: Gerenciar melhor o tempo de rascunho da redação…"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className={`${inputClass} leading-relaxed placeholder:text-[#52525B]`}
            />
          </label>

          {error && (
            <p role="alert" className="rounded-2xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm leading-relaxed">
              {error}
            </p>
          )}

          <div className="flex gap-2 pb-safe">
            <button
              type="button"
              onClick={onClose}
              className="rounded-full border border-white/[0.1] bg-white/[0.03] px-5 py-3 text-sm font-semibold text-[#A1A1AA] transition hover:bg-white/[0.06] hover:text-white"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={save.isPending}
              className="btn-profile flex flex-1 items-center justify-center gap-2 rounded-full py-3 text-base font-semibold disabled:opacity-50"
            >
              {save.isPending ? (
                <>
                  <Loader2 size={18} aria-hidden className="animate-spin" /> Salvando…
                </>
              ) : editing ? (
                "Salvar alterações"
              ) : (
                "Registrar Simulado"
              )}
            </button>
          </div>
        </form>
      </div>
    </div>,
    document.body,
  );
}

function MockExamDetailModal({
  exam,
  profile,
  onClose,
  onEdit,
  onDelete,
}: {
  exam: MockExam;
  profile: Profile;
  onClose: () => void;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const meta = PROFILES[profile];
  const objective = scorePct(exam.objectiveScore, exam.objectiveMax);
  const essay = scorePct(exam.essayScore, exam.essayMax);
  const rows: Array<[string, string]> = [
    ["Banca", exam.bank],
    ["Data da realização", fmtDate(exam.date)],
    [
      "Prova objetiva",
      `${fmtScore(exam.objectiveScore)} de ${fmtScore(exam.objectiveMax)}${objective !== null ? ` · ${fmtScore(objective)}%` : ""}`,
    ],
    [
      "Redação / discursiva",
      exam.essayScore !== null && exam.essayMax !== null
        ? `${fmtScore(exam.essayScore)} de ${fmtScore(exam.essayMax)}${essay !== null ? ` · ${fmtScore(essay)}%` : ""}`
        : "Sem nota registrada",
    ],
    ["Tempo total gasto", exam.durationMinutes > 0 ? fmtMinutes(exam.durationMinutes) : "Não registrado"],
  ];

  return createPortal(
    <div
      className="fixed inset-0 z-[60] flex items-end justify-center bg-black/70 p-3 backdrop-blur-sm sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={`Detalhes do simulado ${exam.name}`}
      onClick={onClose}
    >
      <div
        className="rise max-h-[85dvh] w-full max-w-lg overflow-y-auto overscroll-contain rounded-3xl border border-white/[0.1] bg-[#111116]/90 shadow-2xl shadow-black/60 backdrop-blur-xl md:max-h-[92dvh]"
        style={{ "--profile": meta.color } as CSSProperties}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 px-5 pt-5 sm:px-6">
          <div className="min-w-0">
            <h2 className="truncate text-lg font-semibold tracking-tight text-white">{exam.name}</h2>
            <p className="mt-0.5 text-sm tabular-nums text-[#71717A]">
              {exam.bank} · {fmtDate(exam.date)}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar detalhes do simulado"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[#71717A] transition hover:bg-white/[0.06] hover:text-white"
          >
            <X size={18} aria-hidden />
          </button>
        </div>

        <dl className="space-y-3 px-5 py-5 sm:px-6">
          {rows.map(([label, value]) => (
            <div key={label} className="flex items-baseline justify-between gap-4">
              <dt className="text-sm text-[#71717A]">{label}</dt>
              <dd className="text-right text-sm font-medium tabular-nums text-white">{value}</dd>
            </div>
          ))}
          {exam.notes && (
            <div className="border-t border-white/[0.06] pt-3">
              <dt className="text-sm text-[#71717A]">Observações estratégicas</dt>
              <dd className="mt-1 text-sm leading-relaxed text-[#E4E4E7]">{exam.notes}</dd>
            </div>
          )}
        </dl>

        <div className="flex gap-2 border-t border-white/[0.06] px-5 py-4 pb-safe sm:px-6">
          <button
            type="button"
            onClick={onDelete}
            className="flex items-center gap-1.5 rounded-full border border-white/[0.1] bg-white/[0.03] px-4 py-2.5 text-sm font-medium text-[#A1A1AA] transition hover:border-red-500/40 hover:text-red-300"
          >
            <Trash2 size={14} aria-hidden /> Excluir
          </button>
          <button
            type="button"
            onClick={onEdit}
            className="btn-profile flex-1 rounded-full py-2.5 text-sm font-semibold"
          >
            Editar simulado
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
