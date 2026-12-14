import ncLogo from "../../assets/nc-logo.png";

/**
 * Logo monograma "NC" da dupla (imagem enviada pela Nathaly).
 * O fundo preto da arte foi convertido em transparência para o monograma se
 * fundir ao #09090B e aos halos (mix-blend-mode: lighten mantido).
 * Usada na splash (120px), no hero da Home (84px) e compacta (32px).
 */
export function DuoLogo({ size = 32, decorative = false }: { size?: number; decorative?: boolean }) {
  return (
    <img
      src={ncLogo}
      alt={decorative ? "" : "Monograma NC — Nathaly e Camille"}
      width={size}
      height={size}
      className="shrink-0 select-none"
      style={{ width: size, height: size, mixBlendMode: "lighten" }}
      draggable={false}
    />
  );
}
