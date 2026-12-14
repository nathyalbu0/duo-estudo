import { useEffect, useState } from "react";
import { fmtClock, usePartnerPresence } from "../../contexts/TimerContext";

/** Indicadores visuais da Sala de Estudo ao Vivo (presença da parceira). */

function useElapsed(startedAt: number): string {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    setNow(Date.now());
    const interval = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(interval);
  }, [startedAt]);
  return fmtClock(Math.max(0, Math.floor((now - startedAt) / 1000)));
}

function PulsingDot({ color }: { color: string }) {
  return (
    <span className="relative flex h-2.5 w-2.5 shrink-0" aria-hidden>
      <span
        className="absolute inline-flex h-full w-full animate-ping rounded-full opacity-60"
        style={{ background: color }}
      />
      <span
        className="relative inline-flex h-2.5 w-2.5 rounded-full"
        style={{ background: color, boxShadow: `0 0 10px ${color}` }}
      />
    </span>
  );
}

/** Pílula discreta da sidebar (e do topo no mobile): parceira estudando agora. */
export function PartnerLivePill({ className = "" }: { className?: string }) {
  const partner = usePartnerPresence();
  const elapsed = useElapsed(partner?.startedAt ?? 0);
  if (!partner) return null;
  return (
    <div
      role="status"
      aria-label={`${partner.name} está estudando agora: ${partner.subject}, há ${elapsed}`}
      className={`rise flex items-center gap-2.5 rounded-2xl border border-white/[0.09] bg-white/[0.04] px-3.5 py-2.5 backdrop-blur-md ${className}`}
    >
      <PulsingDot color={partner.color} />
      <p className="min-w-0 text-[13px] leading-snug text-[#FAFAFA]">
        <strong className="font-semibold">{partner.name}</strong>
        <span className="text-[#A1A1AA]"> está estudando agora</span>
        <span className="block truncate text-xs tabular-nums text-[#71717A]">
          {partner.subject} · {elapsed}
        </span>
      </p>
    </div>
  );
}

/** Indicador compacto "Ao vivo" do cabeçalho mobile: ponto pulsante + nome. */
export function PartnerLiveBadge() {
  const partner = usePartnerPresence();
  const elapsed = useElapsed(partner?.startedAt ?? 0);
  if (!partner) return null;
  return (
    <span
      role="status"
      aria-label={`${partner.name} está estudando agora: ${partner.subject}, há ${elapsed}`}
      className="rise flex min-w-0 items-center gap-1.5 rounded-full border border-white/[0.09] bg-white/[0.04] px-2.5 py-1 text-xs font-semibold text-[#FAFAFA]"
    >
      <PulsingDot color={partner.color} />
      <span className="truncate">
        Ao vivo <span className="font-medium text-[#A1A1AA]">· {partner.name}</span>
      </span>
    </span>
  );
}

/** Destaque suave no topo de Nós Duas quando a parceira está focando. */
export function PartnerLiveBanner() {
  const partner = usePartnerPresence();
  const elapsed = useElapsed(partner?.startedAt ?? 0);
  if (!partner) return null;
  return (
    <section
      role="status"
      aria-label={`${partner.name} está estudando agora: ${partner.subject}, há ${elapsed}`}
      className="rise flex items-center gap-3.5 rounded-2xl border bg-white/[0.04] px-5 py-4 backdrop-blur-md"
      style={{ borderColor: `${partner.color}55` }}
    >
      <PulsingDot color={partner.color} />
      <p className="min-w-0 flex-1 text-sm leading-relaxed text-[#FAFAFA]">
        <strong className="font-semibold">{partner.name} está estudando agora</strong>
        <span className="text-[#A1A1AA]"> · {partner.subject}</span>
      </p>
      <p className="shrink-0 text-sm font-semibold tabular-nums" style={{ color: partner.color }}>
        {elapsed}
      </p>
    </section>
  );
}

