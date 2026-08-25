#!/usr/bin/env python3
"""Mutation-test the raffle web package's wrong-network guard.

Same contract as token-launcher/web/scripts/mutation-test.py: break one invariant, run `npm test`,
record which test noticed, restore from a byte-exact backup verified by digest. A substitution
matching anything other than exactly one site aborts rather than scoring a mutation that never
happened.

Why this guard in particular earns the treatment. On 8 August 2026 it shipped comparing a wallet's
chains against `sui:$mainnet` — a template literal that lost its braces when the network switch was
removed. No wallet reports that chain, so the guard fired for everybody: every connected wallet was
told to switch networks and the entry button was disabled site-wide. Nothing threw. Nothing logged.
The typecheck passed, the build passed, the site served 200s, and it could not sell a ticket.

That is the failure mode CLAUDE.md section 11 names: a guard that refuses looks identical to a guard
that is never reached. So the mutations below run in both directions — one set proves the guard
still fires on a wallet that really is on testnet, the other proves it stays silent when the wallet
has told us nothing. Mutation 1 restores the exact defect that shipped.

Usage:  python3 scripts/mutation-test.py [-k SUBSTRING]
"""

from __future__ import annotations

import argparse
import hashlib
import re
import shutil
import subprocess
import sys
import tempfile
from dataclasses import dataclass, field
from pathlib import Path

WEB = Path(__file__).resolve().parent.parent
NETWORK = WEB / "app" / "chain" / "network.ts"
DEPLOYMENTS = WEB / "app" / "chain" / "deployments.ts"


@dataclass
class Mutation:
    name: str
    why: str
    path: Path
    old: str
    new: str
    expect: list[str] = field(default_factory=list)


MUTATIONS: list[Mutation] = [
    Mutation(
        "the-defect-that-shipped",
        "The literal 8 August regression: an unexpanded template marker in the chain identifier. "
        "It matches no wallet's chain, so every wallet reads as wrong-network and no ticket can be "
        "bought. If this mutation survives, the suite would not have caught the outage.",
        DEPLOYMENTS,
        "export const SUI_CHAIN = 'sui:mainnet' as const;",
        "export const SUI_CHAIN = 'sui:$mainnet' as const;",
        ["the chain identifier is exactly the wallet-standard mainnet string"],
    ),
    Mutation(
        "chain-points-at-testnet",
        "The whole product is mainnet-only. A chain constant naming a practice network would ask "
        "wallets to sign for testnet while the UI sells a real prize.",
        DEPLOYMENTS,
        "export const SUI_CHAIN = 'sui:mainnet' as const;",
        "export const SUI_CHAIN = 'sui:testnet' as const;",
        ["the chain identifier is exactly the wallet-standard mainnet string"],
    ),
    Mutation(
        "guard-never-fires",
        "A guard that always returns false is decoration. Nobody on testnet would be warned, and "
        "the first they would know of it is an opaque refusal inside their wallet.",
        NETWORK,
        "  return chains.some((c) => (PRACTICE_CHAINS as readonly string[]).includes(c));",
        "  return false;",
        ["a wallet on testnet is blocked — the reported bug, from the other side"],
    ),
    Mutation(
        "guard-blocks-a-silent-wallet",
        "Failing closed on an empty chain list is the 8 August outage in a different shape: a "
        "wallet that publishes nothing is not a wallet on the wrong network.",
        NETWORK,
        "  if (!chains || chains.length === 0) return false;",
        "  if (!chains || chains.length === 0) return true;",
        ["no chains reported is not a mismatch"],
    ),
    Mutation(
        "guard-blocks-an-unrecognised-chain",
        "Treating any non-mainnet identifier as a mismatch blocks wallets reporting sui:unknown, "
        "or any chain added to the standard after this code was written.",
        NETWORK,
        "  return chains.some((c) => (PRACTICE_CHAINS as readonly string[]).includes(c));",
        "  return true;",
        ["an unrecognised sui identifier is not a mismatch"],
    ),
    Mutation(
        "mainnet-in-the-list-ignored",
        "Wallets that publish their whole supported set include mainnet alongside testnet. "
        "Ignoring mainnet's presence blocks a wallet that is perfectly able to buy.",
        NETWORK,
        "  if (chains.includes(SUI_CHAIN)) return false;",
        "",
        ["a wallet listing every chain it supports is not blocked"],
    ),
    Mutation(
        "testnet-dropped-from-the-practice-set",
        "Testnet is the network the reported bug was about. Omitting it from the set is the one "
        "gap that would let the original complaint through unnoticed.",
        NETWORK,
        "const PRACTICE_CHAINS = ['sui:testnet', 'sui:devnet', 'sui:localnet'] as const;",
        "const PRACTICE_CHAINS = ['sui:devnet', 'sui:localnet'] as const;",
        ["a wallet on testnet is blocked — the reported bug, from the other side"],
    ),
    Mutation(
        "message-carries-an-unexpanded-marker",
        "The copy an entrant actually read for a day. A `$` surviving into a button is the visible "
        "half of the same defect, and it is not something a type checker can see.",
        NETWORK,
        "export const WRONG_CHAIN_MESSAGE = 'Switch your wallet to Sui Mainnet';",
        "export const WRONG_CHAIN_MESSAGE = 'Switch your wallet to Sui $mainnet';",
        ["the mismatch message names mainnet in prose a reader can act on"],
    ),
]


def digest(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def run_suite() -> tuple[set[str], set[str], bool]:
    proc = subprocess.run(
        ["npm", "test", "--silent"], cwd=WEB, capture_output=True, text=True, timeout=900
    )
    out = proc.stdout + proc.stderr
    passed, failed = set(), set()
    for line in out.splitlines():
        line = line.strip()
        # node:test prints a "✖ failing tests:" header before the failure detail; it is a section
        # marker, not a test, and counting it would make every run look like a kill.
        if line.startswith("✔ "):
            passed.add(re.sub(r" \(\d.*$", "", line[2:]).strip())
        elif line.startswith("✖ ") and line[2:].strip() != "failing tests:":
            failed.add(re.sub(r" \(\d.*$", "", line[2:]).strip())
    ran = bool(passed or failed)
    return passed, failed, ran


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("-k", dest="filter")
    args = ap.parse_args()

    targets = {m.path.resolve() for m in MUTATIONS}
    baseline = {p: digest(p) for p in targets}

    with tempfile.TemporaryDirectory() as tmp:
        backups = {}
        for p in targets:
            b = Path(tmp) / p.name
            shutil.copy2(p, b)
            if digest(b) != baseline[p]:
                print(f"ABORT: backup of {p.name} does not match its source")
                return 2
            backups[p] = b

        print("Establishing the baseline before breaking anything...")
        base_pass, base_fail, ran = run_suite()
        if not ran:
            print("ABORT: baseline ran no tests")
            return 2
        if base_fail:
            print(f"ABORT: baseline is not green -- failing: {sorted(base_fail)}")
            return 2
        print(f"baseline OK -- {len(base_pass)} passing\n")

        selected = [m for m in MUTATIONS if not args.filter or args.filter in m.name]
        results = []

        for i, mut in enumerate(selected, 1):
            path = mut.path.resolve()
            text = backups[path].read_text()
            count = text.count(mut.old)
            if count != 1:
                print(f"ABORT: '{mut.name}' matched {count} sites in {path.name}, expected 1")
                for p, b in backups.items():
                    p.write_bytes(b.read_bytes())
                return 2

            path.write_text(text.replace(mut.old, mut.new, 1))
            if digest(path) == baseline[path]:
                print(f"ABORT: '{mut.name}' left {path.name} unchanged")
                for p, b in backups.items():
                    p.write_bytes(b.read_bytes())
                return 2

            passed, failed, ran = run_suite()

            path.write_bytes(backups[path].read_bytes())
            if digest(path) != baseline[path]:
                print(f"ABORT: restore after '{mut.name}' did not reproduce the original")
                return 2

            killers = failed if ran else set()
            killed = bool(killers) or not ran
            results.append((mut, killers, ran))

            detail = "suite did not run" if not ran else ", ".join(sorted(killers)) or "nothing noticed"
            print(f"[{i:2}/{len(selected)}] {'killed  ' if killed else 'SURVIVED'}  {mut.name}")
            print(f"          {detail}")

    print("\n" + "=" * 78)
    survived = [m for m, k, r in results if not k and r]
    for mut, killers, ran in results:
        if ran and killers and mut.expect and not set(mut.expect) & killers:
            print(f"NOTE  {mut.name}: expected {mut.expect}, killed by {sorted(killers)}")

    if survived:
        for mut in survived:
            print(f"SURVIVED  {mut.name}\n          {mut.why}")
        print(f"\n{len(survived)}/{len(results)} survived -- those invariants are untested")
        return 1

    print(f"All {len(results)} mutations killed. Sources restored byte-identical.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
