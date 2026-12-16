import { useState, type FormEvent } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Flame, Trash2 } from "lucide-react";
import { PROFILES } from "../../lib/profiles";
import { api } from "../../services/api";
import type { Profile, State } from "../../types";
import { countdownLabel, dayKey, daysUntilExam, fmtHours, fmtMinutes, pct, relativeTime } from "../../utils/format";
import { editalProgress, sessionsOf, streakDays, weekMinutes } from "../../utils/stats";
import { PartnerLiveBanner } from "../layout/LivePresence";
import { SURFACE, ThinBar } from "./shared";

export function DuoProgress({ state, profile }: { state: State; profile: Profile }) {
  const queryClient = useQueryClient();
  const [goalInput, setGoalInput] = useState("");
  const [goalError, setGoalError] = useState("");
  const [cheered, setCheered] = useState<ReadonlySet<string>>(new Set());

  const goalMin = state.weeklyGoalHours * 60;
  const minutes = {
    nathaly: weekMinutes(state, "nathaly"),
    camille: weekMinutes(state, "camille"),
  };
  const jointMin = minutes.nathaly + minutes.camille;
  const jointPct = pct(jointMin, goalMin);

  const setGoal = useMutation({
    mutationFn: (hours: number) => api.setWeeklyGoal({ hours }),
    onSuccess: () => {
      setGoalInput("");
      setGoalError("");
    },
    onError: () => setGoalError("Não consegui salvar a meta. Tente de novo."),
    onSettled: () => queryClient.invalidateQueries({ queryKey: ["state"] }),
  });
  const cheer = useMutation({
    mutationFn: (sessionId: string) => api.cheerSession({ sessionId }),
    onMutate: (sessionId) =>
      setCheered((prev) => {
        const next = new Set(prev);
        next.add(sessionId);
        return next;
      }),
    onSettled: () => queryClient.invalidateQueries({ queryKey: ["state"] }),
  });
  const deleteSession = useMutation({
    mutationFn: (sessionId: string) => api.deleteSession({ sessionId }),
    onSettled: () => queryClient.invalidateQueries({ queryKey: ["state"] }),
  });

  const submitGoal = (e: FormEvent) => {
    e.preventDefault();
    const hours = Number(goalInput);
    if (!Number.isInteger(hours) || hours < 1 || hours > 200) {
      setGoalError("Digite uma meta entre 1 e 200 horas.");
      return;
    }
    setGoal.mutate(hours);
  };

  const compare = (Object.keys(PROFILES) as Profile[]).map((p) => {
    const sessions = sessionsOf(state, p);
    return {
      profile: p,
      meta: PROFILES[p],
      week: fmtHours(minutes[p]),
      streak: streakDays(state, p),
      questions: sessions.reduce((a, s) => a + s.questions, 0),
      edital: editalProgress(state, p),
    };
  });

  const days = Array.from({ length: 7 }, (_, i) => {
    const d = new Date();
    d.setDate(d.getDate() - (6 - i));
    const key = dayKey(d);
    const minutesFor = (p: Profile) =>
      state.sessions
        .filter((s) => s.profile === p && dayKey(new Date(s.createdAt)) === key)
        .reduce((a, s) => a + s.minutes, 0);
    const weekday = d.toLocaleDateString("pt-BR", { weekday: "short" }).replace(".", "");
    return {
      label: i === 6 ? "Hoje" : weekday.charAt(0).toUpperCase() + weekday.slice(1),
      dateLabel: d.toLocaleDateString("pt-BR", { weekday: "long", day: "2-digit", month: "short" }),
      nathaly: minutesFor("nathaly"),
      camille: minutesFor("camille"),
      isToday: i === 6,
    };
  });
  const maxDay = Math.max(60, ...days.map((d) => Math.max(d.nathaly, d.camille)));

  const feed = state.sessions.slice(0, 14);

  return (
    <div className="space-y-8 md:space-y-10">
      <header>
        <h1 className="text-2xl font-semibold tracking-tight text-[#FAFAFA]">Nós Duas</h1>
        <p className="mt-1 text-sm text-[#71717A]">O progresso de vocês, juntas.</p>
      </header>

      <PartnerLiveBanner />

      <section aria-label="Meta semanal da dupla" className={`${SURFACE} p-6`}>
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-base font-semibold text-[#FAFAFA]">Meta Semanal da Dupla</h2>
          <p className="text-sm tabular-nums text-[#71717A]">
            <span className="text-base font-semibold text-[#FAFAFA]">{fmtHours(jointMin)}</span> de{" "}
            {state.weeklyGoalHours}h · {jointPct}%
          </p>
        </div>

        <div
          className="mt-5 flex h-3 overflow-hidden rounded-full bg-white/[0.08]"
          role="progressbar"
          aria-label={`Meta semanal da dupla: ${jointPct}% — Nathaly ${fmtHours(minutes.nathaly)}, Camille ${fmtHours(minutes.camille)}`}
          aria-valuenow={Math.min(100, jointPct)}
          aria-valuemin={0}
          aria-valuemax={100}
        >
          {(Object.keys(PROFILES) as Profile[]).map((p) => (
            <div
              key={p}
              className="progress-fill h-full"
              style={{
                width: `${Math.min(100, pct(minutes[p], goalMin))}%`,
                background: PROFILES[p].color,
              }}
            />
          ))}
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-x-6 gap-y-2 text-sm tabular-nums text-[#71717A]">
          {(Object.keys(PROFILES) as Profile[]).map((p) => (
            <span key={p} className="flex items-center gap-2">
              <span className="h-2 w-2 rounded-full" style={{ background: PROFILES[p].color }} aria-hidden />
              {PROFILES[p].name} · {fmtHours(minutes[p])}
            </span>
          ))}
        </div>

        <form onSubmit={submitGoal} className="mt-6 flex flex-wrap items-center gap-2">
          <label htmlFor="meta-dupla" className="text-sm text-[#71717A]">
            Editar meta (h)
          </label>
          <input
            id="meta-dupla"
            type="number"
            min={1} max={200} step={1} required
            placeholder={String(state.weeklyGoalHours)}
            value={goalInput}
            onChange={(e) => setGoalInput(e.target.value)}
            className="!w-24"
          />
          <button
            type="submit"
            disabled={setGoal.isPending}
            className="rounded-[10px] border border-white/10 px-4 py-2 text-sm font-medium text-[#FAFAFA] transition hover:bg-white/[0.05] disabled:opacity-50"
          >
            Salvar
          </button>
          {goalError && (
            <p role="alert" className="w-full text-sm text-red-400">
              {goalError}
            </p>
          )}
        </form>
      </section>

      <section aria-label="Comparativo da dupla" className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {compare.map((c) => (
          <article key={c.profile} className={`${SURFACE} p-6`}>
            <h2 className="flex items-center gap-2.5 text-base font-semibold text-[#FAFAFA]">
              <span className="h-2.5 w-2.5 rounded-full" style={{ background: c.meta.color }} aria-hidden />
              {c.meta.name}
            </h2>
            {(() => {
              const countdown = state.examCountdowns?.[c.profile];
              const days = daysUntilExam(countdown?.examDate);
              if (days === null) {
                return <p className="mt-1.5 text-xs text-[#71717A]">Data da prova ainda não definida</p>;
              }
              const urgent = days >= 0 && days < 30;
              return (
                <p className="mt-1.5 truncate text-xs tabular-nums text-[#71717A]">
                  {countdown?.targetExam ? `${countdown.targetExam} • ` : ""}
                  <span
                    className="font-semibold"
                    style={
                      urgent
                        ? { color: c.meta.accent, textShadow: `0 0 12px ${c.meta.glow}` }
                        : { color: "#A1A1AA" }
                    }
                  >
                    {countdownLabel(days)}
                  </span>
                </p>
              );
            })()}
            <dl className="mt-5 space-y-3.5 text-sm">
              {[
                ["Horas na semana", c.week],
                ["Dias seguidos", `${c.streak} ${c.streak === 1 ? "dia" : "dias"}`],
                ["Questões resolvidas", c.questions.toLocaleString("pt-BR")],
                ["Edital concluído", `${c.edital}%`],
              ].map(([label, value]) => (
                <div key={label} className="flex items-baseline justify-between gap-4">
                  <dt className="text-[#71717A]">{label}</dt>
                  <dd className="font-semibold tabular-nums text-[#FAFAFA]">{value}</dd>
                </div>
              ))}
            </dl>
            <div className="mt-5">
              <ThinBar value={c.edital} color={c.meta.color} label={`Edital de ${c.meta.name}: ${c.edital}%`} />
            </div>
          </article>
        ))}
      </section>

      <section aria-label="Ritmo dos últimos 7 dias" className={`${SURFACE} p-6`}>
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-base font-semibold text-[#FAFAFA]">Ritmo · 7 dias</h2>
          <div className="flex gap-5 text-xs tabular-nums text-[#71717A]">
            {(Object.keys(PROFILES) as Profile[]).map((p) => (
              <span key={p} className="flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-sm" style={{ background: PROFILES[p].color }} aria-hidden />
                {PROFILES[p].name}
              </span>
            ))}
          </div>
        </div>

        <div className="mt-8 flex gap-1 sm:gap-2">
          {days.map((d, i) => (
            <div
              key={i}
              tabIndex={0}
              role="img"
              aria-label={`${d.isToday ? "Hoje" : d.dateLabel}: Nathaly ${fmtMinutes(d.nathaly)}, Camille ${fmtMinutes(d.camille)}`}
              className="group relative flex flex-1 flex-col items-center gap-2.5 rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-white/40"
            >
              <div
                aria-hidden
                className={`pointer-events-none absolute -top-2 z-20 w-36 -translate-y-full rounded-xl border border-white/10 bg-[#17171b] p-3 opacity-0 transition-opacity duration-200 group-hover:opacity-100 group-focus-within:opacity-100 ${
                  i === 0 ? "left-0" : i === days.length - 1 ? "right-0" : "left-1/2 -translate-x-1/2"
                }`}
              >
                <p className="text-[11px] text-[#71717A]">{d.isToday ? `Hoje · ${d.dateLabel}` : d.dateLabel}</p>
                {(["nathaly", "camille"] as Profile[]).map((p) => (
                  <p key={p} className="mt-1.5 flex items-center justify-between text-xs tabular-nums text-[#FAFAFA]">
                    <span className="flex items-center gap-1.5">
                      <span className="h-2 w-2 rounded-sm" style={{ background: PROFILES[p].color }} />
                      {PROFILES[p].name}
                    </span>
                    <strong>{fmtMinutes(d[p])}</strong>
                  </p>
                ))}
              </div>

              <div className="flex h-36 w-full items-end justify-center gap-1 border-b border-white/[0.08] sm:gap-1.5">
                {(["nathaly", "camille"] as Profile[]).map((p) => (
                  <div
                    key={p}
                    className="bar-anim w-3 rounded-t sm:w-4"
                    style={{
                      height: `${d[p] > 0 ? Math.max(3, (d[p] / maxDay) * 100) : 0}%`,
                      background: PROFILES[p].color,
                      animationDelay: `${i * 50 + (p === "camille" ? 30 : 0)}ms`,
                    }}
                  />
                ))}
              </div>
              <span className={`text-[11px] ${d.isToday ? "font-semibold text-[#FAFAFA]" : "text-[#71717A]"}`}>
                {d.label}
              </span>
            </div>
          ))}
        </div>
      </section>

      <section aria-label="Mural de atividades da dupla" className={`${SURFACE} p-6`}>
        <h2 className="text-base font-semibold text-[#FAFAFA]">Mural de Atividades</h2>
        {feed.length === 0 ? (
          <p className="mt-4 text-sm text-[#71717A]">Nenhuma sessão registrada ainda.</p>
        ) : (
          <ol className="mt-2 divide-y divide-white/[0.06]">
            {feed.map((s) => {
              const who = PROFILES[s.profile];
              const isCheered = cheered.has(s.id);
              const cheerCount = s.cheers + (cheer.isPending && cheer.variables === s.id ? 1 : 0);
              return (
                <li key={s.id} className="flex items-center gap-3.5 py-4">
                  <span
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border text-sm font-semibold"
                    style={{ borderColor: who.color, color: who.accent }}
                    aria-hidden
                  >
                    {who.initial}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm text-[#FAFAFA]">
                      <strong className="font-semibold">{who.name}</strong>
                      <span className="text-[#71717A]"> · {s.subjectName}</span>
                    </p>
                    <p className="mt-0.5 text-xs tabular-nums text-[#71717A]">
                      {[
                        s.minutes > 0 ? fmtMinutes(s.minutes) : null,
                        s.questions > 0 ? `${s.correct}/${s.questions} · ${pct(s.correct, s.questions)}%` : null,
                        relativeTime(s.createdAt),
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </p>
                  </div>
                  <button
                    type="button"
                    aria-label={`Apoiar o estudo de ${who.name} em ${s.subjectName}`}
                    onClick={() => cheer.mutate(s.id)}
                    className="flex min-h-9 shrink-0 items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold tabular-nums transition"
                    style={
                      cheerCount > 0 || isCheered
                        ? { borderColor: who.color, color: who.accent }
                        : { borderColor: "rgba(255,255,255,0.1)", color: "#71717A" }
                    }
                  >
                    <Flame size={14} className={isCheered ? "flame-pop" : undefined} fill={cheerCount > 0 ? "currentColor" : "none"} />
                    {cheerCount > 0 ? cheerCount : "Apoiar"}
                  </button>
                  {s.profile === profile && (
                    <button
                      type="button"
                      aria-label={`Excluir meu registro em ${s.subjectName}`}
                      onClick={() => deleteSession.mutate(s.id)}
                      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[#71717A] transition hover:text-red-400"
                    >
                      <Trash2 size={15} />
                    </button>
                  )}
                </li>
              );
            })}
          </ol>
        )}
      </section>
    </div>
  );
}

