import type { CSSProperties } from "react";

interface ArtworkProps {
  kind: string;
  color: string;
  /** Extra detail for notebooks: Dot, Grid or Lined. */
  pattern?: string;
  className?: string;
  title?: string;
}

/**
 * Hand-drawn product illustrations, so the demo ships with no image assets
 * and every variant color is a real, live re-render.
 */
export function Artwork({ kind, color, pattern, className, title }: ArtworkProps) {
  const style = { "--art": color } as CSSProperties;
  return (
    <svg viewBox="0 0 200 200" className={className} style={style} role="img" aria-label={title ?? kind}>
      <defs>
        <radialGradient id={`floor-${kind}`} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="rgba(46,29,20,.22)" />
          <stop offset="100%" stopColor="rgba(46,29,20,0)" />
        </radialGradient>
      </defs>
      <ellipse cx="100" cy="172" rx="70" ry="10" fill={`url(#floor-${kind})`} />
      {kind === "mug" && (
        <g>
          <path d="M138 82c22 0 26 34 2 40" fill="none" stroke="var(--art)" strokeWidth="11" strokeLinecap="round" />
          <path d="M138 82c22 0 26 34 2 40" fill="none" stroke="rgba(0,0,0,.12)" strokeWidth="11" strokeLinecap="round" />
          <path d="M52 62h88v86c0 12-10 20-22 20H74c-12 0-22-8-22-20z" fill="var(--art)" />
          <path d="M52 62h88v12H52z" fill="rgba(255,255,255,.28)" />
          <rect x="50" y="56" width="92" height="10" rx="5" fill="#d9dcdf" stroke="#9aa1a7" strokeWidth="2" />
          <circle cx="76" cy="122" r="4" fill="rgba(0,0,0,.14)" />
          <circle cx="112" cy="140" r="3" fill="rgba(0,0,0,.12)" />
          <path d="M66 84v52" stroke="rgba(255,255,255,.35)" strokeWidth="6" strokeLinecap="round" />
        </g>
      )}
      {kind === "cap" && (
        <g>
          <path d="M50 120c0-50 22-78 50-78s50 28 50 78z" fill="var(--art)" />
          {[62, 74, 86, 98, 110, 122, 134].map((x) => (
            <path key={x} d={`M${x} 118Q${x + (100 - x) * 0.35} 70 100 46`} stroke="rgba(0,0,0,.12)" strokeWidth="3" fill="none" />
          ))}
          <rect x="44" y="112" width="112" height="44" rx="10" fill="var(--art)" />
          <rect x="44" y="112" width="112" height="44" rx="10" fill="rgba(0,0,0,.14)" />
          {[56, 70, 84, 98, 112, 126, 140].map((x) => (
            <rect key={x} x={x} y="116" width="5" height="36" rx="2.5" fill="rgba(255,255,255,.14)" />
          ))}
          <circle cx="100" cy="38" r="10" fill="var(--art)" />
          <circle cx="100" cy="38" r="10" fill="rgba(255,255,255,.18)" />
        </g>
      )}
      {kind === "tote" && (
        <g>
          <path d="M74 74c0-30 52-30 52 0" fill="none" stroke="#6b4429" strokeWidth="8" strokeLinecap="round" />
          <path d="M46 72h108l-8 92H54z" fill="var(--art)" />
          <path d="M46 72h108l-1 12H47z" fill="rgba(0,0,0,.12)" />
          <path d="M60 96l-2 56M140 96l2 56" stroke="rgba(255,255,255,.22)" strokeWidth="3" />
          <rect x="70" y="72" width="10" height="26" rx="3" fill="#6b4429" />
          <rect x="120" y="72" width="10" height="26" rx="3" fill="#6b4429" />
          <circle cx="100" cy="92" r="6" fill="#c3913f" stroke="#8a6427" strokeWidth="2" />
        </g>
      )}
      {kind === "notebook" && (
        <g>
          {[0, 1, 2].map((i) => (
            <g key={i} transform={`translate(${40 + i * 16} ${46 - i * 6}) rotate(${-6 + i * 6} 50 60)`}>
              <rect width="88" height="118" rx="8" fill="var(--art)" />
              <rect width="88" height="118" rx="8" fill={`rgba(255,255,255,${0.06 * i})`} />
              <rect x="4" y="0" width="3" height="118" fill="rgba(0,0,0,.15)" />
              {i === 2 && (
                <g>
                  <rect x="18" y="20" width="56" height="30" rx="3" fill="#f6f0e2" />
                  {pattern === "Grid" &&
                    [26, 34, 42].map((y) => <path key={y} d={`M20 ${y}h52`} stroke="#b8a888" strokeWidth="1" />)}
                  {pattern === "Grid" &&
                    [28, 38, 48, 58, 68].map((x) => <path key={x} d={`M${x} 22v26`} stroke="#b8a888" strokeWidth="1" />)}
                  {pattern === "Lined" &&
                    [28, 35, 42].map((y) => <path key={y} d={`M22 ${y}h48`} stroke="#b8a888" strokeWidth="1.5" />)}
                  {(pattern === "Dot" || !pattern) &&
                    [26, 34, 42].flatMap((y) =>
                      [26, 36, 46, 56, 66].map((x) => <circle key={`${x}-${y}`} cx={x} cy={y} r="1.4" fill="#a8977a" />),
                    )}
                </g>
              )}
            </g>
          ))}
        </g>
      )}
      {kind === "dripper" && (
        <g>
          <rect x="44" y="132" width="112" height="14" rx="7" fill="var(--art)" />
          <rect x="44" y="132" width="112" height="14" rx="7" fill="rgba(0,0,0,.12)" />
          <path d="M42 58h116l-30 72H72z" fill="var(--art)" />
          <path d="M42 58h116l-4 10H46z" fill="rgba(255,255,255,.25)" />
          <path d="M80 72l10 52M100 72v52M120 72l-10 52" stroke="rgba(0,0,0,.12)" strokeWidth="3" />
          <path d="M156 66c18 2 18 26 -4 30" fill="none" stroke="var(--art)" strokeWidth="9" strokeLinecap="round" />
          <path d="M156 66c18 2 18 26 -4 30" fill="none" stroke="rgba(0,0,0,.1)" strokeWidth="9" strokeLinecap="round" />
          {color === "#e9e1d0" &&
            [
              [60, 66],
              [90, 90],
              [118, 70],
              [104, 110],
              [76, 104],
              [136, 80],
            ].map(([x, y]) => <circle key={`${x}${y}`} cx={x} cy={y} r="2.2" fill="#6b5a48" />)}
        </g>
      )}
      {kind === "apron" && (
        <g>
          <path d="M78 34l-30 46M122 34l30 46" stroke="#6b4429" strokeWidth="5" strokeLinecap="round" />
          <path d="M76 34h48v34l26 12v80c0 6-4 10-10 10H60c-6 0-10-4-10-10V80l26-12z" fill="var(--art)" />
          <path d="M76 34h48v8H76z" fill="rgba(0,0,0,.1)" />
          <rect x="72" y="104" width="56" height="34" rx="4" fill="rgba(0,0,0,.1)" />
          <path d="M100 104v34" stroke="rgba(255,255,255,.3)" strokeWidth="2" strokeDasharray="4 3" />
          <path d="M80 62h40" stroke="rgba(255,255,255,.3)" strokeWidth="2" strokeDasharray="4 3" />
        </g>
      )}
      {!["mug", "cap", "tote", "notebook", "dripper", "apron"].includes(kind) && (
        <rect x="50" y="50" width="100" height="100" rx="16" fill="var(--art)" />
      )}
    </svg>
  );
}
