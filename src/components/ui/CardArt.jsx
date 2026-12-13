/*
 * Traditional South-Indian card art: banana leaves, hanging brass lamps, brass pots of pink lotus,
 * a kuthuvilakku and a dotted kolam. Inline SVG, so it stays crisp on screen and in print.
 */
import { useId } from 'react';

const PAPER = '#f4ead8';

/** One banana leaf, base at (0,0) pointing up; `bend` curves the tip sideways. */
function Leaf({ L, W, bend = 0, rot = 0, x = 0, y = 0, tears = [], uid, k, light = false }) {
  const id = `${uid}-lf${k}`;
  const tipX = bend; const tipY = -L;
  const mid = (t) => [bend * t * t, -L * t];
  const shape = `M0 0 C ${-W} ${-L * 0.18}, ${-W * 1.05 + bend * 0.7} ${-L * 0.72}, ${tipX} ${tipY}`
    + ` C ${W * 1.05 + bend * 0.7} ${-L * 0.72}, ${W} ${-L * 0.18}, 0 0 Z`;
  const veins = [];
  for (let t = 0.06; t < 0.97; t += 0.035) {
    const [mx, my] = mid(t);
    veins.push(`M${mx} ${my} L${mx - W * 1.4} ${my - L * 0.05} M${mx} ${my} L${mx + W * 1.4} ${my - L * 0.05}`);
  }
  return (
    <g transform={`translate(${x} ${y}) rotate(${rot})`}>
      <defs>
        <clipPath id={id}><path d={shape} /></clipPath>
        <linearGradient id={`${id}g`} x1="0" x2="1" y1="0" y2="0">
          <stop offset="0" stopColor={light ? '#7cb342' : '#2e7d32'} />
          <stop offset=".48" stopColor={light ? '#9ccc65' : '#43a047'} />
          <stop offset=".52" stopColor={light ? '#689f38' : '#2e7d32'} />
          <stop offset="1" stopColor={light ? '#558b2f' : '#1b5e20'} />
        </linearGradient>
      </defs>
      <path d={`M0 0 L ${-bend * 0.02} 26`} stroke="#5d7f2a" strokeWidth={W * 0.16} strokeLinecap="round" />
      <path d={shape} fill={`url(#${id}g)`} />
      <g clipPath={`url(#${id})`}>
        <path d={veins.join(' ')} stroke={light ? '#c5e1a5' : '#a5d6a7'} strokeWidth=".55" opacity=".45" />
        {tears.map((t) => {
          const [mx, my] = mid(t.at);
          const dir = t.side === 'l' ? -1 : 1;
          return <path key={t.at + t.side} d={`M${mx + dir * W * t.depth} ${my} L${mx + dir * W * 1.5} ${my - L * 0.05}`} stroke={PAPER} strokeWidth="2.2" />;
        })}
        <path d={shape} fill="none" stroke="#1b5e20" strokeWidth="1.2" opacity=".35" />
      </g>
      <path d={`M0 0 Q ${bend * 0.45} ${-L * 0.5}, ${tipX} ${tipY}`} stroke={light ? '#f1f8e9' : '#c8e6c9'} strokeWidth="1.6" fill="none" opacity=".85" />
    </g>
  );
}

/** Banana leaves drooping out of a corner (top-left by default; mirror with CSS). */
export function BananaLeaves({ className = '' }) {
  const uid = useId().replace(/:/g, '');
  return (
    <svg className={`ca-leaves ${className}`} viewBox="0 0 220 300" aria-hidden="true">
      <g className="ca-sway">
        <Leaf uid={uid} k={0} x={4} y={6} L={250} W={30} bend={-46} rot={168} tears={[{ at: .3, side: 'r', depth: .3 }, { at: .52, side: 'l', depth: .25 }, { at: .7, side: 'r', depth: .4 }]} />
        <Leaf uid={uid} k={1} x={6} y={4} L={240} W={32} bend={56} rot={138} light tears={[{ at: .4, side: 'l', depth: .3 }, { at: .62, side: 'r', depth: .2 }, { at: .8, side: 'l', depth: .35 }]} />
        <Leaf uid={uid} k={2} x={4} y={2} L={215} W={28} bend={64} rot={108} tears={[{ at: .45, side: 'r', depth: .35 }, { at: .72, side: 'l', depth: .3 }]} />
        <Leaf uid={uid} k={3} x={2} y={0} L={150} W={22} bend={36} rot={80} light tears={[{ at: .55, side: 'l', depth: .3 }]} />
      </g>
    </svg>
  );
}

/** A brass lamp hanging from a chain, holding a pink lotus and a small flame. Sways gently. */
export function HangingLamp({ className = '', chain = 8, delay = 0 }) {
  const uid = useId().replace(/:/g, '');
  const top = chain * 9;
  return (
    <svg className={`ca-lamp ${className}`} viewBox={`0 0 60 ${top + 92}`} aria-hidden="true" style={{ '--bd': `${delay}s` }}>
      <defs>
        <linearGradient id={`${uid}b`} x1="0" x2="1">
          <stop offset="0" stopColor="#8a5a12" /><stop offset=".35" stopColor="#f3d27a" /><stop offset=".6" stopColor="#d4a02a" /><stop offset="1" stopColor="#7a4e10" />
        </linearGradient>
        <radialGradient id={`${uid}f`} cx=".5" cy=".7">
          <stop offset="0" stopColor="#fff8e1" /><stop offset=".5" stopColor="#ffca28" /><stop offset="1" stopColor="#ff6f00" />
        </radialGradient>
      </defs>
      <g className="ca-swing">
        {Array.from({ length: chain }, (_, i) => (
          <ellipse key={i} cx="30" cy={4 + i * 9} rx={i % 2 ? 1.6 : 2.6} ry="4.4" fill="none" stroke="#b8862b" strokeWidth="1.4" />
        ))}
        {/* ornamental emblem */}
        <g transform={`translate(30 ${top + 14})`}>
          {Array.from({ length: 8 }, (_, i) => (
            <path key={i} d="M0 -13 C 3 -9, 3 -6, 0 -4 C -3 -6, -3 -9, 0 -13 Z" fill={`url(#${uid}b)`} transform={`rotate(${i * 45})`} />
          ))}
          <circle r="6" fill={`url(#${uid}b)`} stroke="#7a4e10" strokeWidth=".6" />
          <circle r="2.4" fill="#b3202a" />
        </g>
        <path d={`M30 ${top + 27} v 8`} stroke="#b8862b" strokeWidth="2" />
        {/* lotus in the bowl */}
        <g transform={`translate(30 ${top + 52})`}>
          {[-50, -25, 0, 25, 50].map((a) => (
            <path key={a} d="M0 0 C -7 -6, -6 -16, 0 -22 C 6 -16, 7 -6, 0 0 Z" fill={a ? '#f48fb1' : '#ec407a'} stroke="#c2185b" strokeWidth=".6" transform={`rotate(${a})`} />
          ))}
          <ellipse cy="-24" rx="3" ry="5" fill={`url(#${uid}f)`} className="ca-flame" />
        </g>
        {/* bowl */}
        <path d={`M8 ${top + 52} Q 30 ${top + 54} 52 ${top + 52} Q 48 ${top + 70} 30 ${top + 72} Q 12 ${top + 70} 8 ${top + 52} Z`} fill={`url(#${uid}b)`} />
        <path d={`M10 ${top + 56} Q 30 ${top + 60} 50 ${top + 56}`} stroke="#fff3c4" strokeWidth=".8" fill="none" opacity=".7" />
        <path d={`M30 ${top + 72} v 8`} stroke="#b8862b" strokeWidth="1.6" />
        <circle cx="30" cy={top + 84} r="3.6" fill={`url(#${uid}b)`} />
      </g>
    </svg>
  );
}

/** Two brass pots full of pink lotus buds beside a tall kuthuvilakku (oil lamp). */
export function LotusPots({ className = '' }) {
  const uid = useId().replace(/:/g, '');
  const buds = (cx, cy, n, spread) => Array.from({ length: n }, (_, i) => {
    const a = -spread / 2 + (spread * i) / (n - 1);
    const r = 16 + (i % 3) * 7;
    const x = cx + Math.sin((a * Math.PI) / 180) * r;
    const y = cy - Math.cos((a * Math.PI) / 180) * r * 0.75;
    return { x, y, a, k: i };
  });
  const Pot = ({ x, y, s = 1 }) => (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      {[-60, -35, 35, 60].map((a) => (
        <path key={a} d="M0 0 C -6 -14, -4 -30, 0 -40 C 4 -30, 6 -14, 0 0 Z" fill="#558b2f" transform={`rotate(${a})`} />
      ))}
      {buds(0, -6, 9, 120).map(({ x: bx, y: by, a, k }) => (
        <g key={k} transform={`translate(${bx} ${by}) rotate(${a * 0.6})`}>
          <path d="M0 6 C -7 0, -6 -10, 0 -16 C 6 -10, 7 0, 0 6 Z" fill={k % 2 ? '#f06292' : '#ec407a'} />
          <path d="M0 6 C -2 -2, -2 -9, 0 -16 C 3 -9, 3 -2, 0 6 Z" fill="#f8bbd0" opacity=".7" />
          <path d="M0 -16 C -1 -13, 1 -13, 0 -16" stroke="#ad1457" strokeWidth="2" />
        </g>
      ))}
      <path d="M-26 0 Q -38 22 -26 44 Q 0 56 26 44 Q 38 22 26 0 Z" fill={`url(#${uid}b)`} />
      <rect x="-28" y="-4" width="56" height="7" rx="3" fill={`url(#${uid}b)`} stroke="#7a4e10" strokeWidth=".5" />
      {[12, 22, 32].map((yy) => <path key={yy} d={`M-33 ${yy} Q 0 ${yy + 6} 33 ${yy}`} stroke="#7a4e10" strokeWidth=".8" fill="none" opacity=".55" />)}
      <path d="M-18 8 Q -24 24 -16 38" stroke="#fff3c4" strokeWidth="2" fill="none" opacity=".55" strokeLinecap="round" />
      <rect x="-16" y="44" width="32" height="6" rx="2" fill="#9a6a16" />
    </g>
  );
  return (
    <svg className={`ca-pots ${className}`} viewBox="0 0 240 190" aria-hidden="true">
      <defs>
        <linearGradient id={`${uid}b`} x1="0" x2="1">
          <stop offset="0" stopColor="#8a5a12" /><stop offset=".3" stopColor="#f3d27a" /><stop offset=".55" stopColor="#d4a02a" /><stop offset="1" stopColor="#7a4e10" />
        </linearGradient>
        <radialGradient id={`${uid}f`} cx=".5" cy=".7">
          <stop offset="0" stopColor="#fff8e1" /><stop offset=".5" stopColor="#ffca28" /><stop offset="1" stopColor="#ff6f00" />
        </radialGradient>
      </defs>
      {/* kuthuvilakku */}
      <g transform="translate(178 0)">
        <path d="M0 36 C -3 26, 3 22, 0 14 C -2 10, 2 8, 0 4" stroke="#b8862b" strokeWidth="2.2" fill="none" />
        {[-16, 0, 16].map((dx) => <ellipse key={dx} className="ca-flame" cx={dx} cy={dx ? 36 : 30} rx="3.2" ry="6" fill={`url(#${uid}f)`} />)}
        <path d="M-22 42 Q 0 52 22 42 L 18 50 Q 0 58 -18 50 Z" fill={`url(#${uid}b)`} />
        <rect x="-3" y="54" width="6" height="88" fill={`url(#${uid}b)`} />
        {[70, 96, 122].map((yy) => <ellipse key={yy} cy={yy} rx="7" ry="3.4" fill={`url(#${uid}b)`} />)}
        <path d="M-24 186 Q -20 158 0 146 Q 20 158 24 186 Z" fill={`url(#${uid}b)`} />
        <ellipse cy="186" rx="26" ry="4" fill="#7a4e10" />
      </g>
      <Pot x={48} y={128} s={1.05} />
      <Pot x={120} y={140} s={0.85} />
    </svg>
  );
}

/** Kolam (rangoli): eight looping petals around a centre, with kumkum-red dots. */
export function Kolam({ className = '' }) {
  const petal = 'M0 -6 C 9 -12, 9 -30, 0 -36 C -9 -30, -9 -12, 0 -6 Z';
  const loop = 'M0 -30 C 6 -34, 6 -42, 0 -44 C -6 -42, -6 -34, 0 -30 Z';
  return (
    <svg className={`ca-kolam ${className}`} viewBox="-48 -48 96 96" aria-hidden="true">
      <g fill="none" stroke="#a0522d" strokeWidth="1.1" strokeLinejoin="round">
        {Array.from({ length: 8 }, (_, i) => <path key={`p${i}`} d={petal} transform={`rotate(${i * 45})`} />)}
        {Array.from({ length: 8 }, (_, i) => <path key={`l${i}`} d={loop} transform={`rotate(${i * 45 + 22.5})`} />)}
        <circle r="6" />
        <circle r="38" strokeDasharray="1.5 4.2" strokeLinecap="round" />
      </g>
      <circle r="2.4" fill="#b3202a" />
      {Array.from({ length: 8 }, (_, i) => {
        const a = ((i * 45 + 22.5) * Math.PI) / 180;
        const b = ((i * 45) * Math.PI) / 180;
        return (
          <g key={i}>
            <circle cx={Math.sin(a) * 20} cy={-Math.cos(a) * 20} r="1.7" fill="#b3202a" />
            <circle cx={Math.sin(b) * 21} cy={-Math.cos(b) * 21} r="1.2" fill="#e0a526" />
            <circle cx={Math.sin(b) * 43} cy={-Math.cos(b) * 43} r="1.6" fill="#b3202a" />
          </g>
        );
      })}
    </svg>
  );
}
