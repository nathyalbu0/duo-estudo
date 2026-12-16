import { LogOut, RefreshCw } from "lucide-react";
import { APP_VERSION_SHORT_LABEL, forceAppUpdate } from "../../lib/appVersion";
import { PROFILES } from "../../lib/profiles";
import type { Profile } from "../../types";
import { DuoLogo } from "./DuoLogo";
import { PartnerLiveBadge } from "./LivePresence";
import { navItemsFor, type AppTab } from "./navigation";

/** Cabeçalho mobile compacto: logo, nome, indicador ao vivo e "Sair". */
export function MobileHeader({
  profile,
  onHome,
  onSignOut,
}: {
  profile: Profile;
  onHome: () => void;
  onSignOut: () => void;
}) {
  const meta = PROFILES[profile];
  return (
    <header className="sticky top-0 z-40 border-b border-white/[0.06] bg-[#09090B]/90 pt-safe backdrop-blur-xl md:hidden">
      <div className="flex h-14 items-center justify-between gap-3 px-4">
        <div className="flex min-w-0 items-center gap-2.5">
          <button
            type="button"
            aria-label="Voltar para a Home"
            onClick={onHome}
            className="flex shrink-0 items-center justify-center"
          >
            <DuoLogo size={30} decorative />
          </button>
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold leading-tight">{meta.name}</p>
            <p className="truncate text-[10px] leading-tight text-[#71717A]">{APP_VERSION_SHORT_LABEL}</p>
          </div>
          <PartnerLiveBadge />
        </div>
        <div className="flex shrink-0 items-center">
          <button
            type="button"
            aria-label="Atualizar app agora"
            title="Atualizar app agora"
            onClick={() => void forceAppUpdate()}
            className="flex min-h-11 min-w-11 items-center justify-center px-1 text-[#71717A] transition hover:text-white"
          >
            <RefreshCw size={16} aria-hidden />
          </button>
          <button
            type="button"
            onClick={onSignOut}
            className="flex min-h-11 shrink-0 items-center gap-1.5 px-1 text-sm text-[#71717A] transition hover:text-white"
          >
            <LogOut size={16} aria-hidden />
            Sair
          </button>
        </div>
      </div>
    </header>
  );
}

/** Barra de navegação inferior estilo app nativo (só no mobile). */
export function MobileNav({
  tab,
  onTabChange,
  profile,
}: {
  tab: AppTab;
  onTabChange: (tab: AppTab) => void;
  profile: Profile;
}) {
  const meta = PROFILES[profile];
  const items = navItemsFor(profile);
  return (
    <nav
      aria-label="Áreas da plataforma"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-white/[0.08] bg-[#0C0C0F]/90 pb-safe backdrop-blur-xl md:hidden"
    >
      <ul
        className="grid h-16"
        style={{ gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))` }}
      >
        {items.map((t) => {
          const Icon = t.icon;
          const active = tab === t.id;
          return (
            <li key={t.id} className="px-1 py-1">
              <button
                type="button"
                aria-current={active ? "page" : undefined}
                aria-label={t.label}
                onClick={() => onTabChange(t.id)}
                className={`relative flex h-full w-full flex-col items-center justify-center gap-0.5 rounded-xl text-[11px] transition ${
                  active ? "bg-white/[0.05] font-semibold text-white" : "font-medium text-[#71717A]"
                }`}
              >
                {active && (
                  <span
                    aria-hidden
                    className="absolute top-1 h-1 w-1 rounded-full"
                    style={{ background: meta.color }}
                  />
                )}
                <Icon size={20} aria-hidden style={{ color: active ? meta.accent : undefined }} />
                {t.short}
              </button>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
