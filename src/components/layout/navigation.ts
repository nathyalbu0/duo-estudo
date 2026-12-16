import {
  BookOpenCheck,
  CalendarRange,
  HeartHandshake,
  LayoutDashboard,
  Timer as TimerIcon,
} from "lucide-react";
import type { Profile } from "../../types";

/**
 * As áreas principais da plataforma (sidebar no desktop, barra inferior no
 * mobile). "Meu Plano" é só da Nathaly; a Camille mantém as 4 áreas dela.
 */
export type AppTab = "painel" | "plano" | "nosduas" | "edital" | "foco";

export const NAV_ITEMS: Array<{
  id: AppTab;
  label: string;
  short: string;
  icon: typeof LayoutDashboard;
  onlyProfile?: Profile;
}> = [
  { id: "painel", label: "Meu Painel", short: "Painel", icon: LayoutDashboard },
  { id: "plano", label: "Meu Plano", short: "Plano", icon: CalendarRange, onlyProfile: "nathaly" },
  { id: "nosduas", label: "Nós Duas", short: "Nós Duas", icon: HeartHandshake },
  { id: "edital", label: "Meu Edital", short: "Edital", icon: BookOpenCheck },
  { id: "foco", label: "Foco & Erros", short: "Foco", icon: TimerIcon },
];

export function navItemsFor(profile: Profile) {
  return NAV_ITEMS.filter((item) => !item.onlyProfile || item.onlyProfile === profile);
}
