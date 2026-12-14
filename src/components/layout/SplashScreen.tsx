import { DuoLogo } from "./DuoLogo";

/**
 * Splash curta e discreta no mesmo minimalismo do painel: fundo #09090B,
 * logo NC, nome e uma linha fina de progresso antes da Home.
 */
export function SplashScreen() {
  return (
    <div className="splash-exit flex min-h-dvh flex-col items-center justify-center bg-[#09090B] px-6 text-[#FAFAFA]">
      <div className="splash-logo">
        <DuoLogo size={88} />
      </div>
      <p className="mt-6 text-[15px] font-semibold tracking-tight">DuoEstudo</p>
      <div
        className="mt-8 h-px w-24 overflow-hidden bg-white/10"
        role="progressbar"
        aria-label="Carregando a plataforma"
      >
        <div className="splash-bar h-full bg-white/70" />
      </div>
    </div>
  );
}
