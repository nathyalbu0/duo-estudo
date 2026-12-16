import { APP_VERSION_LABEL, forceAppUpdate } from "../../lib/appVersion";
import { PROFILES } from "../../lib/profiles";
import type { Profile } from "../../types";
import { DuoLogo } from "./DuoLogo";
import { PartnerLivePill } from "./LivePresence";
import { navItemsFor, type AppTab } from "./navigation";

/**
 * Sidebar ultra limpa do desktop: logo, presença ao vivo da parceira,
 * as 4 áreas e, no rodapé, só o nome da usuária logada e "Sair".
 * O perfil vem do login — não há seletor interno.
 */
export function Sidebar({
  tab,
  onTabChange,
  profile,
  onHome,
  onSignOut,
}: {
  tab: AppTab;
  onTabChange: (tab: AppTab) => void;
  profile: Profile;
  onHome: () => void;
  onSignOut: () => void;
}) {
  const meta = PROFILES[profile];
  return (
    <nav
      aria-label="Áreas da plataforma"
      className="sticky top-12 hidden h-[calc(100dvh-6rem)] w-52 shrink-0 flex-col md:flex"
    >
      <button
        type="button"
        aria-label="Voltar para a Home"
        onClick={onHome}
        className="flex items-center gap-2.5 px-2 text-left"
      >
        <DuoLogo size={30} decorative />
        <span className="text-[15px] font-semibold tracking-tight">DuoEstudo</span>
      </button>

      <PartnerLivePill className="mt-6" />

      <ul className="mt-10 space-y-1">
        {navItemsFor(profile).map((t) => {
          const Icon = t.icon;
          const active = tab === t.id;
          return (
            <li key={t.id}>
              <button
                type="button"
                aria-current={active ? "page" : undefined}
                onClick={() => onTabChange(t.id)}
                className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm transition ${
                  active
                    ? "bg-white/[0.05] font-semibold text-white"
                    : "font-medium text-[#71717A] hover:text-white"
                }`}
              >
                <Icon size={18} aria-hidden style={{ color: active ? meta.accent : undefined }} />
                {t.label}
              </button>
            </li>
          );
        })}
      </ul>

      <div className="mt-auto border-t border-white/[0.06] px-2 pt-5">
        <div className="flex items-center justify-between gap-3">
          <p className="flex min-w-0 items-center gap-2 truncate text-sm font-medium">
            <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: meta.color }} aria-hidden />
            {meta.name}
          </p>
          <button
            type="button"
            onClick={onSignOut}
            className="shrink-0 text-sm text-[#71717A] transition hover:text-white"
          >
            Sair
          </button>
        </div>
        <p className="mt-3 text-[11px] leading-relaxed text-[#71717A]">{APP_VERSION_LABEL}</p>
        <button
          type="button"
          onClick={() => void forceAppUpdate()}
          className="mt-1 block text-xs text-[#71717A] transition hover:text-white"
        >
          Atualizar app agora
        </button>
      </div>
    </nav>
  );
}
