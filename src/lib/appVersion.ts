/**
 * Marcador visível da versão instalada. Ele existe para a Nathaly conseguir
 * conferir no celular se o ícone da tela inicial já abriu a versão nova
 * (com Meu Plano DPDF + CONFEF) ou se ainda está numa cópia antiga.
 */
export const APP_VERSION = "2026.12.16.2";
export const APP_VERSION_LABEL = "Versão 16/12/2026 · Meu Plano DPDF + CONFEF";
/** Cabeçalho do celular: mesma versão, sem cortar na tela estreita. */
export const APP_VERSION_SHORT_LABEL = "Versão 16/12/2026 · Meu Plano";

/**
 * Força o navegador/PWA a buscar a versão nova sem apagar dados:
 * limpa só o Cache Storage e desregistra service workers antigos.
 * localStorage (sessão, cronômetro, modo local) e Supabase ficam intactos.
 */
export async function forceAppUpdate(): Promise<void> {
  try {
    if ("caches" in window) {
      const keys = await window.caches.keys();
      await Promise.all(keys.map((key) => window.caches.delete(key)));
    }
  } catch {
    // Sem Cache Storage disponível: o reload abaixo ainda força revalidação.
  }
  try {
    if ("serviceWorker" in navigator) {
      const registrations = await navigator.serviceWorker.getRegistrations();
      await Promise.all(registrations.map((registration) => registration.unregister()));
    }
  } catch {
    // Idem: segue para o reload.
  }
  window.location.reload();
}
