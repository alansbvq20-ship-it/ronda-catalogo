// Ilustraciones simples para cuando un producto todavía no tiene foto.
// Cuando subas una foto desde el panel, se usa la foto.

const palette: Record<string, { bg: string; fg: string }> = {
  mates: { bg: "#e9dcc8", fg: "#8a5a3b" },
  yerbas: { bg: "#dfe8d6", fg: "#3a5733" },
  bombillas: { bg: "#e4e4de", fg: "#5d625a" },
  termos: { bg: "#dce3e2", fg: "#2f4a4a" },
  accesorios: { bg: "#efe1cf", fg: "#6e4a2f" },
};

function Shape({ category, fg }: { category: string; fg: string }) {
  switch (category) {
    case "mates":
      return (
        <g fill={fg}>
          <path d="M70 70h60v10H70z" opacity=".85" />
          <path d="M72 80h56c4 18 10 30 10 48 0 24-17 40-38 40s-38-16-38-40c0-18 6-30 10-48z" />
          <path d="M112 28l6 2-12 60-6-2z" fill="#9aa29a" />
        </g>
      );
    case "yerbas":
      return (
        <g>
          <path d="M60 52h80l6 118H54z" fill={fg} />
          <path d="M60 52l10-16h60l10 16z" fill={fg} opacity=".7" />
          <rect x="74" y="92" width="52" height="40" rx="6" fill="#f7f2e8" />
          <path d="M100 100c-10 6-12 18-2 26 10-8 10-20 2-26z" fill={fg} />
        </g>
      );
    case "bombillas":
      return (
        <g fill={fg}>
          <path d="M96 34h8v104h-8z" transform="rotate(-18 100 100)" />
          <ellipse cx="122" cy="150" rx="16" ry="10" transform="rotate(-18 122 150)" />
          <path d="M76 38c0-6 6-10 12-8l4 2-4 8-6-2z" transform="rotate(-18 100 100)" />
        </g>
      );
    case "termos":
      return (
        <g fill={fg}>
          <rect x="74" y="56" width="52" height="116" rx="12" />
          <rect x="80" y="36" width="40" height="22" rx="6" opacity=".8" />
          <path d="M120 44h18v8h-18z" opacity=".8" />
          <rect x="84" y="90" width="32" height="4" rx="2" fill="#f7f2e8" opacity=".6" />
        </g>
      );
    default:
      return (
        <g fill={fg}>
          <path d="M54 82h92l-8 86H62z" />
          <path d="M76 82c0-18 10-30 24-30s24 12 24 30h-8c0-14-7-22-16-22s-16 8-16 22z" opacity=".8" />
        </g>
      );
  }
}

export function ProductArt({ category, className }: { category: string; className?: string }) {
  const c = palette[category] ?? palette.accesorios;
  return (
    <svg viewBox="0 0 200 200" preserveAspectRatio="xMidYMid slice" className={className} aria-hidden="true">
      <rect width="200" height="200" fill={c.bg} />
      <circle cx="100" cy="108" r="74" fill="#ffffff" opacity=".35" />
      <Shape category={category} fg={c.fg} />
    </svg>
  );
}
