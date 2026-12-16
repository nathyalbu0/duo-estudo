import { useEffect, useState, type CSSProperties, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { WifiOff } from "lucide-react";
import { LandingPage, LoginModal } from "./components/auth/LandingLogin";
import { DpdfPlanView } from "./components/dashboard/DpdfPlan";
import { DuoProgress } from "./components/dashboard/DuoProgress";
import { MyDashboard } from "./components/dashboard/MyDashboard";
import { ErrorNotebookTab } from "./components/focus/ErrorNotebookTab";
import { FocusTimerTab } from "./components/focus/FocusTimerTab";
import { GranImportTab } from "./components/focus/GranImportTab";
import { MockExamsTab } from "./components/focus/MockExamsTab";
import { FinishSessionModal, FloatingTimer } from "./components/layout/FloatingTimer";
import { MobileHeader, MobileNav } from "./components/layout/MobileNav";
import { Sidebar } from "./components/layout/Sidebar";
import { SplashScreen } from "./components/layout/SplashScreen";
import type { AppTab } from "./components/layout/navigation";
import { SyllabusView } from "./components/syllabus/SyllabusView";
import { AuthProvider, useAuth } from "./contexts/AuthContext";
import { LivePresenceProvider, TimerProvider } from "./contexts/TimerContext";
import { PROFILES, type ProfileTheme } from "./lib/profiles";
import { LOCAL_FALLBACK_NOTICE, api } from "./services/api";
import type { Profile } from "./types";

/**
 * Roteamento limpo da DuoEstudo: Splash → Home/Login → as 4 views
 * principais (Meu Painel · Nós Duas · Meu Edital · Foco & Erros).
 *
 * O login individual por senha define o perfil — sem seletor interno.
 * O TimerProvider fica acima das telas: o cronômetro nunca pausa nem
 * zera ao navegar, e o widget flutuante acompanha a sessão.
 */

type FocusTab = "timer" | "erros" | "simulados" | "gran";

const FOCUS_TABS: Array<{ id: FocusTab; label: string }> = [
  { id: "timer", label: "Cronômetro" },
  { id: "erros", label: "Caderno de Erros" },
  { id: "simulados", label: "Simulados & Discursiva" },
  { id: "gran", label: "Gran Cursos" },
];

export function App() {
  return (
    <AuthProvider>
      <Shell />
    </AuthProvider>
  );
}

function Shell() {
  const { profile: signedInProfile, localFallback, login, logout } = useAuth();
  const [tab, setTab] = useState<AppTab>("painel");
  const [focusTab, setFocusTab] = useState<FocusTab>("timer");
  const [stage, setStage] = useState<"splash" | "home" | "app">("splash");
  const [loginOpen, setLoginOpen] = useState(false);

  useEffect(() => {
    if (stage !== "splash") return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const timer = window.setTimeout(() => setStage("home"), reduced ? 300 : 1250);
    return () => window.clearTimeout(timer);
  }, [stage]);

  // Sessão encerrada (botão Sair ou expiração): volta para a Home.
  useEffect(() => {
    if (!signedInProfile && stage === "app") setStage("home");
  }, [signedInProfile, stage]);

  // "Meu Plano" é só da Nathaly: se a aba estiver selecionada num perfil
  // sem acesso a ela, volta ao painel em vez de mostrar a tela vazia.
  useEffect(() => {
    if (tab === "plano" && signedInProfile && signedInProfile !== "nathaly") {
      setTab("painel");
    }
  }, [tab, signedInProfile]);

  const stateQuery = useQuery({
    queryKey: ["state"],
    queryFn: () => api.getState({}),
    refetchInterval: 60_000,
  });

  const enterPlatform = () => {
    if (signedInProfile) {
      setTab("painel");
      setStage("app");
    } else {
      setLoginOpen(true);
    }
  };

  const enterPlan = () => {
    if (signedInProfile === "nathaly") {
      setTab("plano");
      setStage("app");
    } else {
      enterPlatform();
    }
  };

  const handleLogin = async (email: string, password: string) => {
    await login(email, password);
    setLoginOpen(false);
    setTab("painel");
    setStage("app");
  };

  const handleSignOut = async () => {
    await logout();
    setStage("home");
  };

  const state = stateQuery.data;
  const profile: Profile = signedInProfile ?? "nathaly";
  const meta = PROFILES[profile];

  const openTimer = () => {
    setFocusTab("timer");
    setTab("foco");
    setStage("app");
  };
  const withTimer = (content: ReactNode, showWidget: boolean) => (
    <TimerProvider key={signedInProfile ?? "anon"} profile={signedInProfile} state={state}>
      <LivePresenceProvider profile={signedInProfile} enabled={!localFallback}>
        {content}
        {signedInProfile && showWidget && (
          <FloatingTimer profile={signedInProfile} onExpand={openTimer} />
        )}
        {signedInProfile && <FinishSessionModal profile={signedInProfile} />}
      </LivePresenceProvider>
    </TimerProvider>
  );

  if (stage === "splash") return withTimer(<SplashScreen />, false);

  if (stage === "home" || !signedInProfile) {
    return withTimer(
      <>
        <LandingPage
          state={state}
          onEnter={enterPlatform}
          onOpenPlan={enterPlan}
          signedInProfile={signedInProfile}
          localFallback={localFallback}
        />
        {loginOpen && <LoginModal onClose={() => setLoginOpen(false)} onSubmit={handleLogin} />}
      </>,
      true,
    );
  }

  return withTimer(
    <div
      className="app-enter min-h-screen bg-[#09090B] text-[#FAFAFA]"
      style={
        {
          "--profile": meta.color,
          "--profile-accent": meta.accent,
          "--profile-soft": meta.soft,
          "--profile-glow": meta.glow,
          "--profile-ambient": meta.ambient,
        } as CSSProperties
      }
    >
      <MobileHeader profile={profile} onHome={() => setStage("home")} onSignOut={() => void handleSignOut()} />

      <div className="mx-auto flex max-w-6xl gap-12 px-4 pb-24 pt-6 md:px-8 md:pb-16 md:pt-12">
        <Sidebar
          tab={tab}
          onTabChange={setTab}
          profile={profile}
          onHome={() => setStage("home")}
          onSignOut={() => void handleSignOut()}
        />

        <main className="min-w-0 flex-1">
          {localFallback && (
            <div
              role="status"
              className="mb-8 flex items-start gap-2.5 rounded-2xl border border-amber-400/25 bg-amber-400/[0.08] px-4 py-3 text-sm text-amber-100"
            >
              <WifiOff size={16} aria-hidden className="mt-0.5 shrink-0 text-amber-300" />
              <p>
                <strong className="font-semibold">{LOCAL_FALLBACK_NOTICE}</strong>
                <span className="text-amber-200/80">
                  {" "}
                  — os dados ficam neste aparelho até o login real funcionar.
                </span>
              </p>
            </div>
          )}

          {stateQuery.isPending && (
            <div className="space-y-4" aria-label="Carregando a plataforma">
              <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                {[0, 1, 2].map((i) => (
                  <div
                    key={i}
                    className="h-40 animate-pulse rounded-2xl border border-white/[0.06] bg-[#111114]"
                  />
                ))}
              </div>
              <p className="text-sm text-[#71717A]">Carregando…</p>
            </div>
          )}

          {stateQuery.error && (
            <div className="rounded-2xl border border-red-500/40 bg-red-500/10 p-6">
              <p className="font-semibold">Não consegui carregar os dados agora.</p>
              <p className="mt-1 text-sm text-[#71717A]">
                Verifique a conexão e tente de novo — nada foi perdido.
              </p>
              <button
                type="button"
                onClick={() => stateQuery.refetch()}
                className="mt-4 rounded-full bg-white px-5 py-2 text-sm font-semibold text-black transition hover:opacity-90"
              >
                Tentar novamente
              </button>
            </div>
          )}

          {state && (
            <div key={tab} className="rise">
              {tab === "painel" && (
                <MyDashboard
                  state={state}
                  profile={profile}
                  onStartStudy={() => {
                    setFocusTab("timer");
                    setTab("foco");
                  }}
                  onOpenPlan={() => setTab("plano")}
                />
              )}
              {tab === "plano" && profile === "nathaly" && (
                <DpdfPlanView
                  state={state}
                  onOpenEdital={() => setTab("edital")}
                  onOpenGran={() => {
                    setFocusTab("gran");
                    setTab("foco");
                  }}
                />
              )}
              {tab === "nosduas" && <DuoProgress state={state} profile={profile} />}
              {tab === "edital" && <SyllabusView state={state} profile={profile} />}
              {tab === "foco" && (
                <FocusSection focusTab={focusTab} onFocusTabChange={setFocusTab} meta={meta}>
                  {focusTab === "timer" && <FocusTimerTab state={state} profile={profile} />}
                  {focusTab === "erros" && <ErrorNotebookTab state={state} profile={profile} />}
                  {focusTab === "simulados" && <MockExamsTab state={state} profile={profile} />}
                  {focusTab === "gran" && <GranImportTab state={state} profile={profile} />}
                </FocusSection>
              )}
            </div>
          )}
        </main>
      </div>

      <MobileNav tab={tab} onTabChange={setTab} profile={profile} />
    </div>,
    !(tab === "foco" && focusTab === "timer"),
  );
}

/** Foco & Erros: cronômetro, caderno de erros, simulados e Gran em abas internas. */
function FocusSection({
  focusTab,
  onFocusTabChange,
  meta,
  children,
}: {
  focusTab: FocusTab;
  onFocusTabChange: (tab: FocusTab) => void;
  meta: ProfileTheme;
  children: ReactNode;
}) {
  return (
    <div>
      <header>
        <h1 className="text-2xl font-semibold tracking-tight">Foco &amp; Erros</h1>
        <div
          className="mt-6 flex flex-wrap gap-x-1 border-b border-white/[0.06] md:flex-nowrap"
          role="tablist"
          aria-label="Foco e erros"
        >
          {FOCUS_TABS.map((t) => {
            const active = focusTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => onFocusTabChange(t.id)}
                className={`-mb-px min-h-11 flex-1 whitespace-nowrap border-b-2 px-2 pb-2.5 pt-1 text-[13px] transition md:min-h-0 md:flex-none md:px-3 md:text-sm ${
                  active
                    ? "font-semibold text-white"
                    : "font-medium text-[#71717A] hover:text-white"
                }`}
                style={{ borderColor: active ? meta.color : "transparent" }}
              >
                {t.label}
              </button>
            );
          })}
        </div>
      </header>
      <div key={focusTab} className="rise mt-8">
        {children}
      </div>
    </div>
  );
}
