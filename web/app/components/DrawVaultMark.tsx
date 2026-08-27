// Copyright (c) 2026 Northlatch Labs LLC. All rights reserved.
// Built-by: @projectx.sui /|\ · Co-authored-by: Claude

/**
 * The Draw Vault mark for the routes still wearing the previous chrome, so both generations
 * carry one brand while the port completes. The old header renders it around 22px, which is
 * below the brand's 32px threshold — so this is the simplified geometry the rule prescribes:
 * vault + winner only. Colours are the dark colourway's literals because the old chrome's
 * `--px-*` token world predates the v3 tokens; the old pages commit to the dark look.
 */
export function DrawVaultMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 512 512" fill="none" className={className} aria-hidden="true">
      <rect x="64" y="64" width="384" height="384" rx="92" stroke="#6be8d8" strokeWidth="36" />
      <circle cx="256" cy="256" r="76" fill="#e8c476" />
    </svg>
  );
}
