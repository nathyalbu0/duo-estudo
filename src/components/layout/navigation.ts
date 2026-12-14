import {
  BookOpenCheck,
  HeartHandshake,
  LayoutDashboard,
  Timer as TimerIcon,
} from "lucide-react";

/** As 4 áreas principais da plataforma (sidebar no desktop, barra inferior no mobile). */
export type AppTab = "painel" | "nosduas" | "edital" | "foco";

export const NAV_ITEMS: Array<{
  id: AppTab;
  label: string;
  short: string;
  icon: typeof LayoutDashboard;
}> = [
  { id: "painel", label: "Meu Painel", short: "Painel", icon: LayoutDashboard },
  { id: "nosduas", label: "Nós Duas", short: "Nós Duas", icon: HeartHandshake },
  { id: "edital", label: "Meu Edital", short: "Edital", icon: BookOpenCheck },
  { id: "foco", label: "Foco & Erros", short: "Foco", icon: TimerIcon },
];
