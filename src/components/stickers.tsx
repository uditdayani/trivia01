import { useId } from "react";

/** The six tier animals, most often seen to most rarely seen. */
export type Animal =
  "yak" | "goat" | "bear" | "muskdeer" | "redpanda" | "snowleopard";

const TILT: Record<Animal, number> = {
  yak: -4,
  goat: 3,
  bear: -2,
  muskdeer: 4,
  redpanda: -3,
  snowleopard: 2,
};

/**
 * A die-cut sticker of a tier animal. The white edge and shadow come from an
 * SVG filter over the drawing, so every animal gets the same cut line.
 */
export function AnimalSticker({
  animal,
  className = "",
  dim = false,
  tilt = true,
}: {
  animal: Animal;
  className?: string;
  /** greyed out, for tiers not reached */
  dim?: boolean;
  tilt?: boolean;
}) {
  const id = useId().replace(/:/g, "");
  return (
    <svg
      viewBox="-8 -8 116 116"
      className={className}
      aria-hidden="true"
      style={{
        transform: tilt ? `rotate(${TILT[animal]}deg)` : undefined,
        filter: dim ? "grayscale(1) brightness(0.8)" : undefined,
        opacity: dim ? 0.5 : undefined,
      }}
    >
      <defs>
        <filter id={`cut${id}`} x="-20%" y="-20%" width="140%" height="140%">
          <feMorphology
            in="SourceAlpha"
            operator="dilate"
            radius="4.5"
            result="edge"
          />
          <feFlood floodColor="#f7f6f1" />
          <feComposite in2="edge" operator="in" result="paper" />
          <feOffset in="edge" dy="3" result="drop" />
          <feFlood floodColor="#05080f" floodOpacity="0.45" />
          <feComposite in2="drop" operator="in" result="shadow" />
          <feMerge>
            <feMergeNode in="shadow" />
            <feMergeNode in="paper" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>
      <g filter={`url(#cut${id})`}>{ART[animal]}</g>
    </svg>
  );
}

function Eye({ x, y, r = 2.6 }: { x: number; y: number; r?: number }) {
  return (
    <>
      <circle cx={x} cy={y} r={r} fill="#100b08" />
      <circle cx={x + r * 0.35} cy={y - r * 0.4} r={r * 0.35} fill="#fff" />
    </>
  );
}

const ART: Record<Animal, React.ReactNode> = {
  yak: (
    <>
      {/* horns */}
      <path d="M31 36 C17 34 8 25 11 10 C15 20 22 26 33 28 Z" fill="#e4d6b6" />
      <path d="M69 36 C83 34 92 25 89 10 C85 20 78 26 67 28 Z" fill="#e4d6b6" />
      <path d="M11 10 C11 14 12 17 14 19 L16 16 Z" fill="#9c8b6c" />
      <path d="M89 10 C89 14 88 17 86 19 L84 16 Z" fill="#9c8b6c" />
      {/* ears */}
      <ellipse
        cx="21"
        cy="46"
        rx="10"
        ry="4.5"
        transform="rotate(-14 21 46)"
        fill="#2c1f19"
      />
      <ellipse
        cx="79"
        cy="46"
        rx="10"
        ry="4.5"
        transform="rotate(14 79 46)"
        fill="#2c1f19"
      />
      {/* head */}
      <path
        d="M31 30 C40 23 60 23 69 30 C76 41 73 59 67 71 C63 80 58 86 50 86 C42 86 37 80 33 71 C27 59 24 41 31 30 Z"
        fill="#3e2d24"
      />
      {/* shaggy fringe and beard */}
      <path
        d="M30 33 C38 25 62 25 70 33 L67 46 L63 39 L59 48 L55 39 L50 49 L45 39 L41 48 L37 39 L33 46 Z"
        fill="#2a1d17"
      />
      <path
        d="M36 76 L39 93 L44 85 L47 97 L50 87 L53 97 L56 85 L61 93 L64 76 Z"
        fill="#2a1d17"
      />
      {/* muzzle */}
      <ellipse cx="50" cy="75" rx="13" ry="8.5" fill="#5d4a3e" />
      <ellipse cx="45" cy="76" rx="2.2" ry="1.5" fill="#1a110d" />
      <ellipse cx="55" cy="76" rx="2.2" ry="1.5" fill="#1a110d" />
      <Eye x={39} y={56} />
      <Eye x={61} y={56} />
    </>
  ),
  goat: (
    <>
      {/* horns */}
      <path d="M43 27 C41 16 36 9 28 6 C35 13 37 20 37 29 Z" fill="#26272b" />
      <path d="M57 27 C59 16 64 9 72 6 C65 13 63 20 63 29 Z" fill="#26272b" />
      {/* ears */}
      <path
        d="M38 36 C28 30 18 31 13 36 C20 41 29 42 38 41 Z"
        fill="#e7e1d4"
        stroke="#a9a293"
        strokeWidth="1.4"
      />
      <path
        d="M62 36 C72 30 82 31 87 36 C80 41 71 42 62 41 Z"
        fill="#e7e1d4"
        stroke="#a9a293"
        strokeWidth="1.4"
      />
      <path d="M33 37 C27 35 22 35 19 37 C23 39 28 39 33 39 Z" fill="#cfa79a" />
      <path d="M67 37 C73 35 78 35 81 37 C77 39 72 39 67 39 Z" fill="#cfa79a" />
      {/* head */}
      <path
        d="M37 26 C43 21 57 21 63 26 C67 37 65 51 61 63 C58 73 56 80 50 82 C44 80 42 73 39 63 C35 51 33 37 37 26 Z"
        fill="#f2eee5"
        stroke="#a9a293"
        strokeWidth="1.4"
      />
      <path
        d="M50 22 C57 22 63 26 63 26 C67 37 65 51 61 63 C58 73 56 80 50 82 Z"
        fill="#ddd6c7"
      />
      {/* beard */}
      <path
        d="M43 77 C45 89 48 96 50 99 C52 96 55 89 57 77 Z"
        fill="#e3dccd"
        stroke="#a9a293"
        strokeWidth="1.4"
      />
      {/* nose */}
      <path
        d="M45 73 Q50 70 55 73 Q53 79 50 79 Q47 79 45 73 Z"
        fill="#4a4440"
      />
      <Eye x={43} y={46} r={2.4} />
      <Eye x={57} y={46} r={2.4} />
    </>
  ),
  bear: (
    <>
      {/* shoulders and the white chest crescent of a Himalayan black bear */}
      <path d="M14 100 Q16 74 50 72 Q84 74 86 100 Z" fill="#1e1d22" />
      <path d="M27 84 Q50 99 73 84 L70 81 Q50 93 30 81 Z" fill="#f1eee5" />
      {/* ears */}
      <circle cx="28" cy="29" r="11" fill="#1e1d22" />
      <circle cx="72" cy="29" r="11" fill="#1e1d22" />
      <circle cx="28" cy="29" r="5.5" fill="#3c383e" />
      <circle cx="72" cy="29" r="5.5" fill="#3c383e" />
      {/* head */}
      <ellipse cx="50" cy="52" rx="29" ry="26" fill="#1e1d22" />
      <ellipse cx="50" cy="63" rx="14" ry="11" fill="#c7a27a" />
      <path
        d="M43 57 Q50 53 57 57 Q54 64 50 64 Q46 64 43 57 Z"
        fill="#0f0f12"
      />
      <path
        d="M50 64 L50 68 M45 69 Q50 73 55 69"
        stroke="#6b4f37"
        strokeWidth="1.6"
        fill="none"
        strokeLinecap="round"
      />
      <circle cx="39" cy="46" r="3.8" fill="#3b3230" />
      <circle cx="61" cy="46" r="3.8" fill="#3b3230" />
      <Eye x={39} y={46} r={2.3} />
      <Eye x={61} y={46} r={2.3} />
    </>
  ),
  muskdeer: (
    <>
      {/* big rounded ears */}
      <ellipse
        cx="27"
        cy="31"
        rx="8.5"
        ry="16"
        transform="rotate(-38 27 31)"
        fill="#7a6550"
      />
      <ellipse
        cx="73"
        cy="31"
        rx="8.5"
        ry="16"
        transform="rotate(38 73 31)"
        fill="#7a6550"
      />
      <ellipse
        cx="28"
        cy="32"
        rx="4.5"
        ry="11"
        transform="rotate(-38 28 32)"
        fill="#d2bea3"
      />
      <ellipse
        cx="72"
        cy="32"
        rx="4.5"
        ry="11"
        transform="rotate(38 72 32)"
        fill="#d2bea3"
      />
      {/* head */}
      <path
        d="M35 30 C42 23 58 23 65 30 C69 41 65 55 59 67 C56 75 53 81 50 81 C47 81 44 75 41 67 C35 55 31 41 35 30 Z"
        fill="#8c7358"
      />
      <path
        d="M43 66 C45 74 48 81 50 81 C52 81 55 74 57 66 C54 70 46 70 43 66 Z"
        fill="#b59c7e"
      />
      <path
        d="M50 25 L50 60"
        stroke="#6f5a45"
        strokeWidth="5"
        strokeLinecap="round"
        opacity="0.6"
      />
      {/* the tusks that give a male musk deer away */}
      <path
        d="M46 79 C44.5 84 44.5 89 47 93 C47 88 47.5 83 48.5 79 Z"
        fill="#f4f0e6"
        stroke="#8c7358"
        strokeWidth="0.8"
      />
      <path
        d="M54 79 C55.5 84 55.5 89 53 93 C53 88 52.5 83 51.5 79 Z"
        fill="#f4f0e6"
        stroke="#8c7358"
        strokeWidth="0.8"
      />
      <ellipse cx="50" cy="78" rx="4.5" ry="3.2" fill="#2a211a" />
      <Eye x={41} y={46} r={3.4} />
      <Eye x={59} y={46} r={3.4} />
    </>
  ),
  redpanda: (
    <>
      {/* ears with white rims */}
      <path d="M19 40 C14 21 29 10 41 23 Z" fill="#f4efe6" />
      <path d="M81 40 C86 21 71 10 59 23 Z" fill="#f4efe6" />
      <path d="M24 35 C22 24 30 18 37 25 Z" fill="#7d2b12" />
      <path d="M76 35 C78 24 70 18 63 25 Z" fill="#7d2b12" />
      {/* head */}
      <ellipse cx="50" cy="54" rx="31" ry="25" fill="#c4521f" />
      {/* white mask */}
      <ellipse cx="27" cy="60" rx="8" ry="7" fill="#f4efe6" />
      <ellipse cx="73" cy="60" rx="8" ry="7" fill="#f4efe6" />
      <ellipse cx="50" cy="67" rx="14" ry="10" fill="#f4efe6" />
      <ellipse cx="40" cy="39" rx="4.5" ry="3" fill="#f4efe6" />
      <ellipse cx="60" cy="39" rx="4.5" ry="3" fill="#f4efe6" />
      {/* tear marks */}
      <path
        d="M40 49 C37 55 35 61 34 66 L38.5 66 C40 60 42 55 44 51 Z"
        fill="#6e2510"
      />
      <path
        d="M60 49 C63 55 65 61 66 66 L61.5 66 C60 60 58 55 56 51 Z"
        fill="#6e2510"
      />
      <path
        d="M45 62 Q50 59 55 62 Q52 67 50 67 Q48 67 45 62 Z"
        fill="#1a1110"
      />
      <path
        d="M50 67 L50 70 M46 71 Q50 74 54 71"
        stroke="#6e2510"
        strokeWidth="1.4"
        fill="none"
        strokeLinecap="round"
      />
      <Eye x={41} y={49} r={2.8} />
      <Eye x={59} y={49} r={2.8} />
    </>
  ),
  snowleopard: (
    <>
      {/* ears */}
      <circle
        cx="25"
        cy="31"
        r="10"
        fill="#d6d2ca"
        stroke="#8d8880"
        strokeWidth="1.4"
      />
      <circle
        cx="75"
        cy="31"
        r="10"
        fill="#d6d2ca"
        stroke="#8d8880"
        strokeWidth="1.4"
      />
      <circle cx="25" cy="31" r="5" fill="#9b9287" />
      <circle cx="75" cy="31" r="5" fill="#9b9287" />
      {/* head, wide and low like a big cat's */}
      <ellipse
        cx="50"
        cy="56"
        rx="34"
        ry="29"
        fill="#e2ded6"
        stroke="#8d8880"
        strokeWidth="1.4"
      />
      <ellipse cx="50" cy="71" rx="15" ry="11" fill="#f4f2ed" />
      {/* broken rosettes and forehead spots */}
      <g
        fill="none"
        stroke="#4d4c52"
        strokeWidth="2.2"
        strokeDasharray="5 3"
        strokeLinecap="round"
      >
        <circle cx="35" cy="38" r="4.4" />
        <circle cx="65" cy="38" r="4.4" />
        <circle cx="24" cy="54" r="4" />
        <circle cx="76" cy="54" r="4" />
        <circle cx="27" cy="69" r="3.4" />
        <circle cx="73" cy="69" r="3.4" />
      </g>
      <g fill="#4d4c52">
        <circle cx="45" cy="33" r="1.9" />
        <circle cx="55" cy="33" r="1.9" />
        <circle cx="50" cy="38" r="1.7" />
        <circle cx="44" cy="41" r="1.4" />
        <circle cx="56" cy="41" r="1.4" />
        <circle cx="50" cy="30" r="1.4" />
      </g>
      {/* pale eyes with dark lining */}
      <path
        d="M33 54 Q39 48 46 53 Q40 58 33 54 Z"
        fill="#b8c7a2"
        stroke="#2f2f33"
        strokeWidth="1.6"
      />
      <path
        d="M67 54 Q61 48 54 53 Q60 58 67 54 Z"
        fill="#b8c7a2"
        stroke="#2f2f33"
        strokeWidth="1.6"
      />
      <ellipse cx="39.5" cy="53" rx="1.3" ry="2.6" fill="#151515" />
      <ellipse cx="60.5" cy="53" rx="1.3" ry="2.6" fill="#151515" />
      <path d="M45 64 L55 64 L50 69.5 Z" fill="#c98a86" />
      <path
        d="M50 69.5 L50 72.5 Q46.5 75 43 73 M50 72.5 Q53.5 75 57 73"
        stroke="#5f5c58"
        strokeWidth="1.5"
        fill="none"
        strokeLinecap="round"
      />
    </>
  ),
};
