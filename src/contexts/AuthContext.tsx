import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  getActiveSession,
  migrateLegacyData,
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

  // Restaura a sessão ao abrir, prepara a conta (edital inicial + meta) e
  // mantém a tela sincronizada via Realtime quando a parceira registra algo.
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const session = await getActiveSession().catch(() => null);
      if (cancelled || !session) return;
      setProfile(session.profile);
      setLocalFallback(session.localFallback);
      if (!session.localFallback) {
        await migrateLegacyData().catch(() => undefined);
        await prepareAccount().catch(() => undefined);
      }
      if (!cancelled) invalidateState();
    })();
    const unsubscribeRealtime = subscribeRealtime(invalidateState);
    const unsubscribeAuth = onAuthChange((signedIn) => {
      if (!signedIn) {
        setProfile(null);
        setLocalFallback(false);
        invalidateState();
      }
    });
    return () => {
      cancelled = true;
      unsubscribeRealtime();
      unsubscribeAuth();
    };
  }, [invalidateState]);

  const login = useCallback(
    async (email: string, password: string) => {
      const result = await signInRequest(email, password);
      setProfile(result.profile);
      setLocalFallback(result.localFallback);
      if (!result.localFallback) {
        await migrateLegacyData().catch(() => undefined);
        await prepareAccount().catch(() => undefined);
      }
      invalidateState();
    },
    [invalidateState],
  );

  const logout = useCallback(async () => {
    await signOutRequest().catch(() => undefined);
    setProfile(null);
    setLocalFallback(false);
    invalidateState();
  }, [invalidateState]);

  const value = useMemo<AuthContextValue>(
    () => ({ profile, localFallback, login, logout }),
    [profile, localFallback, login, logout],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
