// Copyright (c) 2026 Northlatch Labs LLC. All rights reserved.
// Built-by: @projectx.sui /|\ · Co-authored-by: Claude

/**
 * Static illustrations for `/for-organisers`.
 *
 * Every section on that page states a mechanism in prose; each graphic here depicts exactly the
 * mechanism its section states, and nothing else — no mascots, no abstract decoration. All
 * geometry is stroke-drawn SVG on the page's own tokens (`--px-*`), so both themes render it
 * without a second asset. Deliberately static: the Owner's direction for this page is graphics
 * without motion, and the page's existing `data-reveal` fade is the only movement it gets.
 *
 * Colour grammar, used consistently: `--px-border` for passive structure, `--px-accent` for the
 * mechanism acting, `--px-gold` for a seal/closing moment, `--px-prize` for settlement in the
 * entrant's favour, `--px-muted` for the method being compared against.
 */

const MONO = 'ui-monospace, SFMono-Regular, Menlo, monospace';

/** Small mono label used inside the drawings. */
function L({ x, y, children, fill = 'var(--px-muted)', size = 12, anchor = 'start' }: {
  x: number; y: number; children: string; fill?: string; size?: number;
  anchor?: 'start' | 'middle' | 'end';
}) {
  return (
    <text x={x} y={y} fill={fill} fontSize={size} fontFamily={MONO} textAnchor={anchor} letterSpacing="0.08em">
      {children}
    </text>
  );
}

/**
 * HERO — what you bring and what the contract brings, converging on one receipt.
 * Left: prize / audience / licence. Right: escrow / sealed list / draw / receipt. All connectors
 * meet in a single sealed record — which is the page's whole argument in one picture.
 */
export function HeroConvergence() {
  const left = ['PRIZE', 'AUDIENCE', 'LICENCE'];
  const right = ['ESCROW', 'SEALED LIST', 'ON-CHAIN DRAW', 'RECEIPT'];
  return (
    <svg viewBox="0 0 560 400" role="img" aria-label="What you bring and what the contract brings converge into one verifiable receipt" style={{ width: '100%', height: 'auto', display: 'block' }}>
      <L x={20} y={26} size={12}>YOU BRING</L>
      {left.map((t, i) => (
        <g key={t}>
          <rect x={20} y={40 + i * 60} width={150} height={44} fill="var(--px-panel)" stroke="var(--px-border)" />
          <rect x={20} y={40 + i * 60} width={2} height={44} fill="var(--px-accent)" opacity={0.8} />
          <L x={34} y={66 + i * 60} fill="var(--px-text)">{t}</L>
          <path d={`M170,${62 + i * 60} H240 V150 H280`} stroke="var(--px-accent)" strokeWidth={1} opacity={0.5} fill="none" />
        </g>
      ))}
      <L x={540} y={26} size={12} anchor="end">THE CONTRACT BRINGS</L>
      {right.map((t, i) => (
        <g key={t}>
          <rect x={390} y={34 + i * 48} width={150} height={32} fill="var(--px-panel)" stroke="var(--px-border)" />
          {t === 'RECEIPT' && <rect x={538} y={34 + i * 48} width={2} height={32} fill="var(--px-prize)" />}
          <L x={402} y={54 + i * 48} fill="var(--px-text)">{t}</L>
          <path d={`M390,${50 + i * 48} H320 V150 H280`} stroke="var(--px-accent)" strokeWidth={1} opacity={0.5} fill="none" />
        </g>
      ))}
      {/* trunk down into the record */}
      <path d="M280,150 V250" stroke="var(--px-accent)" strokeWidth={1} opacity={0.5} />
      {/* the sealed receipt */}
      <rect x={190} y={250} width={180} height={110} fill="var(--px-panel)" stroke="var(--px-accent)" strokeWidth={1.5} />
      <path d="M206,282 H354 M206,306 H354 M206,330 H354" stroke="var(--px-border)" strokeWidth={1} />
      <rect x={344} y={340} width={10} height={10} fill="none" stroke="var(--px-gold)" strokeWidth={1.5} />
      <rect x={347} y={343} width={4} height={4} fill="var(--px-gold)" opacity={0.9} />
      <L x={280} y={382} anchor="middle" size={12}>ONE RECORD, RE-DERIVABLE BY ANYONE</L>
    </svg>
  );
}

/**
 * RULES — the method being compared: a screenshot floats free; a draw hangs on two timestamps.
 * The four contract promises sit beneath as four ticked chips.
 */
export function RulesComparison() {
  return (
    <svg viewBox="0 0 480 250" role="img" aria-label="A screenshot proves little; a verifiable draw is anchored by public timestamps" style={{ width: '100%', height: 'auto', display: 'block' }}>
      <g transform="rotate(-2 120 85)" opacity={0.55}>
        <rect x={30} y={30} width={180} height={110} fill="none" stroke="var(--px-muted)" strokeDasharray="4 4" />
        <path d="M48,60 H192 M48,84 H160" stroke="var(--px-muted)" strokeWidth={1} strokeDasharray="4 4" />
      </g>
      <L x={120} y={162} anchor="middle">A SCREENSHOT</L>
      <rect x={270} y={30} width={180} height={110} fill="var(--px-panel)" stroke="var(--px-accent)" strokeWidth={1.25} />
      <path d="M288,60 H432 M288,84 H400" stroke="var(--px-border)" strokeWidth={1} />
      <path d="M270,156 H450" stroke="var(--px-accent)" strokeWidth={1} />
      <path d="M300,150 V162 M420,150 V162" stroke="var(--px-accent)" strokeWidth={1} />
      <L x={300} y={174} anchor="middle" size={11}>SEALED</L>
      <L x={420} y={174} anchor="middle" size={11}>DRAWN</L>
      <L x={360} y={196} anchor="middle">A VERIFIABLE DRAW</L>
      {['LIST FINAL', 'DRAWN ONCE', 'CLOSED IS CLOSED', 'FREE = PAID'].map((t, i) => (
        <g key={t}>
          <rect x={22 + i * 115} y={216} width={110} height={26} fill="var(--px-panel)" stroke="var(--px-border)" />
          <rect x={22 + i * 115} y={216} width={2} height={26} fill="var(--px-prize)" />
          <L x={32 + i * 115} y={234} size={9.5} fill="var(--px-text)">{t}</L>
        </g>
      ))}
    </svg>
  );
}

/**
 * STORY — the Tuesday, as six stations on one line: create, escrow fills, equal entries, seal,
 * the number arrives from the chain, paid with the receipt remaining.
 */
export function TuesdayTimeline() {
  const stations = [80, 240, 400, 560, 720, 880];
  const labels = ['CREATE', 'ESCROW', 'EQUAL ENTRIES', 'SEAL', 'THE NUMBER', 'PAID'];
  return (
    <svg viewBox="0 0 960 220" role="img" aria-label="A competition from creation to settlement, in six steps" style={{ width: '100%', height: 'auto', display: 'block' }}>
      <path d="M40,150 H920" stroke="var(--px-border)" strokeWidth={1} />
      {stations.map((x, i) => (
        <rect key={x} x={x - 3} y={147} width={6} height={6}
          fill={i === 3 ? 'var(--px-gold)' : i === 5 ? 'var(--px-prize)' : 'var(--px-accent)'} />
      ))}
      {/* 1 create: a document opens the doors */}
      <rect x={58} y={70} width={44} height={56} fill="var(--px-panel)" stroke="var(--px-border)" />
      <rect x={58} y={70} width={44} height={3} fill="var(--px-accent)" opacity={0.8} />
      <path d="M66,86 H94 M66,98 H94 M66,110 H86" stroke="var(--px-border)" strokeWidth={1} />
      {/* 2 escrow: a pot growing in glass */}
      <path d="M212,66 V130 H268 V66" stroke="var(--px-accent)" strokeWidth={1.25} fill="none" />
      <rect x={214} y={100} width={52} height={28} fill="var(--px-accent)" opacity={0.08} />
      <path d="M214,100 H266" stroke="var(--px-accent)" strokeWidth={1} opacity={0.4} />
      {/* 3 equal entries: five identical squares, paid and free alike */}
      {[0, 1, 2, 3, 4].map((i) => (
        <rect key={i} x={365 + i * 14} y={100} width={10} height={10} fill={i === 1 || i === 4 ? 'var(--px-panel)' : 'none'} stroke="var(--px-muted)" />
      ))}
      <L x={400} y={88} anchor="middle" size={15}>=</L>
      {/* 4 seal: the list closed under gold */}
      <path d="M528,64 H592" stroke="var(--px-gold)" strokeWidth={1.5} />
      <rect x={536} y={72} width={48} height={58} fill="var(--px-panel)" stroke="var(--px-border)" />
      <path d="M546,88 H574 M546,100 H574 M546,112 H566" stroke="var(--px-border)" strokeWidth={1} />
      <rect x={570} y={116} width={10} height={10} fill="none" stroke="var(--px-gold)" strokeWidth={1.5} />
      <rect x={573} y={119} width={4} height={4} fill="var(--px-gold)" opacity={0.9} />
      {/* 5 the number: randomness reaches down from the chain, not out of an office */}
      <path d="M720,20 V58 H708 V80" stroke="var(--px-accent)" strokeWidth={1.25} fill="none" />
      <rect x={698} y={80} width={44} height={28} fill="var(--px-panel)" stroke="var(--px-accent)" />
      <text x={720} y={99} fill="var(--px-text)" fontSize={16} fontFamily={MONO} textAnchor="middle">214</text>
      {/* 6 paid, and the receipt that remains */}
      <rect x={860} y={84} width={48} height={36} fill="none" stroke="var(--px-border)" transform="translate(4 4)" />
      <rect x={860} y={84} width={48} height={36} fill="var(--px-panel)" stroke="var(--px-border)" />
      <rect x={860} y={84} width={2} height={36} fill="var(--px-prize)" />
      <text x={886} y={106} fill="var(--px-prize)" fontSize={13} fontFamily={MONO} textAnchor="middle">PAID</text>
      {stations.map((x, i) => (
        <L key={x} x={x} y={180} anchor="middle" size={11}>{labels[i]}</L>
      ))}
    </svg>
  );
}

/**
 * FOUR GUARANTEES — one pictogram per guarantee, same line grammar throughout:
 * order-on-a-timeline, a one-way arrow, a list closed under gold, a level balance.
 */
export function GuaranteeGlyphs() {
  return (
    <svg viewBox="0 0 480 96" role="img" aria-label="Four guarantees: list final before the number, drawn once, closed is closed, free equals paid" style={{ width: '100%', height: 'auto', display: 'block', maxWidth: '640px' }}>
      {/* (a) order: list locked before the number was born */}
      <g transform="translate(24,8)">
        <path d="M6,30 H42" stroke="var(--px-border)" strokeWidth={1.25} />
        <path d="M16,26 V34" stroke="var(--px-accent)" strokeWidth={1.25} />
        <rect x={12} y={14} width={8} height={8} fill="var(--px-accent)" />
        <path d="M34,26 V34" stroke="var(--px-muted)" strokeWidth={1.25} />
        <rect x={30} y={14} width={8} height={8} fill="none" stroke="var(--px-muted)" strokeWidth={1.25} />
        <L x={24} y={58} anchor="middle" size={9.5}>LIST, THEN NUMBER</L>
      </g>
      {/* (b) once: one direction, hard stop */}
      <g transform="translate(144,8)">
        <path d="M6,24 H30" stroke="var(--px-accent)" strokeWidth={1.25} />
        <path d="M26,19 L34,24 L26,29" stroke="var(--px-accent)" strokeWidth={1.25} fill="none" />
        <rect x={36} y={20} width={8} height={8} fill="var(--px-accent)" />
        <L x={24} y={58} anchor="middle" size={10}>DRAWN ONCE</L>
      </g>
      {/* (c) closed: the late entry stays out */}
      <g transform="translate(264,8)">
        <path d="M10,10 H6 V32 H10" stroke="var(--px-border)" strokeWidth={1.25} fill="none" />
        <path d="M12,14 H40 M12,21 H40 M12,28 H36" stroke="var(--px-border)" strokeWidth={1} />
        <path d="M6,34 H42" stroke="var(--px-gold)" strokeWidth={1.5} />
        <path d="M12,41 H32" stroke="var(--px-muted)" strokeWidth={1} opacity={0.4} />
        <path d="M20,37 L26,45" stroke="var(--px-muted)" strokeWidth={1.25} />
        <L x={24} y={58} anchor="middle" size={9.5}>CLOSED IS CLOSED</L>
      </g>
      {/* (d) weight: two different entries, one level beam */}
      <g transform="translate(384,8)">
        <path d="M8,20 H40" stroke="var(--px-border)" strokeWidth={1.25} />
        <path d="M24,20 V36 M18,36 H30" stroke="var(--px-border)" strokeWidth={1.25} />
        <rect x={6} y={24} width={8} height={8} fill="none" stroke="var(--px-accent)" strokeWidth={1.25} />
        <rect x={34} y={24} width={8} height={8} fill="var(--px-accent)" opacity={0.3} stroke="var(--px-accent)" strokeWidth={1.25} />
        <L x={24} y={58} anchor="middle" size={10}>FREE = PAID</L>
      </g>
    </svg>
  );
}

/**
 * RELATIONSHIP — two named boxes, a deliberate gap, exactly one port between them.
 * The separation is the picture; the single connector is everything the service supplies.
 */
export function RelationshipDiagram() {
  return (
    <svg viewBox="0 0 480 180" role="img" aria-label="You are the promoter; ProtocolX supplies only the draw" style={{ width: '100%', height: 'auto', display: 'block' }}>
      <rect x={20} y={40} width={180} height={100} fill="var(--px-panel)" stroke="var(--px-border)" />
      <L x={32} y={62} fill="var(--px-text)">YOU — PROMOTER</L>
      <path d="M32,80 H176 M32,96 H176 M32,112 H150" stroke="var(--px-border)" strokeWidth={1} />
      <L x={32} y={130} size={10}>PRIZE · ENTRANTS · LICENCE</L>
      <rect x={280} y={40} width={180} height={100} fill="var(--px-panel)" stroke="var(--px-accent)" strokeWidth={1.25} />
      <L x={292} y={62} fill="var(--px-text)">PROTOCOLX</L>
      <path d="M292,80 H436 M292,96 H420" stroke="var(--px-border)" strokeWidth={1} />
      <L x={292} y={130} size={10}>SOFTWARE. NOTHING ELSE.</L>
      <path d="M200,90 H280" stroke="var(--px-accent)" strokeWidth={1} />
      <rect x={197} y={87} width={6} height={6} fill="var(--px-accent)" />
      <rect x={277} y={87} width={6} height={6} fill="var(--px-accent)" />
      <L x={240} y={82} anchor="middle" size={11}>THE DRAW</L>
      <path d="M240,150 V166" stroke="var(--px-border)" strokeWidth={1} />
    </svg>
  );
}

/**
 * TWO AGAINST YOU — two bypass circuits routed around the organiser: refunds fire below the
 * minimum, and after the window anyone can trigger the draw. The organiser box sits in neither
 * loop — pointedly.
 */
export function BypassDiagram() {
  return (
    <svg viewBox="0 0 480 220" role="img" aria-label="Refunds and the draw both run without the organiser" style={{ width: '100%', height: 'auto', display: 'block' }}>
      <path d="M30,110 H210 M270,110 H450" stroke="var(--px-border)" strokeWidth={1} />
      <rect x={210} y={90} width={60} height={40} fill="var(--px-panel)" stroke="var(--px-border)" />
      <L x={240} y={114} anchor="middle" fill="var(--px-text)">YOU</L>
      {/* bypass A — refunds */}
      <path d="M110,110 V50 H370 V110" stroke="var(--px-prize)" strokeWidth={1.25} fill="none" />
      <path d="M365,102 L370,110 L375,102" stroke="var(--px-prize)" strokeWidth={1.25} fill="none" />
      <rect x={150} y={40} width={180} height={20} fill="var(--px-panel)" stroke="var(--px-prize)" />
      <L x={240} y={54} anchor="middle" size={10.5} fill="var(--px-prize)">BELOW MINIMUM → REFUND</L>
      {/* bypass B — anyone draws */}
      <path d="M110,110 V170 H370 V110" stroke="var(--px-accent)" strokeWidth={1.25} fill="none" />
      <path d="M365,118 L370,110 L375,118" stroke="var(--px-accent)" strokeWidth={1.25} fill="none" />
      <rect x={136} y={160} width={208} height={20} fill="var(--px-panel)" stroke="var(--px-accent)" />
      <L x={240} y={174} anchor="middle" size={10.5} fill="var(--px-accent)">WINDOW PASSED → ANYONE DRAWS</L>
    </svg>
  );
}

/**
 * ADMISSION — the three steps as a short vertical spine: the application document, the register
 * check, and the address written into on-chain blocks. Admission is the punchline, so only the
 * final block carries the accent.
 */
export function AdmissionStepper() {
  return (
    <svg viewBox="0 0 220 320" role="img" aria-label="Apply, be checked against the register, be admitted on chain" style={{ width: '100%', height: 'auto', display: 'block', maxWidth: '260px' }}>
      <path d="M30,30 V290" stroke="var(--px-border)" strokeWidth={1} />
      {[40, 150, 260].map((y) => (
        <rect key={y} x={27} y={y - 3} width={6} height={6} fill="var(--px-accent)" />
      ))}
      <rect x={56} y={20} width={48} height={60} fill="var(--px-panel)" stroke="var(--px-border)" />
      <rect x={56} y={20} width={48} height={3} fill="var(--px-accent)" opacity={0.8} />
      <path d="M64,38 H96 M64,50 H96 M64,62 H88" stroke="var(--px-border)" strokeWidth={1} />
      <L x={116} y={54}>APPLY</L>
      <rect x={56} y={120} width={110} height={60} fill="var(--px-panel)" stroke="var(--px-border)" />
      <path d="M66,136 H156 M66,166 H140" stroke="var(--px-border)" strokeWidth={1} />
      <rect x={56} y={144} width={2} height={14} fill="var(--px-prize)" />
      <path d="M66,151 H130" stroke="var(--px-border)" strokeWidth={1} />
      <path d="M140,155 L146,161 L158,143" stroke="var(--px-prize)" strokeWidth={1.5} fill="none" />
      <L x={56} y={196} size={10}>REGISTER CHECKED</L>
      {[228, 248, 268].map((y, i) => (
        <rect key={y} x={56} y={y} width={110} height={16} fill="var(--px-panel)"
          stroke={i === 2 ? 'var(--px-accent)' : 'var(--px-border)'} strokeWidth={i === 2 ? 1.25 : 1} />
      ))}
      <text x={64} y={280} fill="var(--px-text)" fontSize={11.5} fontFamily={MONO}>0x7ea2…c455</text>
      <L x={56} y={304} size={10}>ADMITTED ON-CHAIN</L>
    </svg>
  );
}

/**
 * RECEIPT — the closing slot's fallback: the record as a single tablet, gold brackets grouping
 * the two timestamps, one green mark. Real text rows live in the page; this is the object.
 */
export function ReceiptTablet() {
  return (
    <svg viewBox="0 0 480 360" role="img" aria-label="A draw receipt: sealed and drawn timestamps bracketed in gold, verified in green" style={{ width: '100%', height: 'auto', display: 'block', maxWidth: '420px' }}>
      <rect x={120} y={30} width={240} height={300} fill="var(--px-panel)" stroke="var(--px-accent)" strokeWidth={1.5} />
      <path d="M144,78 H336 M144,110 H336 M144,142 H336 M144,174 H336 M144,206 H336 M144,238 H336" stroke="var(--px-border)" strokeWidth={1} />
      <path d="M144,270 H300" stroke="var(--px-border)" strokeWidth={1} />
      {/* gold bracket grouping the two time rows */}
      <path d="M112,128 H104 V192 H112" stroke="var(--px-gold)" strokeWidth={1.5} fill="none" />
      <rect x={100} y={156} width={8} height={8} fill="var(--px-gold)" opacity={0.9} />
      {/* verification mark */}
      <polyline points="316,52 326,63 346,40" fill="none" stroke="var(--px-prize)" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" />
      <L x={240} y={352} anchor="middle" size={11}>SEALED · DRAWN · SETTLED — ONE RECORD</L>
    </svg>
  );
}
