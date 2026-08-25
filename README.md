# ProjectX Draws

Verifiable prize competitions on Sui. Serves **protocolx.io**.

Entries are recorded on chain as they are bought. When sales close the entrant list is sealed by
a timestamped transaction, the winning number comes from Sui's own randomness, and anyone can
re-derive the result afterwards from the digest.

| Path | What it is |
|---|---|
| `web/` | The Next.js application. Vercel's Root Directory. |
| `sui-contracts/` | The Move package — `raffle_v1`, and `fenwick` for weighted selection. |
| `probe/` | Bytecode size probe. |
| `comp-probe/` | Competition probe. |
| `scripts/` | `guardrails.py` — the defect shapes this codebase has already shipped. |

## Working here

```
cd web && npm ci && npm run check
```

`check` is typecheck, tests and guardrails. All three must pass before a push.

Guardrails is not optional tooling. It is the check that found three unauthenticated server
actions in this codebase — one of which let anyone forge a row in an append-only acceptance
table. Its baseline can only go down: `--update-baseline` refuses to raise a count, so existing
debt cannot be laundered by moving files around.

## What the contract guarantees

The draw cannot be retried. Sui rejects any transaction placing another command after one that
uses randomness, so "draw, and cancel it if I lose" never executes. A free entry weighs exactly
what a paid ticket weighs, enforced by the contract rather than promised by the promoter. Below
its minimum, every entrant is refunded in full. After the draw time anyone can trigger the draw,
so an organiser who disappears cannot strand the entrants' money.

## Organisers

Competition creation is admission-gated: apply, an admin approves, the wallet is allowed on chain,
and only then can that address create. The contract refuses an unadmitted address regardless of
what any interface shows.
