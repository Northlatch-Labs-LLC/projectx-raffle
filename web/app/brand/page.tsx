// Copyright (c) 2026 Northlatch Labs LLC. All rights reserved.
// Built-by: @projectx.sui /|\ · Co-authored-by: Claude
import type { Metadata } from 'next';
import { v3Fonts } from '../v3/fonts';
import { V3Crumbs, V3Footer, V3Nav } from '../v3/Chrome';
import { V3EmblemBorder } from '../v3/Emblem';
import s from '../v3.module.css';

/**
 * The public brand page, per the approved comp (`Brand Assets.dc.html`, Owner-directed
 * 2026-08-27): the Draw Vault identity — mark, emblem, colour, type, voice, motifs — published
 * the way the rest of the record is published, with the files there for anyone who writes about
 * a draw. One deliberate divergence from the comp: its type section predates the sitewide
 * Fraunces decision, so the section below documents the type system the site actually ships
 * (Fraunces display · Instrument Sans UI/body · IBM Plex Mono for the chain), not the
 * all-Instrument system the comp froze earlier that day.
 */

const TITLE = 'Brand';
const DESCRIPTION =
  'The ProtocolX identity: the Draw Vault mark, the live-contract emblem, colours, type and voice — with the asset files, for anyone who writes about a draw.';

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  openGraph: { siteName: 'ProtocolX', locale: 'en_US', type: 'website', title: `${TITLE} — ProtocolX`, description: DESCRIPTION },
  twitter: { card: 'summary_large_image', title: `${TITLE} — ProtocolX`, description: DESCRIPTION },
};

const label: React.CSSProperties = {
  fontFamily: 'var(--v3-mono), monospace',
  fontSize: 11,
  letterSpacing: '0.18em',
  color: 'var(--v3-soft)',
  marginBottom: 16,
};

const card: React.CSSProperties = {
  background: 'var(--v3-panel)',
  border: '1px solid var(--v3-line-2)',
  borderRadius: 16,
};

function Swatch({ bg, name, note, framed = false }: { bg: string; name: string; note: string; framed?: boolean }) {
  return (
    <div style={{ display: 'grid', gap: 10, alignContent: 'start' }}>
      <div style={{ height: 110, borderRadius: 12, background: bg, border: framed ? '1px solid var(--v3-x2)' : undefined }} />
      <div style={{ fontWeight: 600, fontSize: 13 }}>{name}</div>
      <div className={s.mono} style={{ fontSize: 11, color: 'var(--v3-soft)', whiteSpace: 'pre-line' }}>{note}</div>
    </div>
  );
}

export default function BrandPage() {
  return (
    <div className={`${s.page} ${v3Fonts}`}>
      <V3Nav active={null} />
      <V3Crumbs here="brand" />

      <header className={s.wrap} style={{ padding: '44px 32px 56px', width: '100%' }}>
        <p className={s.kicker}>Identity</p>
        <h1 className={s.h1} style={{ fontSize: 'clamp(34px, 4.5vw, 50px)', margin: '0 0 14px' }}>
          The mark of a draw <em className={s.em}>run in glass.</em>
        </h1>
        <p className={s.body} style={{ margin: 0, maxWidth: '62ch' }}>
          The Draw Vault: a rounded vault holds four entrants; the gold seal closes the list over the top edge;
          the centre turns gold when randomness picks the winner — the dice-five that pays out. Protocol, secured
          funds, an immutable seal, a random draw, a winner — one mark.
        </p>
      </header>

      {/* 01 · THE MARK */}
      <section className={s.wrap} style={{ paddingBottom: 72, width: '100%' }}>
        <div style={label}>01 · THE MARK</div>
        <div className={s.brandGridMark}>
          <div style={{ ...card, background: 'radial-gradient(60% 70% at 50% 42%, var(--v3-mint-tint), transparent 70%), var(--v3-panel)', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: '44px 20px', gap: 20 }}>
            <V3EmblemBorder size={230} />
            <div className={s.mono} style={{ fontSize: 11, letterSpacing: '0.16em', color: 'var(--v3-soft)', textAlign: 'center' }}>
              EMBLEM · THE CONTRACT ADDRESS IS THE VAULT&rsquo;S BORDER
            </div>
          </div>
          <div style={{ ...card, padding: 30, display: 'grid', gap: 12, alignContent: 'center', fontSize: 13.5, color: 'var(--v3-soft)' }}>
            <div className={s.mono} style={{ fontSize: 11, letterSpacing: '0.16em', marginBottom: 4 }}>WHAT IT SAYS</div>
            <div><strong style={{ color: 'var(--v3-mint)' }}>The chain-block frame</strong> — the vault is built of blocks: blockchain securing the funds</div>
            <div><strong style={{ color: 'var(--v3-gold)' }}>The seal bar</strong> — the list closed over the vault&rsquo;s opening, immutable</div>
            <div><strong style={{ color: 'var(--v3-mint)' }}>Four dots</strong> — the entrants, equal weight</div>
            <div><strong style={{ color: 'var(--v3-gold)' }}>The gold centre</strong> — the winner, picked by randomness: a dice-five</div>
            <div><strong style={{ color: 'var(--v3-mint)' }}>The address border</strong> — the live draw contract, 0x44a9… on Sui mainnet, is the vault&rsquo;s own border</div>
          </div>
          {/* Deliberately literal: this card exhibits the mark on a light surface in both themes. */}
          <div style={{ background: '#e8f1f2', borderRadius: 16, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: '30px 20px', gap: 16 }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/brand/protocolx-mark-light.svg" alt="The Draw Vault mark, light-surface colourway" style={{ width: 96, height: 96 }} />
            <div style={{ fontWeight: 600, fontSize: 22, color: '#04161d' }}>protocol<em style={{ color: '#0f6f63', fontStyle: 'normal' }}>x</em></div>
            <div className={s.mono} style={{ fontSize: 11, letterSpacing: '0.16em', color: '#5c6f74' }}>LIGHT SURFACES</div>
          </div>
        </div>
        <div className={s.brandGridRow} style={{ marginTop: 20 }}>
          <div style={{ ...card, padding: 28, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 20, flexWrap: 'wrap' }}>
            {/* eslint-disable @next/next/no-img-element */}
            <img src="/icons/icon-512.png" style={{ width: 64, height: 64, borderRadius: 15 }} alt="App icon, 512px" />
            <img src="/icons/icon-192.png" style={{ width: 48, height: 48, borderRadius: 11 }} alt="App icon, 192px" />
            <img src="/icons/favicon-32.png" style={{ width: 32, height: 32, borderRadius: 7 }} alt="Favicon, 32px" />
            <img src="/icons/favicon-16.png" style={{ width: 16, height: 16, borderRadius: 4 }} alt="Favicon, 16px — the simplified mark" />
            <img src="/brand/protocolx-mark-mono-white.svg" style={{ width: 40, height: 40 }} alt="Mono-white mark" />
            {/* eslint-enable @next/next/no-img-element */}
          </div>
          <div style={{ ...card, padding: '24px 28px', display: 'grid', gap: 6, alignContent: 'center', fontFamily: 'var(--v3-mono), monospace', fontSize: 11.5, color: 'var(--v3-soft)' }}>
            <div style={{ letterSpacing: '0.16em', marginBottom: 6, color: 'var(--v3-mint)' }}>ASSET FILES</div>
            <div><a href="/brand/protocolx-emblem-border-live.svg">protocolx-emblem-border-live.svg</a> · <span style={{ color: 'var(--v3-gold)' }}>primary — address is the border</span></div>
            <div><a href="/brand/protocolx-emblem-live.svg">protocolx-emblem-live.svg</a> · <span style={{ color: 'var(--v3-bright)' }}>orbit ring</span></div>
            <div><a href="/brand/protocolx-mark.svg">protocolx-mark.svg</a> · <a href="/brand/protocolx-mark-light.svg">light</a> · <a href="/brand/protocolx-mark-mono-white.svg">mono-white</a></div>
            <div><a href="/icons/icon-512.png">icon-512</a> · <a href="/icons/icon-192.png">192</a> · <a href="/icons/favicon-32.png">favicon-32</a> · <a href="/icons/favicon-16.png">16</a> · <a href="/favicon.ico">favicon.ico</a></div>
          </div>
          <div style={{ ...card, padding: 28, display: 'flex', flexDirection: 'column', justifyContent: 'center', gap: 10 }}>
            <div className={s.mono} style={{ fontSize: 11, letterSpacing: '0.16em', color: 'var(--v3-soft)' }}>RULES</div>
            <p style={{ fontSize: 13.5, lineHeight: 1.6, color: 'var(--v3-soft)', margin: 0 }}>
              Below 32px use the simplified mark — vault + winner only. Clearspace equals one dot&rsquo;s diameter on
              all sides. Never rotate, recolor, add gradients, or put the mark on aqua.
            </p>
          </div>
        </div>
      </section>

      {/* 02 · COLOR */}
      <section className={s.wrap} style={{ paddingBottom: 72, width: '100%' }}>
        <div style={label}>02 · COLOR</div>
        <div className={s.brandSwatches}>
          <Swatch bg="#04161d" name="Abyss" note={'#04161D\nbackground'} framed />
          <Swatch bg="#06202b" name="Deep Glass" note={'#06202B\npanels'} framed />
          <Swatch bg="#082430" name="Vault" note={'#082430\ncards'} framed />
          <Swatch bg="#6be8d8" name="Aqua Glass" note={'#6BE8D8\nthe brand accent'} />
          <Swatch bg="#e8c476" name="Seal Gold" note={'#E8C476\nseals · winners'} />
          <Swatch bg="#4cbb8a" name="Settle Green" note={'#4CBB8A\nsettled · refunds'} />
          <Swatch bg="#e8f1f2" name="Ice" note={'#E8F1F2\ntext · light bg'} />
        </div>
        <div style={{ display: 'flex', gap: 24, marginTop: 18, fontSize: 13, color: 'var(--v3-soft)', flexWrap: 'wrap' }}>
          <span><strong style={{ color: 'var(--v3-ink)' }}>Mist #9FB8BD</strong> — secondary text</span>
          <span><strong style={{ color: 'var(--v3-ink)' }}>Ratio</strong> — abyss everywhere, aqua sparingly, gold only where something is sealed or won, green only where something settled.</span>
        </div>
      </section>

      {/* 03 · TYPE */}
      <section className={`${s.wrap} ${s.brandGridType}`} style={{ paddingBottom: 72, width: '100%' }}>
        <div style={{ ...card, padding: 32 }}>
          <div style={{ ...label, marginBottom: 20 }}>03 · TYPE · FRAUNCES + INSTRUMENT SANS</div>
          <div className={s.h2} style={{ marginBottom: 10 }}>
            The raffle that runs <em className={s.em}>in public.</em>
          </div>
          <div style={{ fontSize: 16, color: 'var(--v3-body)', lineHeight: 1.6, marginBottom: 18 }}>
            Fraunces carries display — the promise voice, engraved against the abyss. Instrument Sans carries
            everything a hand touches. Italic reserved for the emphasized clause — one per headline, in aqua.
          </div>
          <div style={{ display: 'flex', gap: 26, fontSize: 13, color: 'var(--v3-soft)', flexWrap: 'wrap' }}>
            <span style={{ fontFamily: 'var(--v3-display), serif', fontWeight: 560 }}>Fraunces 560 — headlines</span>
            <span style={{ fontWeight: 600 }}>600 Semibold — labels</span>
            <span style={{ fontWeight: 500 }}>500 Medium — buttons, nav</span>
            <span>400 Regular — body</span>
            <span style={{ fontStyle: 'italic', color: 'var(--v3-mint)' }}>italic — the turn of phrase</span>
          </div>
        </div>
        <div style={{ ...card, padding: 32 }}>
          <div style={{ ...label, marginBottom: 20 }}>IBM PLEX MONO</div>
          <div className={s.mono} style={{ fontSize: 14, lineHeight: 2, color: 'var(--v3-soft)' }}>
            <div>0x44a9…0a6a · <span style={{ color: 'var(--v3-mint)' }}>addresses</span></div>
            <div>22:00:06 · <span style={{ color: 'var(--v3-mint)' }}>timestamps</span></div>
            <div>LIVE · SUI MAINNET · <span style={{ color: 'var(--v3-mint)' }}>status</span></div>
            <div>01 02 03 · <span style={{ color: 'var(--v3-mint)' }}>step numbers</span></div>
          </div>
          <p style={{ fontSize: 13, lineHeight: 1.6, color: 'var(--v3-soft)', margin: '14px 0 0' }}>
            Mono is the voice of the chain — anything read from it, and nothing else, is set in mono.
          </p>
        </div>
      </section>

      {/* 04 · VOICE + 05 · MOTIFS */}
      <section className={`${s.wrap} ${s.brandGridVoice}`} style={{ paddingBottom: 88, width: '100%' }}>
        <div style={{ ...card, padding: 32 }}>
          <div style={{ ...label, marginBottom: 18 }}>04 · VOICE</div>
          <div style={{ display: 'grid', gap: 12, fontSize: 14.5, lineHeight: 1.6, color: 'var(--v3-bright)' }}>
            <div><span className={s.mono} style={{ color: 'var(--v3-green)', marginRight: 10 }}>✓</span>Sentence case, full stops, lowercase brand. Calm claims a contract can back.</div>
            <div><span className={s.mono} style={{ color: 'var(--v3-green)', marginRight: 10 }}>✓</span>&ldquo;The contract holds every ticket in escrow.&rdquo;</div>
            <div><span className={s.mono} style={{ color: 'var(--v3-gold)', marginRight: 10 }}>✕</span>No hype, no emoji, no exclamation marks, no &ldquo;revolutionary&rdquo;.</div>
            <div><span className={s.mono} style={{ color: 'var(--v3-gold)', marginRight: 10 }}>✕</span>Never promise what the contract doesn&rsquo;t enforce.</div>
          </div>
        </div>
        <div style={{ ...card, padding: 32 }}>
          <div style={{ ...label, marginBottom: 18 }}>05 · MOTIFS</div>
          <div style={{ display: 'grid', gap: 14, fontSize: 13.5, color: 'var(--v3-soft)' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
              <div style={{ width: 52, height: 30, borderRadius: 8, border: '1px solid var(--v3-edge)', background: 'linear-gradient(175deg, var(--v3-mint-tint-2), var(--v3-raise-3))', flexShrink: 0 }} />
              Glass panel — anything held in escrow
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
              <div style={{ width: 52, height: 7, borderRadius: 3, background: 'var(--v3-gold)', flexShrink: 0 }} />
              Gold seal bar — a list that closed
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
              <div style={{ width: 52, height: 2, background: 'repeating-linear-gradient(90deg, var(--v3-y-dash) 0 8px, transparent 8px 16px)', flexShrink: 0 }} />
              Dashed rail — money or time in motion
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
              <span className={s.dotGreen} style={{ width: 11, height: 11, flexShrink: 0, marginLeft: 20 }} />
              Green dot — settled, refunded, verified
            </div>
          </div>
        </div>
      </section>

      <V3Footer lastSettlement={null} />
    </div>
  );
}
