# ProjectX Draws

Verifiable prize competitions on Sui. Serves **protocolx.io**.

Built and operated by **Northlatch Labs LLC**. Private repository.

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

`check` is typecheck, tests and guardrails. The pre-push hook runs it, so all three pass before
anything reaches the remote — run `bash scripts/install-hooks.sh` once per clone, because hooks
are not version controlled and a fresh clone has none.

Two tools are deliberate rather than gated, because each rewrites source or touches the chain:

| Command | What it does |
|---|---|
| `npm run mutation-test` | Breaks the wrong-network guard eight ways, runs the suite against each, restores the sources and checks they are byte-identical. A test that has never failed is not known to protect anything. |
| `npm run dry-run-refund` | Dry-runs the refund path against mainnet. Free, and it catches most mistakes before a real send. |

Neither belongs in `check`: a gate that rewrites your working tree on every push is a gate people
disable.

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

## Licence

Copyright © 2026 Northlatch Labs LLC. All rights reserved.

Licensed in two tiers; the root `LICENSE` states which applies where.

- **Move packages** — `sui-contracts/`, `probe/` and `comp-probe/` are each under the Business
  Source License 1.1, with the full parameters in the `LICENSE` file inside each package.
- **Everything else** — proprietary. No licence is granted.

For licensing enquiries, contact Northlatch Labs LLC.

---

**Northlatch Labs LLC** — [weir.social](https://weir.social) · [protocolx.io](https://protocolx.io)
