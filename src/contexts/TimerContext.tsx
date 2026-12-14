import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { RealtimeChannel } from "@supabase/supabase-js";
import { PROFILES } from "../lib/profiles";
import { supabase } from "../lib/supabase";
import { api } from "../services/api";
import type { Profile, State, Subject, Topic } from "../types";
import { ambientAudio, type AmbientSound } from "../utils/ambientAudio";
import { fmtMinutes } from "../utils/format";

/**
 * Cronômetro global persistente.
 *
 * O estado vive neste provider, montado no topo do App (acima das abas e da
 * Home), então trocar de aba nunca pausa nem zera a contagem. Ele também é
 * salvo no aparelho (por perfil): se a página recarregar com o cronômetro
 * rodando, o tempo decorrido é recuperado pelo relógio.
 */

export const FOCUS_SECONDS = 50 * 60;
export const BREAK_SECONDS = 10 * 60;

export type TimerMode = "livre" | "pomodoro" | "manual";
export type TimerPhase = "foco" | "pausa";

export function fmtClock(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  const mm = String(m).padStart(2, "0");
  const ss = String(sec).padStart(2, "0");
  return h > 0 ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}

interface TimerSnapshot {
  mode: TimerMode;
  subjectId: string | null;
  topicId: string | null;
  category: string;
  running: boolean;
  focusSeconds: number;
  phase: TimerPhase;
  phaseSeconds: number;
  cycles: number;
  manualHours: string;
  manualMins: string;
  questions: string;
  correct: string;
  notes: string;
  markTheory: boolean;
  /** Som ambiente escolhido (Web Audio) e volume 0–1. */
  sound: AmbientSound;
  volume: number;
  savedAt: number;
}

const DEFAULT_SNAPSHOT: TimerSnapshot = {
  mode: "livre",
  subjectId: null,
  topicId: null,
  category: "Teoria/PDF",
  running: false,
  focusSeconds: 0,
  phase: "foco",
  phaseSeconds: 0,
  cycles: 0,
  manualHours: "",
  manualMins: "",
  questions: "",
  correct: "",
  notes: "",
  markTheory: true,
  sound: "off",
  volume: 0.5,
  savedAt: 0,
};

function storageKey(profile: Profile): string {
  return `duo-timer-v1-${profile}`;
}

/** Avança o pomodoro por `elapsed` segundos de relógio (recuperação). */
function advancePomodoro(snap: TimerSnapshot, elapsed: number): TimerSnapshot {
  let { phase, phaseSeconds, focusSeconds, cycles } = snap;
  let remaining = elapsed;
  while (remaining > 0) {
    const phaseTotal = phase === "foco" ? FOCUS_SECONDS : BREAK_SECONDS;
    const step = Math.min(remaining, phaseTotal - phaseSeconds);
    phaseSeconds += step;
    if (phase === "foco") focusSeconds += step;
    remaining -= step;
    if (phaseSeconds >= phaseTotal) {
      if (phase === "foco") cycles += 1;
      phase = phase === "foco" ? "pausa" : "foco";
      phaseSeconds = 0;
    }
  }
  return { ...snap, phase, phaseSeconds, focusSeconds, cycles };
}

function loadSnapshot(profile: Profile | null): TimerSnapshot {
  if (!profile) return DEFAULT_SNAPSHOT;
  try {
    const raw = window.localStorage.getItem(storageKey(profile));
    if (!raw) return DEFAULT_SNAPSHOT;
    const parsed = { ...DEFAULT_SNAPSHOT, ...(JSON.parse(raw) as Partial<TimerSnapshot>) };
    if (parsed.running && parsed.mode !== "manual" && parsed.savedAt > 0) {
      const elapsed = Math.floor((Date.now() - parsed.savedAt) / 1000);
      if (elapsed > 0) {
        if (parsed.mode === "livre") parsed.focusSeconds += elapsed;
        else Object.assign(parsed, advancePomodoro(parsed, elapsed));
      }
    }
    return parsed;
  } catch {
    return DEFAULT_SNAPSHOT;
  }
}

export interface TimerContextValue {
  mode: TimerMode;
  switchMode: (mode: TimerMode) => void;
  subjectId: string | null;
  setSubjectId: (id: string | null) => void;
  topicId: string | null;
  setTopicId: (id: string | null) => void;
  category: string;
  setCategory: (category: string) => void;
  running: boolean;
  toggleRunning: () => void;
  /**
   * "Focar Agora": inicia o cronômetro na hora já configurado na disciplina
   * e no tópico indicados (o widget flutuante aparece em qualquer aba).
   * Se já havia tempo contado em outro tópico, recomeça do zero para não
   * atribuir o tempo anterior à sessão nova; no mesmo tópico, só retoma.
   */
  startFocus: (args: { subjectId: string; topicId: string | null; category?: string }) => void;
  focusSeconds: number;
  phase: TimerPhase;
  phaseSeconds: number;
  cycles: number;
  minutesOverride: string | null;
  setMinutesOverride: (value: string | null) => void;
  manualHours: string;
  setManualHours: (value: string) => void;
  manualMins: string;
  setManualMins: (value: string) => void;
  questions: string;
  setQuestions: (value: string) => void;
  correct: string;
  setCorrect: (value: string) => void;
  notes: string;
  setNotes: (value: string) => void;
  markTheory: boolean;
  setMarkTheory: (value: boolean) => void;
  notice: string;
  setNotice: (value: string) => void;
  resetTimer: () => void;
  submit: () => void;
  saving: boolean;
  /** Cronômetro em andamento (rodando ou pausado com tempo) — mostra o widget. */
  isActive: boolean;
  displaySeconds: number;
  minutes: number;
  minutesValue: string;
  manualMinutes: number;
  subjects: Subject[];
  topics: Topic[];
  subject: Subject | undefined;
  topic: Topic | null;
  finishOpen: boolean;
  setFinishOpen: (open: boolean) => void;
  sound: AmbientSound;
  setSound: (sound: AmbientSound) => void;
  volume: number;
  setVolume: (volume: number) => void;
}

const TimerContext = createContext<TimerContextValue | null>(null);

export function useTimer(): TimerContextValue {
  const ctx = useContext(TimerContext);
  if (!ctx) throw new Error("useTimer precisa estar dentro de <TimerProvider>.");
  return ctx;
}

export function TimerProvider({
  profile,
  state,
  children,
}: {
  profile: Profile | null;
  state: State | undefined;
  children: ReactNode;
}) {
  const queryClient = useQueryClient();
  const [snap, setSnap] = useState<TimerSnapshot>(() => loadSnapshot(profile));
  const [minutesOverride, setMinutesOverride] = useState<string | null>(null);
  const [notice, setNotice] = useState("");
  const [finishOpen, setFinishOpen] = useState(false);
  const snapRef = useRef(snap);
  snapRef.current = snap;

  const patch = useCallback((partial: Partial<TimerSnapshot>) => {
    setSnap((prev) => ({ ...prev, ...partial }));
  }, []);

  // Persiste a cada mudança (o tick de 1s atualiza o savedAt, então uma
  // recarga recupera o tempo pelo relógio sem contar em dobro).
  useEffect(() => {
    if (!profile) return;
    try {
      window.localStorage.setItem(storageKey(profile), JSON.stringify({ ...snap, savedAt: Date.now() }));
    } catch {
      // aparelho sem localStorage: o cronômetro segue só em memória
    }
  }, [snap, profile]);

  // Tick global: roda independente da aba visível.
  useEffect(() => {
    if (!snap.running || snap.mode === "manual") return;
    const interval = window.setInterval(() => {
      setSnap((prev) => {
        if (!prev.running || prev.mode === "manual") return prev;
        if (prev.mode === "livre") return { ...prev, focusSeconds: prev.focusSeconds + 1 };
        return advancePomodoro(prev, 1);
      });
    }, 1000);
    return () => window.clearInterval(interval);
  }, [snap.running, snap.mode]);

  // Som ambiente acompanha o cronômetro: só toca rodando em fase de foco;
  // pausar, concluir, reiniciar ou entrar na pausa do pomodoro silencia.
  const soundOn =
    snap.sound !== "off" &&
    snap.running &&
    snap.mode !== "manual" &&
    !(snap.mode === "pomodoro" && snap.phase === "pausa");
  useEffect(() => {
    if (soundOn && snap.sound !== "off") ambientAudio.start(snap.sound, snap.volume);
    else ambientAudio.pause();
  }, [soundOn, snap.sound, snap.volume]);
  useEffect(() => () => ambientAudio.dispose(), []);

  const subjects = useMemo(
    () => (profile && state ? state.subjects.filter((s) => s.profile === profile) : []),
    [state, profile],
  );
  const activeSubjectId = snap.subjectId ?? subjects[0]?.id ?? null;
  const topics = useMemo(
    () => (state ? state.topics.filter((t) => t.subjectId === activeSubjectId) : []),
    [state, activeSubjectId],
  );
  const subject = subjects.find((s) => s.id === activeSubjectId);
  const topic = topics.find((t) => t.id === snap.topicId) ?? null;

  const startFocus = useCallback(
    (args: { subjectId: string; topicId: string | null; category?: string }) => {
      const current = snapRef.current;
      const sameTopic = current.subjectId === args.subjectId && current.topicId === args.topicId;
      patch({
        mode: current.mode === "manual" ? "livre" : current.mode,
        subjectId: args.subjectId,
        topicId: args.topicId,
        category: args.category ?? current.category,
        running: true,
        ...(sameTopic
          ? {}
          : { focusSeconds: 0, phaseSeconds: 0, phase: "foco" as TimerPhase, cycles: 0 }),
      });
      if (!sameTopic) setMinutesOverride(null);
      setNotice("");
    },
    [patch],
  );

  const resetTimer = useCallback(() => {
    patch({ running: false, focusSeconds: 0, phaseSeconds: 0, phase: "foco", cycles: 0 });
    setMinutesOverride(null);
  }, [patch]);

  const switchMode = useCallback(
    (next: TimerMode) => {
      if (next === snapRef.current.mode) return;
      patch({ mode: next, running: false, focusSeconds: 0, phaseSeconds: 0, phase: "foco", cycles: 0 });
      setMinutesOverride(null);
      setNotice("");
    },
    [patch],
  );

  const timerMinutes = Math.round(snap.focusSeconds / 60);
  const manualMinutes = (Number(snap.manualHours) || 0) * 60 + (Number(snap.manualMins) || 0);
  const minutesValue =
    snap.mode === "manual" ? String(manualMinutes || "") : (minutesOverride ?? String(timerMinutes || ""));
  const minutes = Math.max(0, Number(minutesValue) || 0);

  const save = useMutation({
    mutationFn: () => {
      if (!profile) throw new Error("Entre na plataforma para salvar a sessão.");
      return api.saveSession({
        profile,
        subjectName: subject?.name ?? "Estudo livre",
        topicId: topic?.id ?? null,
        topicName: topic?.name ?? "",
        category: snap.category,
        minutes,
        questions: Math.max(0, Number(snap.questions) || 0),
        correct: Math.max(0, Number(snap.correct) || 0),
        notes: snap.notes.trim(),
        source: "manual",
        markTheory: topic ? snap.markTheory : false,
      });
    },
    onSuccess: () => {
      const meta = profile ? PROFILES[profile] : null;
      setNotice(
        `Sessão salva para ${meta?.name ?? "você"}! ${fmtMinutes(minutes)} de ${subject?.name ?? "estudo"}` +
          `${topic && snap.markTheory && !topic.theory ? " e a teoria do tópico foi marcada no edital" : ""}. ` +
          "Meu Painel e o mural de Nós Duas já foram atualizados.",
      );
      patch({ questions: "", correct: "", notes: "", manualHours: "", manualMins: "" });
      resetTimer();
    },
    onError: (error) =>
      setNotice(
        error instanceof Error && error.message
          ? `Não consegui salvar agora. ${error.message}`
          : "Não consegui salvar agora. Confira os campos e tente de novo.",
      ),
    onSettled: () => queryClient.invalidateQueries({ queryKey: ["state"] }),
  });

  const submit = useCallback(() => {
    if (!subject) {
      setNotice("Adicione uma matéria no edital antes de salvar a sessão.");
      return;
    }
    if (minutes <= 0 && (Number(snap.questions) || 0) <= 0) {
      setNotice(
        snap.mode === "manual"
          ? "Informe quanto tempo você estudou (horas/minutos) ou quantas questões fez."
          : "Inicie o cronômetro primeiro — ou ajuste os minutos líquidos / questões antes de salvar.",
      );
      return;
    }
    if ((Number(snap.correct) || 0) > (Number(snap.questions) || 0)) {
      setNotice("Os acertos não podem passar do total de questões.");
      return;
    }
    patch({ running: false });
    save.mutate();
    // save/subject/minutes são derivados do snapshot atual a cada render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [subject, minutes, snap.questions, snap.correct, snap.mode, patch]);

  const isActive =
    snap.mode !== "manual" && (snap.running || snap.focusSeconds > 0 || snap.phaseSeconds > 0);
  const displaySeconds =
    snap.mode === "livre"
      ? snap.focusSeconds
      : snap.phase === "foco"
        ? FOCUS_SECONDS - snap.phaseSeconds
        : BREAK_SECONDS - snap.phaseSeconds;

  const value: TimerContextValue = {
    mode: snap.mode,
    switchMode,
    subjectId: snap.subjectId,
    setSubjectId: (id) => patch({ subjectId: id, topicId: null }),
    topicId: snap.topicId,
    setTopicId: (id) => patch({ topicId: id }),
    category: snap.category,
    setCategory: (category) => patch({ category }),
    running: snap.running,
    toggleRunning: () => patch({ running: !snapRef.current.running }),
    startFocus,
    focusSeconds: snap.focusSeconds,
    phase: snap.phase,
    phaseSeconds: snap.phaseSeconds,
    cycles: snap.cycles,
    minutesOverride,
    setMinutesOverride,
    manualHours: snap.manualHours,
    setManualHours: (manualHours) => patch({ manualHours }),
    manualMins: snap.manualMins,
    setManualMins: (manualMins) => patch({ manualMins }),
    questions: snap.questions,
    setQuestions: (questions) => patch({ questions }),
    correct: snap.correct,
    setCorrect: (correct) => patch({ correct }),
    notes: snap.notes,
    setNotes: (notes) => patch({ notes }),
    markTheory: snap.markTheory,
    setMarkTheory: (markTheory) => patch({ markTheory }),
    notice,
    setNotice,
    resetTimer,
    submit,
    saving: save.isPending,
    isActive,
    displaySeconds,
    minutes,
    minutesValue,
    manualMinutes,
    subjects,
    topics,
    subject,
    topic,
    finishOpen,
    setFinishOpen,
    sound: snap.sound,
    setSound: (sound) => patch({ sound }),
    volume: snap.volume,
    setVolume: (volume) => patch({ volume: Math.max(0, Math.min(1, volume)) }),
  };

  return <TimerContext.Provider value={value}>{children}</TimerContext.Provider>;
}

/**

/**
 * Sala de Estudo Co-op ao Vivo — indicador "Estudando Agora".
 *
 * Usa o Supabase Realtime Presence (canal `duo-live-presence`), sem tabelas
 * novas: enquanto o cronômetro global roda em fase de foco, a usuária logada
 * publica { user_id, name, theme_color, is_studying, subject, started_at };
 * ao pausar, concluir, entrar na pausa do pomodoro ou fechar a aba, o track
 * é removido. A parceira vê a pílula ao vivo na sidebar e em Nós Duas.
 *
 * No preview offline (modo local) o canal nem é aberto: indicador oculto e
 * nenhum erro no console.
 */

export interface PartnerPresence {
  profile: Profile;
  name: string;
  color: string;
  subject: string;
  /** Epoch ms em que a sessão da parceira começou (para o tempo ao vivo). */
  startedAt: number;
}

interface PresencePayload {
  user_id: string;
  profile: Profile;
  name: string;
  theme_color: string;
  is_studying: boolean;
  subject: string;
  started_at: string;
}

const LivePresenceContext = createContext<PartnerPresence | null>(null);

export function usePartnerPresence(): PartnerPresence | null {
  return useContext(LivePresenceContext);
}

function isProfile(value: unknown): value is Profile {
  return value === "nathaly" || value === "camille";
}

export function LivePresenceProvider({
  profile,
  enabled,
  children,
}: {
  profile: Profile | null;
  /** false no modo local/offline: sem canal, sem erros, indicador oculto. */
  enabled: boolean;
  children: ReactNode;
}) {
  const timer = useTimer();
  const [partner, setPartner] = useState<PartnerPresence | null>(null);
  const channelRef = useRef<RealtimeChannel | null>(null);
  const subscribedRef = useRef(false);
  const userIdRef = useRef<string>("");
  const desiredRef = useRef<PresencePayload | null>(null);

  const studying =
    enabled &&
    profile !== null &&
    timer.running &&
    timer.mode !== "manual" &&
    !(timer.mode === "pomodoro" && timer.phase === "pausa");
  const subjectName = timer.subject?.name ?? "Estudo livre";
  // Refs para o payload não re-disparar track a cada segundo do tick.
  const focusSecondsRef = useRef(timer.focusSeconds);
  focusSecondsRef.current = timer.focusSeconds;

  // Canal de presença: aberto só com login real (nunca no preview offline).
  useEffect(() => {
    if (!enabled || !profile) {
      setPartner(null);
      return;
    }
    let cancelled = false;
    let channel: RealtimeChannel | null = null;
    try {
      channel = supabase.channel("duo-live-presence", {
        config: { presence: { key: profile } },
      });
    } catch {
      return;
    }
    channelRef.current = channel;

    const syncPartner = () => {
      if (cancelled || !channel) return;
      try {
        const state = channel.presenceState<PresencePayload>();
        let found: PartnerPresence | null = null;
        for (const entries of Object.values(state)) {
          for (const entry of entries) {
            if (!entry || entry.is_studying !== true) continue;
            if (!isProfile(entry.profile) || entry.profile === profile) continue;
            const meta = PROFILES[entry.profile];
            const startedAt = Date.parse(entry.started_at);
            found = {
              profile: entry.profile,
              name: typeof entry.name === "string" && entry.name ? entry.name : meta.name,
              color: typeof entry.theme_color === "string" && entry.theme_color ? entry.theme_color : meta.color,
              subject: typeof entry.subject === "string" && entry.subject ? entry.subject : "Estudo livre",
              startedAt: Number.isFinite(startedAt) ? startedAt : Date.now(),
            };
          }
        }
        setPartner(found);
      } catch {
        setPartner(null);
      }
    };

    try {
      channel
        .on("presence", { event: "sync" }, syncPartner)
        .on("presence", { event: "join" }, syncPartner)
        .on("presence", { event: "leave" }, syncPartner)
        .subscribe((status) => {
          if (cancelled) return;
          if (status === "SUBSCRIBED") {
            subscribedRef.current = true;
            const desired = desiredRef.current;
            if (desired && channel) void channel.track(desired).catch(() => undefined);
            syncPartner();
          } else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT" || status === "CLOSED") {
            // Sem rede/CORS: indicador oculto, sem ruído no console.
            subscribedRef.current = false;
            setPartner(null);
          }
        });
    } catch {
      // Ambiente sem acesso externo: segue sem presença.
    }

    // user_id real da sessão (para o payload); sem sessão, usa o perfil.
    void supabase.auth
      .getSession()
      .then(({ data }) => {
        if (!cancelled) userIdRef.current = data.session?.user.id ?? profile;
      })
      .catch(() => {
        if (!cancelled) userIdRef.current = profile;
      });

    const untrackOnLeave = () => {
      try {
        void channel?.untrack().catch(() => undefined);
      } catch {
        // aba fechando: a presença some sozinha ao desconectar
      }
    };
    window.addEventListener("pagehide", untrackOnLeave);
    window.addEventListener("beforeunload", untrackOnLeave);

    return () => {
      cancelled = true;
      window.removeEventListener("pagehide", untrackOnLeave);
      window.removeEventListener("beforeunload", untrackOnLeave);
      subscribedRef.current = false;
      desiredRef.current = null;
      if (channelRef.current === channel) channelRef.current = null;
      setPartner(null);
      if (channel) {
        void channel.untrack().catch(() => undefined);
        void supabase.removeChannel(channel).catch(() => undefined);
      }
    };
  }, [enabled, profile]);

  // Publica/remove o próprio status conforme o cronômetro global.
  useEffect(() => {
    if (!enabled || !profile) return;
    const channel = channelRef.current;
    if (studying) {
      const meta = PROFILES[profile];
      const payload: PresencePayload = {
        user_id: userIdRef.current || profile,
        profile,
        name: meta.name,
        theme_color: meta.color,
        is_studying: true,
        subject: subjectName,
        started_at: new Date(Date.now() - focusSecondsRef.current * 1000).toISOString(),
      };
      desiredRef.current = payload;
      if (channel && subscribedRef.current) {
        void channel.track(payload).catch(() => undefined);
      }
    } else {
      desiredRef.current = null;
      if (channel && subscribedRef.current) {
        void channel.untrack().catch(() => undefined);
      }
    }
  }, [enabled, profile, studying, subjectName]);

  return <LivePresenceContext.Provider value={partner}>{children}</LivePresenceContext.Provider>;
}

