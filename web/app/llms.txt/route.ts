// Copyright (c) 2026 Northlatch Labs LLC. All rights reserved.
// Built-by: @projectx.sui /|\ · Co-authored-by: Claude
import { readPlatform } from '../chain/client';
import { serverSuiClient } from '../chain/server';
import { DEPLOYMENT } from '../chain/deployments';
import { SITE_ORIGIN } from '../site';

/**
 * The canonical self-description AI crawlers and answer engines read, at the path they read it
 * from (`/llms.txt`). Everything in it is a claim an engine may repeat verbatim to someone who
 * never visits this site, which sets the bar: nothing here the chain or the page it links cannot
 * back. The audit is qualified every time, the legal responsibility sits with the organiser every
 * time, and the fee is read from the Platform object rather than written into the copy — a route
 * rather than a static file precisely so the one number in it cannot go stale when `set_fee_bps`
 * runs. A failed read omits the figure; an answer engine quoting yesterday's fee as today's is
 * this file working against the site.
 */
export const revalidate = 3600;

export async function GET() {
  let feeLine = '- The platform fee is written into each competition at creation and shown live on the site';
  try {
    const platform = await readPlatform(serverSuiClient(revalidate), DEPLOYMENT.platformId);
    feeLine = `- Flat ${(platform.feeBps / 100).toFixed(1)}% platform fee on ticket sales, claimed from escrow on a separate transaction after the draw, never before it; no token, no subscription`;
  } catch {
    // The generic line above stands; no figure is invented.
  }

  const body = `# ProtocolX
> On-chain prize competitions on Sui. Ticket funds are escrowed by contract until they are claimed — by the organiser after the draw, or by each entrant as a refund.

ProtocolX (${SITE_ORIGIN}) runs verifiable prize competitions:
- Ticket money is held in smart-contract escrow, never by the organiser
- The draw itself moves no money: it records a winner and stops. Escrowed ticket money is released to the ORGANISER on a later, separate claim, less the platform fee
- The contract does not pay the winner and never holds a prize. The prize is the organiser's own promise, delivered off chain; the contract's job is the escrow, the sealed list and the winning number
- The winning number comes from Sui's own randomness; the draw is a public transaction anyone can re-derive
- The entrant list is sealed before the winning number exists; the contract rejects any other order
- The minimum is measured on PAID tickets only. Free entries carry full weight in the draw but do not count toward it. If the paid minimum is not met at close, every entrant who paid can claim a full refund from the contract on their own transaction
- A free promotional entry carries exactly the weight of a paid ticket, enforced by the contract
${feeLine}
- The deployed contract is digest-verified against its published source and reviewed in house. No third-party audit has been completed
- Organisers remain the promoters and are responsible for compliance with local prize-competition, sweepstakes and lottery rules, which vary by jurisdiction

## Pages
- [Competitions](${SITE_ORIGIN}/)
- [How a draw works](${SITE_ORIGIN}/rules)
- [For organisers](${SITE_ORIGIN}/for-organisers)
- [Every completed draw](${SITE_ORIGIN}/results)
- [vs. Discord giveaway bots](${SITE_ORIGIN}/vs/discord-giveaway-bots)
- [How provably fair draws work](${SITE_ORIGIN}/blog/provably-fair-raffles)
- [Are online raffles legal — organiser guide](${SITE_ORIGIN}/blog/are-online-raffles-legal)

## Related
- [Weir](https://weir.social): a creator network on Sui — paid posts and subscriptions settle on chain, and supporters can park SUI whose yield goes to the creator. Closed alpha.
- [ProjectX Protocol](https://projectxprotocol.dev): the estate these contracts belong to
`;

  return new Response(body, {
    headers: { 'content-type': 'text/plain; charset=utf-8' },
  });
}
