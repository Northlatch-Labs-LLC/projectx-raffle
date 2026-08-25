// Copyright (c) 2026 Northlatch Labs LLC. All rights reserved.
// Built-by: @projectx.sui /|\ · Co-authored-by: Claude
import { SUI_CHAIN } from './deployments';

/**
 * The practice networks. A wallet reporting one of these and not mainnet is positively on the
 * wrong chain; anything else it might report is not evidence either way.
 *
 * Written out rather than imported from `@mysten/wallet-standard`, which is a transitive
 * dependency of dapp-kit and not one this package declares. These four identifiers are fixed by
 * the wallet standard, so naming them here costs nothing and adds no dependency edge.
 */
const PRACTICE_CHAINS = ['sui:testnet', 'sui:devnet', 'sui:localnet'] as const;

/**
 * Does a connected wallet positively report being on a network other than the one we sell on?
 *
 * **Advisory, and it fails open deliberately.** `WalletAccount.chains` is whatever the wallet
 * chooses to publish: some wallets list every chain they support, some only the active one, some
 * report nothing recognisable. So silence, an empty list, or an identifier outside the four
 * standard ones is *not* a mismatch — it is an absence of evidence, and it must not stop a sale.
 *
 * The binding check is the `chain` handed to the wallet at signing time: a compliant wallet
 * refuses to sign for a chain it is not on. This guard exists only to turn that refusal into a
 * sentence the entrant can act on *before* they commit to a purchase.
 *
 * The inverse — failing closed — is what shipped on 8 August and stopped every sale on the site:
 * the guard compared against `sui:$mainnet`, which no wallet reports, so a check meant to catch a
 * rare mistake blocked everybody. A false block costs a sale. A false pass costs one wallet
 * dialog. That asymmetry is the whole reason this returns false when it cannot tell.
 */
export function isWrongChain(chains: readonly string[] | undefined): boolean {
  if (!chains || chains.length === 0) return false;
  if (chains.includes(SUI_CHAIN)) return false;
  return chains.some((c) => (PRACTICE_CHAINS as readonly string[]).includes(c));
}

/** One wording for the mismatch, so the four consoles cannot describe it three different ways. */
export const WRONG_CHAIN_MESSAGE = 'Switch your wallet to Sui Mainnet';
