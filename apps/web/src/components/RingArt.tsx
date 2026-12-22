import type { ReactNode } from 'react';
import type { RingTheme } from '@towncoded/shared';

/** Four small views of a ring of land, drawn by hand in the colours of the real ones (three/ringLand.ts). */

const Sky = ({ id, from, to }: { id: string; from: string; to: string }) => (
  <>
    <defs>
      <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor={from} />
        <stop offset="1" stopColor={to} />
      </linearGradient>
    </defs>
    <rect width="160" height="104" fill={`url(#${id})`} />
  </>
);

/** A culm of bamboo with its knots. */
const Culm = ({ x, top, lean, w, c, dark }: { x: number; top: number; lean: number; w: number; c: string; dark: string }) => (
  <g fill="none">
    <path d={`M${x} 92Q${x} ${top + 30} ${x + lean} ${top}`} stroke={c} strokeWidth={w} />
    <path d={`M${x} 92Q${x} ${top + 30} ${x + lean} ${top}`} stroke={dark} strokeWidth={w + 1.4} strokeDasharray="1.6 11.4" />
  </g>
);
const spray = (x: number, y: number, s: number) =>
  [[-13, 7], [-9, 11], [-2, 13], [6, 11], [12, 6]].map(([dx, dy]) => `M${x} ${y}q${(dx! * 0.35 + 2) * s} ${dy! * 0.25 * s} ${dx! * s} ${dy! * s}q${-dx! * 0.8 * s} ${-dy! * 0.35 * s} ${-dx! * s} ${-dy! * s}`).join('');

const Bamboo = () => (
  <>
    <Sky id="ring-art-bamboo" from="#cdeac0" to="#f3f7d4" />
    <g opacity=".45">
      <Culm x={20} top={-8} lean={5} w={4} c="#a9cf86" dark="#8dbb70" />
      <Culm x={52} top={-8} lean={-3} w={4} c="#a9cf86" dark="#8dbb70" />
      <Culm x={104} top={-8} lean={4} w={4} c="#a9cf86" dark="#8dbb70" />
      <Culm x={140} top={-8} lean={-6} w={4} c="#a9cf86" dark="#8dbb70" />
    </g>
    <path d="M0 80Q40 70 82 77T160 74V104H0Z" fill="#6fa845" />
    <path d="M0 88Q50 79 90 87T160 84V104H0Z" fill="#4f8a37" />
    <path d="M70 104Q86 92 80 84Q77 80 84 77L92 77Q88 81 93 85Q102 93 100 104Z" fill="#d9cfa6" />
    <Culm x={30} top={2} lean={9} w={6} c="#a5cb52" dark="#e3e6ac" />
    <Culm x={43} top={-6} lean={4} w={7} c="#7fb347" dark="#d5e39a" />
    <Culm x={18} top={12} lean={-6} w={5} c="#c2cf5e" dark="#eceab8" />
    <Culm x={136} top={-6} lean={-8} w={7} c="#8abb49" dark="#dbe69f" />
    <Culm x={149} top={8} lean={6} w={5} c="#b9cc58" dark="#eceab8" />
    <path d={spray(38, 8, 1.2) + spray(47, 22, 1) + spray(14, 22, 1) + spray(128, 8, 1.3) + spray(152, 26, 0.9) + spray(33, 34, 0.8)} fill="#5f9c3a" />
    <g transform="translate(110 61)">
      <ellipse cx="0" cy="28" rx="13" ry="3" fill="#35682a" />
      <path d="M-7 28L-5 24H5L7 28ZM-3 24L-2.4 13H2.4L3 24ZM-7 13L-6 10H6L7 13Z" fill="#aeb5a8" />
      <rect x="-4.6" y="3" width="9.2" height="7" fill="#ffc95e" />
      <path d="M-4.6 3h1.6v7h-1.6zM3 3h1.6v7H3z" fill="#8d968a" />
      <path d="M-11 3.4Q-4 1 0-5Q4 1 11 3.4L9 4.6H-9Z" fill="#8d968a" />
    </g>
    <g fill="#fff7a8"><circle cx="70" cy="62" r="1.7" /><circle cx="96" cy="48" r="1.4" /><circle cx="60" cy="40" r="1.3" /><circle cx="122" cy="44" r="1.5" /></g>
  </>
);

const fir = (x: number, y: number, s: number) => (
  <g transform={`translate(${x} ${y}) scale(${s})`}>
    <rect x="-2.4" y="-5" width="4.8" height="7" fill="#6a4b3a" />
    <path d="M0-24L17-3Q8-6 0-2Q-8-6-17-3Z" fill="#2f6c5e" />
    <path d="M0-26L13-9Q8-7 4-10Q0-6-4-10Q-8-7-13-9Z" fill="#fff" />
    <path d="M0-37L13-17Q6-20 0-16Q-6-20-13-17Z" fill="#3b7d6c" />
    <path d="M0-39L10-23Q6-21 3-24Q0-20-3-24Q-6-21-10-23Z" fill="#fff" />
    <path d="M0-50L9-31Q4-34 0-30Q-4-34-9-31Z" fill="#478c7a" />
    <path d="M0-52L7-38Q3-36 0-39Q-3-36-7-38Z" fill="#fff" />
  </g>
);
const Snow = () => (
  <>
    <Sky id="ring-art-snow" from="#8fbbe6" to="#e2f0fb" />
    <path d="M0 64L24 40L44 58L74 32L108 62L132 44L160 66V90H0Z" fill="#b9d4ee" />
    <path d="M24 40L33 48L26 51L20 47ZM74 32L88 44L78 47L70 42L64 46ZM132 44L141 51L133 54L126 49Z" fill="#fff" />
    <path d="M0 78Q36 66 80 74T160 70V104H0Z" fill="#eef6fd" />
    {fir(26, 84, 1.05)}
    {fir(48, 80, 0.72)}
    <g transform="translate(98 86)">
      <path d="M-27 0A27 25 0 0 1 27 0Z" fill="#fdfeff" />
      <path d="M-25-9H25M-19-17H19M-10-23H10M-14-9V0M14-9V0M-20-17-22-9M-6-17V-9M6-17V-9M20-17 22-9M-2-23V-17M9-23 11-17" stroke="#b5cfe6" strokeWidth="1.3" fill="none" />
      <path d="M-10 1V-7A10 10 0 0 1 10-7V1Z" fill="#d3e4f4" />
      <path d="M-6.5 1V-6A6.5 6.5 0 0 1 6.5-6V1Z" fill="#ffb74f" />
    </g>
    <path d="M0 92Q44 82 86 90T160 86V104H0Z" fill="#fff" />
    <g transform="translate(141 92)">
      <path d="M-4 0L-8-20L-3-28L2-19L2 0Z" fill="#7cc3f2" />
      <path d="M-3-28L2-19L2 0L-2 0Z" fill="#b9e4ff" />
      <path d="M3 0L4-14L8-19L11-12L9 0Z" fill="#93d0f7" />
      <path d="M-12 0L-14-9L-11-13L-8-8L-7 0Z" fill="#a9dbfb" />
    </g>
    <g fill="#fff"><circle cx="16" cy="18" r="2.2" /><circle cx="44" cy="12" r="1.6" /><circle cx="62" cy="24" r="2" /><circle cx="92" cy="14" r="2.3" /><circle cx="118" cy="26" r="1.7" /><circle cx="146" cy="16" r="2.2" /><circle cx="78" cy="54" r="1.7" /><circle cx="128" cy="60" r="1.9" /><circle cx="8" cy="50" r="1.8" /></g>
  </>
);

const Volcano = () => (
  <>
    <Sky id="ring-art-volcano" from="#5b3350" to="#f08a55" />
    <path d="M82 24Q74 12 84 6Q80-2 92-6L112-8Q104 2 96 8Q98 18 90 24Z" fill="#8d6270" opacity=".85" />
    <path d="M50 82L78 25Q86 21 94 25L124 82Z" fill="#3a2d38" />
    <path d="M94 25L124 82H98Q92 50 94 25Z" fill="#2a2029" />
    <path d="M78 25Q86 21 94 25Q93 30 90 29Q91 44 95 52Q90 50 88 40Q85 56 89 82H80Q83 58 80 38Q76 48 72 52Q79 40 80 29Q78 28 78 25Z" fill="#ff7a24" />
    <path d="M80 25.5Q86 23 92 25.5Q86 28 80 25.5Z" fill="#ffd45e" />
    <path d="M0 78Q40 70 84 77T160 73V104H0Z" fill="#33272f" />
    <path d="M0 90Q50 82 92 88T160 85V104H0Z" fill="#241b22" />
    <g fill="none" stroke="#ff6a1c" strokeWidth="2.8" strokeLinejoin="round"><path d="M84 78L80 85L92 91L86 104M80 85L62 88L52 97L38 96M92 91L112 90L122 98L138 96" /></g>
    <g fill="none" stroke="#ffcf5a" strokeWidth="1" strokeLinejoin="round"><path d="M84 78L80 85L92 91L86 104M80 85L62 88L52 97M92 91L112 90L122 98" /></g>
    <g transform="translate(25 84)">
      <path d="M-2 0Q0-12-4-20M-1-10Q5-16 9-20" stroke="#5c4440" strokeWidth="3.4" fill="none" />
      <path d="M-18-24Q-20-34-9-34Q-5-43 4-38Q14-40 14-30Q22-24 12-20Q4-15-4-19Q-14-15-18-24Z" fill="#e0492f" />
      <path d="M-14-26Q-14-33-6-32Q-3-39 4-35Q11-36 10-29Q2-32-2-27Q-8-30-14-26Z" fill="#ff9a45" />
    </g>
    <g transform="translate(136 86)">
      <ellipse cx="0" cy="0" rx="17" ry="5.5" fill="#7d6f74" />
      <ellipse cx="0" cy="-.6" rx="13" ry="3.6" fill="#5fd0c8" />
      <path d="M-6-6Q-10-12-5-16T-5-27M3-6Q-1-12 4-17T4-30" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" fill="none" opacity=".75" />
    </g>
    <g fill="#ffd45e"><circle cx="66" cy="22" r="1.5" /><circle cx="104" cy="18" r="1.7" /><circle cx="112" cy="36" r="1.2" /><circle cx="58" cy="42" r="1.3" /><circle cx="124" cy="24" r="1.3" /></g>
  </>
);

const frond = (dx: number, dy: number, up: number) => `M0 0Q${dx * 0.5} ${up} ${dx} ${dy}Q${dx * 0.45} ${up + 7} 0 0`;
const Sea = () => (
  <>
    <Sky id="ring-art-sea" from="#6fc3ee" to="#e9f7ee" />
    <circle cx="118" cy="24" r="10" fill="#fff3c4" />
    <path d="M0 52H160V80H0Z" fill="#2fa9b8" />
    <path d="M0 60Q12 56 24 60T48 60T72 60T96 60T120 60T144 60T168 60V82H0Z" fill="#48c3c6" />
    <g transform="translate(108 70)">
      <path d="M-15 2V-24H-11V2ZM11 2V-24H15V2ZM-19-18H19V-14.5H-19Z" fill="#e2432b" />
      <path d="M-24-29Q0-24 24-29L22-23Q0-19.5-22-23Z" fill="#e2432b" />
      <path d="M-25-31Q0-25.5 25-31L24-28Q0-23-24-28Z" fill="#33303c" />
      <path d="M-20 3Q-13 0-6 3M6 3Q13 0 20 3" stroke="#eafffb" strokeWidth="1.7" fill="none" strokeLinecap="round" />
    </g>
    <path d="M0 78Q30 70 66 77T124 80T160 76V104H0Z" fill="#f4fffc" />
    <path d="M0 82Q32 74 66 81T124 84T160 80V104H0Z" fill="#efd9a5" />
    <path d="M0 95Q44 88 90 95T160 92V104H0Z" fill="#dfc387" />
    <path d="M30 92Q28 62 40 34" stroke="#b0835a" strokeWidth="5" fill="none" />
    <path d="M30 92Q28 62 40 34" stroke="#8b6241" strokeWidth="5.6" strokeDasharray="1.2 6" fill="none" />
    <g transform="translate(40 34)">
      <path d={frond(-32, 8, -16) + frond(-24, 24, -4) + frond(30, 10, -15) + frond(24, 26, -2)} fill="#3f9b4c" />
      <path d={frond(-18, -14, -18) + frond(20, -13, -18) + frond(-8, 22, 6)} fill="#6dbb52" />
      <circle cx="-2" cy="4" r="3" fill="#7a4e2d" /><circle cx="4" cy="4.5" r="2.8" fill="#8f5f38" />
    </g>
    <path d="M70 97l2.2-5 2.2 5 5.3.4-4 3.5 1.2 5-4.7-2.7-4.6 2.7 1.2-5-4.1-3.5z" fill="#ff8a4a" />
    <path d="M122 98q-9-1-9-7q3 1 4-2q3 2 5-1q2 3 5 1q1 3 4 2q0 6-9 7z" fill="#ffc9b5" />
    <path d="M122 98L117 90M122 98V88.5M122 98L127 90" stroke="#e79c86" strokeWidth=".9" />
    <path d="M58 30q4-4 7 0q3-4 7 0M80 40q3-3 5 0q2-3 5 0" stroke="#fff" strokeWidth="1.8" fill="none" strokeLinecap="round" />
  </>
);

const ART: Record<RingTheme, () => ReactNode> = { bamboo: Bamboo, snow: Snow, volcano: Volcano, sea: Sea };
export function RingArt({ theme }: { theme: RingTheme }) {
  const Art = ART[theme];
  return <svg className="ring-art" viewBox="0 0 160 104" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><Art /></svg>;
}
