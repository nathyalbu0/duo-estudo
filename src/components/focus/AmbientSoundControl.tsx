import { useEffect, useRef, useState } from "react";
import { Check, Headphones, Volume2, VolumeX } from "lucide-react";
import { AMBIENT_OPTIONS, ambientAudio, type AmbientSound } from "../../utils/ambientAudio";
import { PROFILES } from "../../lib/profiles";
import { type Profile } from "../../types";
import { useTimer } from "../../contexts/TimerContext";

/**
 * Seletor compacto de som ambiente (Web Audio API), usado no widget
 * flutuante e na aba Cronômetro. O estado vive no TimerProvider global, o
 * som acompanha o cronômetro: pausa sozinho ao pausar/concluir e volta ao
 * retomar.
 */
export function AmbientSoundControl({
  profile,
  placement = "up",
  align = "right",
}: {
  profile: Profile;
  /** Para onde o painel abre: "up" no widget flutuante, "down" na aba. */
  placement?: "up" | "down";
  align?: "left" | "right";
}) {
  const timer = useTimer();
  const meta = PROFILES[profile];
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  const active = timer.sound !== "off";
  const activeLabel = AMBIENT_OPTIONS.find((o) => o.id === timer.sound)?.label ?? "Desligado";
  const playingNow = active && timer.running && timer.mode !== "manual" && timer.phase === "foco";

  // Fecha ao tocar fora ou apertar Escape.
  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const choose = (sound: AmbientSound) => {
    // Gesto da usuária: desbloqueia o AudioContext para o som poder entrar
    // junto com o cronômetro, mesmo se ela escolher antes de iniciar.
    if (sound !== "off") ambientAudio.prime();
    timer.setSound(sound);
  };

  return (
    <div ref={rootRef} className="relative shrink-0">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-haspopup="true"
        aria-label={`Som ambiente: ${activeLabel}. Abrir seletor de som ambiente`}
        title={`Som ambiente · ${activeLabel}`}
        className="relative flex h-10 w-10 items-center justify-center rounded-full border border-white/[0.08] bg-white/[0.04] text-white transition hover:bg-white/[0.1] md:h-9 md:w-9"
        style={active ? { borderColor: `${meta.color}88`, color: meta.accent } : undefined}
      >
        <Headphones size={16} aria-hidden />
        {playingNow && (
          <span
            aria-hidden
            className="absolute -right-0.5 -top-0.5 h-2 w-2 animate-pulse rounded-full"
            style={{ background: meta.color }}
          />
        )}
      </button>

      {open && (
        <div
          role="group"
          aria-label="Som ambiente do cronômetro"
          className={`rise absolute z-[70] w-56 max-w-[calc(100vw-2rem)] rounded-2xl sm:w-60 border border-white/[0.1] bg-[#141418]/95 p-2 shadow-2xl shadow-black/60 backdrop-blur-xl ${
            placement === "up" ? "bottom-full mb-2.5" : "top-full mt-2.5"
          } ${align === "right" ? "right-0" : "left-0"}`}
        >
          <p className="px-2.5 pb-1.5 pt-2 text-xs font-semibold uppercase tracking-wider text-[#71717A]">
            Som ambiente
          </p>
          <ul className="space-y-0.5">
            {AMBIENT_OPTIONS.map((option) => {
              const selected = timer.sound === option.id;
              return (
                <li key={option.id}>
                  <button
                    type="button"
                    aria-pressed={selected}
                    onClick={() => choose(option.id)}
                    className={`flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left transition hover:bg-white/[0.06] ${
                      selected ? "bg-white/[0.05]" : ""
                    }`}
                  >
                    <span
                      aria-hidden
                      className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full border"
                      style={
                        selected
                          ? { background: meta.color, borderColor: meta.color, color: "#fff" }
                          : { borderColor: "rgba(255,255,255,0.18)", color: "transparent" }
                      }
                    >
                      <Check size={12} strokeWidth={3} />
                    </span>
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-medium text-[#FAFAFA]">{option.label}</span>
                      <span className="block truncate text-xs text-[#71717A]">{option.hint}</span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>

          <div className="mt-1.5 border-t border-white/[0.07] px-2.5 pb-2 pt-3">
            <label htmlFor={`ambient-volume-${placement}`} className="flex items-center gap-2 text-xs text-[#71717A]">
              {timer.volume === 0 ? <VolumeX size={14} aria-hidden /> : <Volume2 size={14} aria-hidden />}
              Volume
              <span className="ml-auto tabular-nums text-[#A1A1AA]">{Math.round(timer.volume * 100)}%</span>
            </label>
            <input
              id={`ambient-volume-${placement}`}
              type="range"
              min={0}
              max={100}
              step={1}
              value={Math.round(timer.volume * 100)}
              disabled={!active}
              aria-label="Volume do som ambiente"
              onChange={(e) => timer.setVolume(Number(e.target.value) / 100)}
              className="mt-2 w-full cursor-pointer !border-0 !bg-transparent !p-0 disabled:cursor-not-allowed disabled:opacity-40"
              style={{ accentColor: meta.color }}
            />
            <p className="mt-1.5 text-[11px] leading-snug text-[#71717A]" role="status">
              {!active
                ? "Escolha um som para focar junto com o cronômetro."
                : playingNow
                  ? "Tocando agora, junto com o cronômetro."
                  : "Pausado com o cronômetro — volta ao retomar."}
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
