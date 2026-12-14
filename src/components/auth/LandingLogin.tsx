import { useState, type FormEvent } from "react";
import { ArrowRight, Eye, EyeOff, WifiOff, X } from "lucide-react";
import type { Profile, State } from "../../types";
import { fmtHours } from "../../utils/format";
import { pendingReviews, streakDays, weekMinutes } from "../../utils/stats";
import { DuoLogo } from "../layout/DuoLogo";

function fmtGoalHours(minutes: number): string {
  return fmtHours(minutes).replace(",0h", "h");
}

/**
 * Home limpa: logo, título, um botão. Os números reais da dupla aparecem
 * numa linha discreta de texto no rodapé, sem cards.
 */
export function LandingPage({
  state,
  onEnter,
  signedInProfile,
  localFallback,
}: {
  state: State | undefined;
  onEnter: () => void;
  signedInProfile?: Profile | null;
  localFallback?: boolean;
}) {
  const jointWeekMin = state ? weekMinutes(state, "nathaly") + weekMinutes(state, "camille") : 0;
  const goalHours = state?.weeklyGoalHours ?? 20;
  const streak = state ? Math.max(streakDays(state, "nathaly"), streakDays(state, "camille")) : 0;
  const pending = state
    ? pendingReviews(state, "nathaly").length + pendingReviews(state, "camille").length
    : 0;

  const stats: Array<{ label: string; value: string }> = [
    {
      label: "Meta da semana",
      value: state ? `${fmtGoalHours(jointWeekMin)} de ${goalHours}h` : "—",
    },
    {
      label: "Sequência",
      value: state ? `${streak} ${streak === 1 ? "dia" : "dias"}` : "—",
    },
    {
      label: "Revisões",
      value: !state ? "—" : pending === 0 ? "em dia" : `${pending} pendente${pending === 1 ? "" : "s"}`,
    },
  ];

  return (
    <div className="app-enter flex min-h-dvh flex-col bg-[#09090B] text-[#FAFAFA]">
      <header className="pt-safe">
        <div className="mx-auto flex w-full max-w-5xl items-center justify-between px-5 py-5">
          <div className="flex items-center gap-2.5">
            <DuoLogo size={28} decorative />
            <p className="text-[15px] font-semibold tracking-tight">DuoEstudo</p>
          </div>
          <button
            type="button"
            onClick={onEnter}
            className="px-2 py-2 text-sm font-medium text-[#71717A] transition hover:text-white"
          >
            {signedInProfile
              ? `Painel · ${signedInProfile === "nathaly" ? "Nathaly" : "Camille"}`
              : "Entrar"}
          </button>
        </div>
      </header>

      <main className="flex flex-1 flex-col items-center justify-center px-5 py-16 text-center">
        <div className="rise">
          <DuoLogo size={72} />
        </div>

        <p className="rise mt-8 text-sm text-[#71717A]" style={{ animationDelay: "0.06s" }}>
          Nathaly &amp; Camille · Rumo à aprovação
        </p>

        <h1
          className="font-display rise mt-4 max-w-2xl text-5xl font-semibold leading-[1.05] tracking-tight sm:text-6xl"
          style={{ animationDelay: "0.12s" }}
        >
          Disciplina que aprova.
        </h1>

        <p
          className="rise mt-5 max-w-md text-base leading-relaxed text-[#71717A]"
          style={{ animationDelay: "0.18s" }}
        >
          Nossa plataforma privada de estudos, metas e evolução em tempo real.
        </p>

        <button
          type="button"
          onClick={onEnter}
          className="rise group mt-10 inline-flex w-full max-w-xs items-center justify-center gap-2 rounded-full bg-[#FAFAFA] px-7 py-3.5 text-[15px] font-semibold text-black transition hover:bg-white sm:w-auto"
          style={{ animationDelay: "0.24s" }}
        >
          Acessar Plataforma
          <ArrowRight size={17} aria-hidden className="transition-transform group-hover:translate-x-0.5" />
        </button>

        {localFallback && (
          <p
            role="status"
            className="rise mt-5 inline-flex items-center gap-1.5 text-xs text-[#71717A]"
            style={{ animationDelay: "0.3s" }}
          >
            <WifiOff size={13} aria-hidden className="shrink-0" />
            Preview sem acesso externo — usando modo local temporário
          </p>
        )}
      </main>

      <footer className="pb-safe">
        <div className="mx-auto flex w-full max-w-3xl flex-wrap items-baseline justify-center gap-x-10 gap-y-2 border-t border-white/[0.06] px-5 py-6">
          {stats.map((item) => (
            <p key={item.label} className="text-sm text-[#71717A]">
              {item.label}{" "}
              <span className="font-medium tabular-nums text-[#FAFAFA]">{item.value}</span>
            </p>
          ))}
                  </div>
      </footer>
    </div>
  );
}

/**
 * Modal de login real (Supabase Auth, e-mail/senha), plano e monocromático.
 * Ao autenticar, o perfil e a cor vêm da tabela `profiles` e a usuária cai
 * direto no Dashboard já no perfil dela. Se o Supabase recusar, o modal
 * mostra a mensagem real do erro; se a rede do preview bloquear a chamada
 * ("Failed to fetch"), entra em modo local temporário (ver api.ts).
 */
export function LoginModal({
  onClose,
  onSubmit,
}: {
  onClose: () => void;
  onSubmit: (email: string, password: string) => Promise<void>;
}) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !password) {
      setError("Preencha e-mail e senha para entrar.");
      return;
    }
    setError("");
    setPending(true);
    try {
      await onSubmit(email.trim(), password);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Não consegui entrar agora. Tente de novo.");
      setPending(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/80 p-3 sm:items-center sm:p-4"
      role="presentation"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Entrar na plataforma"
        className="rise relative max-h-[85dvh] w-full max-w-sm overflow-y-auto overscroll-contain rounded-3xl border border-white/[0.07] bg-[#111114] p-6 pb-safe-offset-6 md:max-h-[92dvh] sm:p-8"
        onClick={(e) => e.stopPropagation()}
        onKeyDown={(e) => {
          if (e.key === "Escape") onClose();
        }}
      >
        <button
          type="button"
          aria-label="Fechar login"
          onClick={onClose}
          className="absolute right-3 top-3 flex h-9 w-9 items-center justify-center rounded-full text-[#71717A] transition hover:text-white"
        >
          <X size={17} aria-hidden />
        </button>

        <DuoLogo size={44} decorative />
        <h2 className="mt-5 text-xl font-semibold tracking-tight text-[#FAFAFA]">Bem-vinda de volta</h2>
        <p className="mt-1.5 text-sm leading-relaxed text-[#71717A]">
          Entre com sua conta para abrir seu painel.
        </p>

        <form className="mt-7 space-y-4" onSubmit={submit}>
          <label className="block">
            <span className="mb-1.5 block text-[13px] font-medium text-[#A1A1AA]">E-mail</span>
            <input
              aria-label="E-mail"
              type="email"
              autoComplete="email"
              autoFocus
              placeholder="voce@exemplo.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="!py-3 placeholder:text-zinc-600"
            />
          </label>
          <label className="block">
            <span className="mb-1.5 block text-[13px] font-medium text-[#A1A1AA]">Senha</span>
            <span className="relative block">
              <input
                aria-label="Senha"
                type={showPassword ? "text" : "password"}
                autoComplete="current-password"
                placeholder="Sua senha"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="!py-3 !pr-11 placeholder:text-zinc-600"
              />
              <button
                type="button"
                aria-label={showPassword ? "Ocultar senha" : "Mostrar senha"}
                onClick={() => setShowPassword((v) => !v)}
                className="absolute right-1.5 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-lg text-[#71717A] transition hover:text-white"
              >
                {showPassword ? <EyeOff size={16} aria-hidden /> : <Eye size={16} aria-hidden />}
              </button>
            </span>
          </label>

          {error && (
            <p
              role="alert"
              className="break-words rounded-lg bg-red-500/10 px-3.5 py-2.5 text-sm leading-relaxed text-red-300"
            >
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={pending}
            className="flex min-h-12 w-full items-center justify-center rounded-xl bg-[#FAFAFA] px-6 py-3 text-[15px] font-semibold text-black transition hover:bg-white disabled:opacity-60"
          >
            {pending ? "Entrando…" : "Entrar"}
          </button>
        </form>
      </div>
    </div>
  );
}

