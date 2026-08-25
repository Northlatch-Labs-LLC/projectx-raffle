// Copyright (c) 2026 Northlatch Labs LLC. All rights reserved.
// Built-by: @projectx.sui /|\ · Co-authored-by: Claude
'use client';

import { ConnectButton } from '@mysten/dapp-kit';

/**
 * dapp-kit's connect button, behind a `'use client'` boundary.
 *
 * The wrapper exists because dapp-kit ships without `'use client'` in its build, so importing
 * `ConnectButton` directly into a Server Component pulls a hook-using component into the server
 * graph and the render fails. One file naming the boundary is cheaper than every server page
 * discovering that for itself.
 *
 * It changes nothing about the button: connecting a wallet is browser state and stays browser
 * state. The header, the nav and the rest of the page around it are now server-rendered; this
 * control is one of the few things on the page that genuinely cannot be.
 */
export function WalletButton() {
  return <ConnectButton />;
}
