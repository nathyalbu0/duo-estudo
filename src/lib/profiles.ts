import type { ExamCountdown, Profile } from "../types";

/** Identidade visual e foco de cada usuária (Violeta × Azul Royal). */
export interface ProfileTheme {
  name: string;
  focus: string;
  /** Cor principal: preenchimentos, barras, botões e gráficos. */
  color: string;
  /** Destaques e textos sobre o fundo escuro. */
  accent: string;
  soft: string;
  glow: string;
  ambient: string;
  initial: string;
}

export const PROFILES: Record<Profile, ProfileTheme> = {
  nathaly: {
    name: "Nathaly",
    focus: "Analista / Técnico de TI · Tribunais",
    color: "#8B5CF6",
    accent: "#8B5CF6",
    soft: "rgba(139,92,246,0.14)",
    glow: "rgba(139,92,246,0.55)",
    ambient: "rgba(139,92,246,0.15)",
    initial: "N",
  },
  camille: {
    name: "Camille",
    focus: "TRT 8ª Região · PA/AP · Biomédica e Administração",
    color: "#2563EB",
    accent: "#3B82F6",
    soft: "rgba(37,99,235,0.14)",
    glow: "rgba(37,99,235,0.55)",
    ambient: "rgba(37,99,235,0.16)",
    initial: "C",
  },
};

export const CATEGORIES = ["Teoria/PDF", "Videoaula", "Lei Seca", "Questões", "Revisão"] as const;
export const ERROR_REASONS = ["Falta de atenção", "Lacuna teórica", "Pegadinha da banca"] as const;

export const EXAM_BANKS = ["Cebraspe", "FCC", "FGV", "IBFC", "Outra"] as const;

export const EMPTY_COUNTDOWNS: Record<Profile, ExamCountdown> = {
  nathaly: { targetExam: "", examDate: null },
  camille: { targetExam: "", examDate: null },
};
