// Copyright (c) 2026 Northlatch Labs LLC. All rights reserved.
// Built-by: @projectx.sui /|\ · Co-authored-by: Claude
/**
 * ProjectX brand marks, and the launcher's own toolchain marks.
 *
 * `LogoMark`, `SuiMark` and `ProjectXApiMark` are copied verbatim from
 * `projectx-website/components/ui/BrandMarks.tsx` and `Logo.tsx`. Copied rather than imported
 * because this app is deployed on its own and must build without the rest of the repository —
 * see scripts/copy-assets.mjs for the same constraint on the coin template. If the site's marks
 * change, these need changing with them.
 *
 * The three below them are new: the launcher's stack is not the pool's stack, and Switchboard,
 * Cetus and USDC have nothing to do with publishing a coin.
 */

import { useId } from 'react';
type MarkProps = { className?: string };

/**
 * The wordmark's X. Rendered in both the header and the footer, so its gradient ids must be unique
 * per instance.
 *
 * SVG ids share one namespace across the whole document. Both copies previously declared
 * `px-mark-a` and `px-mark-b`, putting two elements with each id on every page. Every stroke here
 * — the ring included — paints with one of those references, and a reference that fails to resolve
 * renders as no paint rather than as a fallback colour. On engines that resolve duplicate ids
 * loosely, notably iOS Safari, that leaves the badge's dark background and the dark centre dot and
 * nothing else: a black tile with no X in it.
 *
 * useId gives each instance its own namespace and stays stable across server render and hydration.
 * It is a hook, so this component must be rendered from a client component; the other marks in
 * this file take no hooks and remain usable from server components.
 */
export function LogoMark({ className = 'h-8 w-8' }: MarkProps) {
  const uid = useId();
  const a = `px-mark-a${uid}`;
  const b = `px-mark-b${uid}`;

  return (
    <svg viewBox="0 0 40 40" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={a} x1="4" y1="4" x2="36" y2="36" gradientUnits="userSpaceOnUse">
          <stop stopColor="#7bb9ff" />
          <stop offset="1" stopColor="#2b87ea" />
        </linearGradient>
        <linearGradient id={b} x1="36" y1="6" x2="8" y2="34" gradientUnits="userSpaceOnUse">
          <stop stopColor="#6ce7b4" />
          <stop offset="1" stopColor="#22b076" />
        </linearGradient>
      </defs>
      <circle cx="20" cy="20" r="15.5" stroke={`url(#${a})`} strokeOpacity="0.34" strokeWidth="1.6" />
      <path d="M11 11 L29 29" stroke={`url(#${a})`} strokeWidth="4.2" strokeLinecap="round" />
      <path d="M29 11 L11 29" stroke={`url(#${b})`} strokeWidth="4.2" strokeLinecap="round" />
      <circle cx="20" cy="20" r="2.6" fill="var(--px-panel)" />
    </svg>
  );
}

export function SuiMark({ className }: MarkProps) {
  return (
    <svg viewBox="0 0 32 32" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id="px-brand-sui" x1="16" y1="3" x2="16" y2="29">
          <stop stopColor="#6FBCF0" />
          <stop offset="1" stopColor="#2A7FD4" />
        </linearGradient>
      </defs>
      <path d="M16 3.4c4.6 5.7 8 9.9 8 14.2a8 8 0 1 1-16 0C8 13.3 11.4 9.1 16 3.4Z" fill="url(#px-brand-sui)" />
      <path d="M11.6 18.6c-.6 3.3 1.4 6 4.9 6.6" stroke="#fff" strokeOpacity="0.6" strokeWidth="1.4" strokeLinecap="round" />
    </svg>
  );
}

export function ProjectXApiMark({ className }: MarkProps) {
  return (
    <svg viewBox="0 0 32 32" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id="px-brand-api-a" x1="3" y1="3" x2="29" y2="29" gradientUnits="userSpaceOnUse">
          <stop stopColor="#8ef2ff" />
          <stop offset="1" stopColor="#2b87ea" />
        </linearGradient>
        <linearGradient id="px-brand-api-b" x1="29" y1="5" x2="6" y2="27" gradientUnits="userSpaceOnUse">
          <stop stopColor="#6ce7b4" />
          <stop offset="1" stopColor="#22b076" />
        </linearGradient>
      </defs>
      <circle cx="16" cy="16" r="12.6" stroke="url(#px-brand-api-a)" strokeOpacity="0.4" strokeWidth="1.5" />
      <path d="M8.8 8.8 23.2 23.2" stroke="url(#px-brand-api-a)" strokeWidth="3.6" strokeLinecap="round" />
      <path d="M23.2 8.8 8.8 23.2" stroke="url(#px-brand-api-b)" strokeWidth="3.6" strokeLinecap="round" />
      <circle cx="16" cy="16" r="2.2" fill="var(--px-panel)" />
    </svg>
  );
}

/** Move — the language the coin template is written in. Stacked blocks, as bytecode modules. */
export function MoveMark({ className }: MarkProps) {
  return (
    <svg viewBox="0 0 32 32" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id="px-brand-move" x1="6" y1="5" x2="26" y2="27" gradientUnits="userSpaceOnUse">
          <stop stopColor="#b79cff" />
          <stop offset="1" stopColor="#5c3fd6" />
        </linearGradient>
      </defs>
      <path d="M16 4.2 26.5 10v12L16 27.8 5.5 22V10L16 4.2Z" stroke="url(#px-brand-move)" strokeWidth="1.8" strokeLinejoin="round" />
      <path d="M16 10.4 21.4 13.5v6.2L16 22.8l-5.4-3.1v-6.2L16 10.4Z" fill="url(#px-brand-move)" fillOpacity="0.85" />
    </svg>
  );
}

/** WebAssembly — the bytecode patcher that runs in the visitor's own browser. */
export function WasmMark({ className }: MarkProps) {
  return (
    <svg viewBox="0 0 32 32" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id="px-brand-wasm" x1="5" y1="6" x2="27" y2="26" gradientUnits="userSpaceOnUse">
          <stop stopColor="#8ef2ff" />
          <stop offset="1" stopColor="#17a8c8" />
        </linearGradient>
      </defs>
      <rect x="5" y="6" width="22" height="20" rx="4.5" stroke="url(#px-brand-wasm)" strokeWidth="1.8" />
      <path d="M11.6 13.2 9 16l2.6 2.8M20.4 13.2 23 16l-2.6 2.8" stroke="url(#px-brand-wasm)" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M17.6 12 14.4 20" stroke="url(#px-brand-wasm)" strokeWidth="1.9" strokeLinecap="round" />
    </svg>
  );
}

/** Wallet Standard — the user signs; ProjectX never holds a key. */
export function WalletMark({ className }: MarkProps) {
  return (
    <svg viewBox="0 0 32 32" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id="px-brand-wallet" x1="4" y1="7" x2="28" y2="25" gradientUnits="userSpaceOnUse">
          <stop stopColor="#6ce7b4" />
          <stop offset="1" stopColor="#22b076" />
        </linearGradient>
      </defs>
      <rect x="4.5" y="7.5" width="23" height="17" rx="4" stroke="url(#px-brand-wallet)" strokeWidth="1.8" />
      <path d="M4.5 13.5h23" stroke="url(#px-brand-wallet)" strokeWidth="1.5" strokeOpacity="0.55" />
      <circle cx="22" cy="19" r="2.3" fill="url(#px-brand-wallet)" />
    </svg>
  );
}

/** The coin registry at 0x2 — where a launched Currency is parked until registration. */
export function RegistryMark({ className }: MarkProps) {
  return (
    <svg viewBox="0 0 32 32" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id="px-brand-registry" x1="6" y1="6" x2="26" y2="26" gradientUnits="userSpaceOnUse">
          <stop stopColor="#ffc75c" />
          <stop offset="1" stopColor="#c9860d" />
        </linearGradient>
      </defs>
      <ellipse cx="16" cy="9.2" rx="9.5" ry="3.9" stroke="url(#px-brand-registry)" strokeWidth="1.8" />
      <path d="M6.5 9.2v13.6c0 2.2 4.3 3.9 9.5 3.9s9.5-1.7 9.5-3.9V9.2" stroke="url(#px-brand-registry)" strokeWidth="1.8" />
      <path d="M6.5 16c0 2.2 4.3 3.9 9.5 3.9s9.5-1.7 9.5-3.9" stroke="url(#px-brand-registry)" strokeWidth="1.5" strokeOpacity="0.6" />
    </svg>
  );
}

/** Surge — a Sui wallet, reached through the wallet standard like any other. */
export function SurgeMark({ className }: MarkProps) {
  return (
    <svg viewBox="0 0 32 32" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id="px-brand-surge" x1="5" y1="24" x2="27" y2="8" gradientUnits="userSpaceOnUse">
          <stop stopColor="#4da2ff" />
          <stop offset="0.55" stopColor="#8ef2ff" />
          <stop offset="1" stopColor="#6ce7b4" />
        </linearGradient>
      </defs>
      <path d="M4.5 20.5c3.4-6.8 6.1-6.8 9 0 2.9 6.8 5.6 6.8 9 0" stroke="url(#px-brand-surge)" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M17.8 11.4 22.6 5.6l.9 5.1 5-.6-4.8 5.8" stroke="url(#px-brand-surge)" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" strokeOpacity="0.75" />
    </svg>
  );
}

/** Suiscan — explorer, and the JSON-RPC endpoint this app reads chain state through. */
export function SuiscanMark({ className }: MarkProps) {
  return (
    <svg viewBox="0 0 32 32" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id="px-brand-suiscan" x1="6" y1="6" x2="26" y2="26" gradientUnits="userSpaceOnUse">
          <stop stopColor="#a5d0ff" />
          <stop offset="1" stopColor="#1c6bc2" />
        </linearGradient>
      </defs>
      <circle cx="14.2" cy="14.2" r="8.2" stroke="url(#px-brand-suiscan)" strokeWidth="2" />
      <path d="m20.4 20.4 6 6" stroke="url(#px-brand-suiscan)" strokeWidth="2.4" strokeLinecap="round" />
      <path d="M10.6 15.4h2.6v3.1M14.9 10.2h2.6v8.3" stroke="url(#px-brand-suiscan)" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" strokeOpacity="0.85" />
    </svg>
  );
}

/**
 * The launcher's real stack. Not the pool's — no oracle, no DEX, no prize coin here.
 *
 * Roles are written to be true rather than flattering. Surge is a wallet this reaches through the
 * wallet standard, not an integration partner; Suiscan genuinely carries the chain reads, because
 * Sui Foundation fullnodes disabled JSON-RPC in July 2026.
 */
export const TOOLCHAIN = [
  { name: 'Sui', role: 'Settlement layer', href: 'https://sui.io', Mark: SuiMark },
  { name: 'Move', role: 'Coin template', href: 'https://move-language.github.io/move/', Mark: MoveMark },
  { name: 'WebAssembly', role: 'Patched in your browser', href: 'https://webassembly.org', Mark: WasmMark },
  { name: 'Wallet Standard', role: 'You sign, we cannot', href: 'https://docs.sui.io/standards/wallet-standard', Mark: WalletMark },
  { name: 'Surf', role: 'Sui wallet · supported', href: 'https://surf.tech', Mark: SurgeMark },
  { name: 'Suiscan', role: 'Explorer · chain reads', href: 'https://suiscan.xyz', Mark: SuiscanMark },
  { name: 'Coin Registry', role: 'Makes wallets see it', href: 'https://docs.sui.io/standards/coin', Mark: RegistryMark },
  { name: 'ProjectX API', role: 'Protocol data · ours', href: 'https://projectxprotocol.dev/builders#api', Mark: ProjectXApiMark },
] as const;
