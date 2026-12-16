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
import { useQueryClient } from "@tanstack/react-query";
import {
  applyDpdfPlan,
  getActiveSession,
  onAuthChange,
  prepareAccount,
  signIn as signInRequest,
  signOut as signOutRequest,
  subscribeRealtime,
} from "../services/api";
import type { Profile } from "../types";

/**
 * Sessão real do Supabase (e-mail/senha) e perfil logado.
 *
 * O login define quem entrou — Nathaly (Violeta #8B5CF6) ou Camille
 * (Azul Royal #2563EB) — resolvido pela tabela `profiles`; não existe
 * seletor de perfil interno. Se o ambiente bloquear o acesso externo
 * (preview), a sessão cai para o modo local temporário e `localFallback`
 * avisa a interface.
 */

interface AuthContextValue {
  /** Perfil logado, ou null sem sessão. */
  profile: Profile | null;
  /** true no modo local temporário (preview sem acesso ao Supabase). */
  localFallback: boolean;
  login: (email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth precisa estar dentro de <AuthProvider>.");
  return ctx;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [localFallback, setLocalFallback] = useState(false);

  const invalidateState = useCallback(() => {
    void queryClient.invalidateQueries({ queryKey: ["state"] });
  }, [queryClient]);

  const profileRef = useRef<Profile | null>(null);
  const setProfileBoth = useCallback((next: Profile | null) => {
    profileRef.current = next;
    setProfile(next);
  }, []);

  /**
   * Garante o plano da Nathaly (Meu Plano + contagem + matérias) no login
   * dela, em qualquer modo. Se o Supabase falhar na primeira tentativa,
   * tenta de novo uma vez — antes a falha era silenciosa e o plano
   * simplesmente não aparecia para ela.
   */
  const ensurePlan = useCallback(
    async (forProfile: Profile) => {
      if (forProfile !== "nathaly") return;
      const applied = await applyDpdfPlan(forProfile).catch(() => false);
      if (!applied) {
        await new Promise((resolve) => window.setTimeout(resolve, 4000));
        if (profileRef.current !== "nathaly") return;
        await applyDpdfPlan(forProfile).catch(() => false);
      }
      invalidateState();
    },
    [invalidateState],
  );

  const prepareSession = useCallback(
    async (sessionProfile: Profile, sessionLocalFallback: boolean) => {
      setProfileBoth(sessionProfile);
      setLocalFallback(sessionLocalFallback);
      if (!sessionLocalFallback) {
        await prepareAccount().catch(() => undefined);
      }
      await ensurePlan(sessionProfile);
      invalidateState();
    },
    [ensurePlan, invalidateState, setProfileBoth],
  );

  // Restaura a sessão ao abrir, prepara a conta (edital inicial + meta) e
  // mantém a tela sincronizada via Realtime quando a parceira registra algo.
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const session = await getActiveSession().catch(() => null);
      if (cancelled || !session) return;
      await prepareSession(session.profile, session.localFallback);
    })();
    const unsubscribeRealtime = subscribeRealtime(invalidateState);
    const unsubscribeAuth = onAuthChange((signedIn) => {
      if (!signedIn) {
        setProfileBoth(null);
        setLocalFallback(false);
        invalidateState();
      } else if (!profileRef.current) {
        // Sessão restaurada depois da primeira checagem (refresh de token):
        // resolve o perfil em vez de deixar a usuária presa na Home.
        void (async () => {
          const session = await getActiveSession().catch(() => null);
          if (session && !profileRef.current) {
            await prepareSession(session.profile, session.localFallback);
          }
        })();
      }
    });
    return () => {
      cancelled = true;
      unsubscribeRealtime();
      unsubscribeAuth();
    };
  }, [invalidateState, prepareSession, setProfileBoth]);

  const login = useCallback(
    async (email: string, password: string) => {
      const result = await signInRequest(email, password);
      await prepareSession(result.profile, result.localFallback);
    },
    [prepareSession],
  );

  const logout = useCallback(async () => {
    await signOutRequest().catch(() => undefined);
    setProfileBoth(null);
    setLocalFallback(false);
    invalidateState();
  }, [invalidateState, setProfileBoth]);

  const value = useMemo<AuthContextValue>(
    () => ({ profile, localFallback, login, logout }),
    [profile, localFallback, login, logout],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
