/** Superfície plana padrão dos cards do painel (minimalismo dark). */
export const SURFACE = "rounded-2xl border border-white/[0.06] bg-[#111114]";

export function ThinBar({ value, color, label }: { value: number; color: string; label: string }) {
  return (
    <div
      className="h-1 overflow-hidden rounded-full bg-white/[0.08]"
      role="progressbar"
      aria-label={label}
      aria-valuenow={value}
      aria-valuemin={0}
      aria-valuemax={100}
    >
      <div className="progress-fill h-full rounded-full" style={{ width: `${Math.min(100, value)}%`, background: color }} />
    </div>
  );
}

/* ----------------------- Contagem regressiva para a prova ----------------------- */
