import type { Emotion } from "@/types/debate";

type Who = "blue" | "red" | "judge";

/**
 * Expressive SVG caricatures. Eyes, brows and mouth change per emotion so states are distinguishable
 * without separate sprite files. Blue (professor) faces right, red (curly-haired woman) faces left.
 */
const BROWS: Record<Emotion, { l: string; r: string }> = {
  neutral: { l: "M58 78 Q72 72 86 77", r: "M114 77 Q128 72 142 78" },
  angry: { l: "M56 70 Q72 74 88 84", r: "M112 84 Q128 74 144 70" },
  happy: { l: "M58 74 Q72 64 86 72", r: "M114 72 Q128 64 142 74" },
  agree: { l: "M58 76 Q72 70 86 74", r: "M114 74 Q128 70 142 76" },
  thinking: { l: "M58 76 Q72 70 86 76", r: "M114 70 Q128 62 142 70" },
  surprised: { l: "M58 66 Q72 56 86 64", r: "M114 64 Q128 56 142 66" },
};

const MOUTH: Record<Emotion, string> = {
  neutral: "M84 136 Q100 140 116 136",
  angry: "M80 142 Q100 124 120 142 Q100 150 80 142 Z",
  happy: "M78 130 Q100 158 122 130 Q100 140 78 130 Z",
  agree: "M84 134 Q100 146 116 134",
  thinking: "M88 138 Q100 134 112 140",
  surprised: "M92 136 a8 10 0 1 0 16 0 a8 10 0 1 0 -16 0 Z",
};

function Eyes({ emotion }: { emotion: Emotion }) {
  if (emotion === "happy") {
    return (
      <g stroke="#1f2937" strokeWidth="4" fill="none" strokeLinecap="round">
        <path d="M64 98 Q72 90 80 98" />
        <path d="M120 98 Q128 90 136 98" />
      </g>
    );
  }
  const r = emotion === "surprised" ? 8 : 6;
  const dx = emotion === "thinking" ? 3 : 0;
  const dy = emotion === "thinking" ? -3 : 0;
  return (
    <g fill="#1f2937">
      <circle cx={72 + dx} cy={96 + dy} r={r} />
      <circle cx={128 + dx} cy={96 + dy} r={r} />
      <circle cx={74 + dx} cy={94 + dy} r={1.8} fill="#fff" />
      <circle cx={130 + dx} cy={94 + dy} r={1.8} fill="#fff" />
    </g>
  );
}

function Face({ emotion, mustache }: { emotion: Emotion; mustache?: boolean }) {
  const b = BROWS[emotion];
  return (
    <g>
      <g stroke={mustache ? "#e5e7eb" : "#1f2937"} strokeWidth="7" strokeLinecap="round" fill="none">
        <path d={b.l} />
        <path d={b.r} />
      </g>
      <Eyes emotion={emotion} />
      <path d="M100 100 Q96 116 104 120" stroke="#b45309" strokeWidth="3" fill="none" strokeLinecap="round" opacity=".6" />
      {mustache && <path d="M76 128 Q90 118 100 126 Q110 118 124 128 Q112 134 100 130 Q88 134 76 128 Z" fill="#e5e7eb" />}
      <path
        d={MOUTH[emotion]}
        stroke="#7f1d1d"
        strokeWidth="4"
        fill={emotion === "angry" || emotion === "happy" || emotion === "surprised" ? "#7f1d1d" : "none"}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {emotion === "happy" && (
        <g fill="#fb7185" opacity=".45">
          <ellipse cx="60" cy="118" rx="10" ry="6" />
          <ellipse cx="140" cy="118" rx="10" ry="6" />
        </g>
      )}
    </g>
  );
}

function Professor({ emotion }: { emotion: Emotion }) {
  return (
    <svg viewBox="0 0 200 220" role="img" aria-hidden="true" className="h-full w-full">
      <path d="M30 220 Q36 168 100 166 Q164 168 170 220 Z" fill="#8b6b4a" />
      <path d="M86 168 L100 196 L114 168 Z" fill="#f8fafc" />
      <path d="M84 176 L100 184 L84 192 Z M116 176 L100 184 L116 192 Z" fill="#2B83FF" />
      <ellipse cx="100" cy="106" rx="62" ry="68" fill="#f5c9a4" />
      <ellipse cx="38" cy="110" rx="10" ry="16" fill="#eab48b" />
      <ellipse cx="162" cy="110" rx="10" ry="16" fill="#eab48b" />
      <path d="M36 92 Q30 30 96 34 Q170 26 168 92 Q156 52 130 56 Q150 40 108 44 Q70 40 60 60 Q44 66 36 92 Z" fill="#f1f5f9" stroke="#cbd5e1" strokeWidth="2" />
      <path d="M150 50 Q180 40 176 70" stroke="#f1f5f9" strokeWidth="10" fill="none" strokeLinecap="round" />
      <Face emotion={emotion} mustache />
      <g stroke="#78350f" strokeWidth="3" fill="rgba(255,255,255,.15)">
        <circle cx="72" cy="96" r="17" />
        <circle cx="128" cy="96" r="17" />
        <path d="M89 96 L111 96" fill="none" />
      </g>
    </svg>
  );
}

function Woman({ emotion }: { emotion: Emotion }) {
  return (
    <svg viewBox="0 0 200 220" role="img" aria-hidden="true" className="h-full w-full">
      <g fill="#1c1917">
        {[[40, 70], [30, 110], [40, 150], [160, 70], [170, 110], [160, 150], [60, 36], [100, 24], [140, 36], [48, 180], [152, 180]].map(([x, y], i) => (
          <circle key={i} cx={x} cy={y} r="26" />
        ))}
      </g>
      <path d="M34 220 Q40 170 100 168 Q160 170 166 220 Z" fill="#F24B59" />
      <path d="M84 170 L100 200 L116 170 Z" fill="#111827" />
      <ellipse cx="100" cy="108" rx="58" ry="66" fill="#c98b62" />
      <path d="M44 84 Q52 40 100 42 Q150 40 156 84 Q138 58 100 62 Q62 58 44 84 Z" fill="#1c1917" />
      <circle cx="42" cy="132" r="9" fill="none" stroke="#F5BE52" strokeWidth="4" />
      <circle cx="158" cy="132" r="9" fill="none" stroke="#F5BE52" strokeWidth="4" />
      <Face emotion={emotion} />
    </svg>
  );
}

function Robot({ emotion }: { emotion: Emotion }) {
  const happy = emotion === "happy";
  const thinking = emotion === "thinking";
  return (
    <svg viewBox="0 0 200 200" role="img" aria-hidden="true" className="h-full w-full">
      <line x1="100" y1="22" x2="100" y2="44" stroke="#cbd5e1" strokeWidth="5" />
      <circle cx="100" cy="18" r="8" fill="#F5BE52" />
      <rect x="34" y="44" width="132" height="110" rx="40" fill="#f8fafc" stroke="#cbd5e1" strokeWidth="3" />
      <rect x="52" y="64" width="96" height="66" rx="24" fill="#111827" />
      {happy ? (
        <g stroke="#5eead4" strokeWidth="6" fill="none" strokeLinecap="round">
          <path d="M70 98 Q80 86 90 98" />
          <path d="M110 98 Q120 86 130 98" />
        </g>
      ) : (
        <g fill="#5eead4">
          <ellipse cx="80" cy={thinking ? 92 : 96} rx="9" ry={thinking ? 5 : 10} />
          <ellipse cx="120" cy={thinking ? 92 : 96} rx="9" ry={thinking ? 5 : 10} />
        </g>
      )}
      <path d={happy ? "M84 114 Q100 124 116 114" : "M88 116 L112 116"} stroke="#5eead4" strokeWidth="4" fill="none" strokeLinecap="round" />
      <rect x="62" y="156" width="76" height="34" rx="14" fill="#e2e8f0" />
      <circle cx="100" cy="173" r="7" fill="#2B83FF" />
    </svg>
  );
}

export function Avatar({ who, emotion }: { who: Who; emotion: Emotion }) {
  if (who === "judge") return <Robot emotion={emotion} />;
  return who === "blue" ? <Professor emotion={emotion} /> : <Woman emotion={emotion} />;
}
