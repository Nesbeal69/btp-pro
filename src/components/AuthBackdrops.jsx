// Filigranes de l'écran de connexion : traits SVG purement décoratifs, jamais lus par les lecteurs d'écran.

const range = (count, build) => Array.from({ length: count }, (_, index) => build(index));

// Panneau gauche : quadrillage de plan, grue en haut à droite, coupe technique cotée en bas à droite.
export function CraneBackdrop() {
  const jib = range(14, i => `M${20 + i * 19} 92 l9.5 -18 l9.5 18`).join(' ');
  const mast = range(12, i => `M300 ${140 + i * 24} l26 24 M326 ${140 + i * 24} l-26 24 M300 ${140 + i * 24} h26`).join(' ');
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
      <div className="absolute inset-0 bg-[linear-gradient(to_right,rgb(148_163_184/0.07)_1px,transparent_1px),linear-gradient(to_bottom,rgb(148_163_184/0.07)_1px,transparent_1px)] bg-[size:44px_44px]" />

      <svg viewBox="0 0 400 440" fill="none" stroke="currentColor" strokeWidth="1.4" className="absolute -right-4 top-8 hidden w-[72%] max-w-md text-slate-400/25 mask-b-from-55% lg:block">
        {/* Flèche, contre-flèche et haubans */}
        <path d={`M20 92 H400 M30 74 H292 M20 92 L30 74 ${jib}`} />
        <path d="M313 16 L60 74 M313 16 L180 74 M313 16 L400 78 M304 74 L313 16 L322 74" />
        <path d="M334 78 H400 M346 78 V92 M364 78 V92 M382 78 V92 M372 92 h28 v26 h-28 z" />
        {/* Cabine et mât */}
        <path d="M292 92 h42 v36 h-34 l-8 -12 z M298 100 h14 v14 h-14 z M296 128 h34 v12 h-34 z" />
        <path d={`M300 140 V440 M326 140 V440 ${mast}`} />
        {/* Chariot et crochet */}
        <path d="M196 92 h22 v9 h-22 z M202 101 V148 M212 101 V148 M200 148 h14 v10 l-7 8 l-7 -8 z M207 166 v6 a7 7 0 1 1 -7 7" />
      </svg>

      <svg viewBox="0 0 400 260" fill="none" stroke="currentColor" strokeWidth="1.4" className="absolute -bottom-2 right-0 hidden w-[62%] max-w-sm text-slate-400/25 lg:block">
        <path d="M400 20 H286 V260 M400 28 H294 V260 M286 72 H156 V260 M286 80 H164 V260 M156 164 H70 V260 M156 172 H78 V260 M164 164 H286 M164 172 H286" />
        <path d="M206 134 h48 v14 h-48 z M214 148 v16 M246 148 v16" />
        <path d={range(13, i => `M${164 + i * 9.4} 214 l9.4 -42`).join(' ')} strokeWidth="0.9" />
        <path d="M164 214 H286" />
        {/* Cotes */}
        <path d="M322 36 V164 M318 44 l4 -8 l4 8 M318 156 l4 8 l4 -8 M340 36 V260 M172 112 h42 M180 108 l-8 4 l8 4 M206 108 l8 4 l-8 4" strokeWidth="0.9" />
        <path d="M286 0 V20 M156 50 V72 M50 164 H70" strokeDasharray="4 4" strokeWidth="0.9" />
      </svg>

      <svg viewBox="0 0 200 200" fill="none" stroke="currentColor" className="absolute -bottom-24 -left-24 hidden w-64 text-slate-400/20 lg:block">
        <circle cx="100" cy="100" r="96" strokeDasharray="5 5" />
      </svg>
    </div>
  );
}

// Panneau droit : ossature d'immeuble en construction, vue d'angle, en bas à droite.
export function BuildingBackdrop() {
  const floors = [150, 300, 450];
  return (
    <svg aria-hidden="true" viewBox="0 0 480 600" fill="none" stroke="currentColor" strokeWidth="1.2" className="pointer-events-none absolute bottom-0 -right-16 hidden h-[88%] max-h-[46rem] text-slate-400/35 mask-l-from-35% mask-l-to-80% md:block">
      {/* Poteaux : arête centrale puis fuyantes */}
      <path d="M306 70 L332 56 L358 70 V600 H306 Z" fill="white" fillOpacity="0.55" />
      <path d="M332 56 V600 M312 66 V0 M324 60 V-20 M340 60 V8 M352 66 V20" />
      <path d="M190 190 V600 M206 184 V600 M90 330 V600 M104 326 V600 M440 100 V600 M456 108 V600" />
      {/* Planchers */}
      {floors.map(y => (
        <g key={y}>
          <path d={`M332 ${y} L0 ${y + 96} V${y + 114} L332 ${y + 20} L480 ${y + 66} V${y + 46} Z`} fill="white" fillOpacity="0.7" />
          <path d={`M332 ${y} V${y + 20} M332 ${y - 12} L60 ${y + 66} M332 ${y - 12} L480 ${y + 32}`} />
        </g>
      ))}
      {/* Traits de construction */}
      <path d="M332 90 L120 170 M332 90 L480 140 M206 210 L306 420 M306 210 L206 420 M358 220 L440 400 M440 220 L358 400 M110 380 L190 560" strokeWidth="0.7" />
      <path d="M150 540 L290 510 V600 M150 540 V600 M160 548 L280 522 V600 M160 548 V600" />
      <path d="M0 520 L480 380 M40 600 L40 200 M260 600 V120 M400 600 V60" strokeWidth="0.6" strokeOpacity="0.6" />
    </svg>
  );
}
