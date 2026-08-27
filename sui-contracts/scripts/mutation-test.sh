#!/usr/bin/env bash
# Built-by: @projectx.sui /|\ · Co-authored by: Claude
#
# Mutation testing harness for projectx_raffle. DRAFT — modeled on
# weir/sui-contracts/scripts/mutation-test.sh.
#
# A passing suite is not evidence. This breaks each load-bearing invariant on purpose,
# confirms the suite notices, then restores the source and verifies it is byte-identical
# by hash. A mutation that survives means the invariant it names is not actually covered.
#
# Usage: ./scripts/raffle-mutation-test.sh
#        Intended to live in projectx-raffle/sui-contracts/scripts/
# Exit 0  every mutation was killed.
# Exit 1  at least one survived (or restore mismatch), named in the output.
set -uo pipefail
cd "/Users/admin/WORK.CLAUDE/projectx-raffle/sui-contracts" || exit 1

SOURCES=( sources/raffle_v1.move sources/fenwick.move )
BACKUP_DIR="$(mktemp -d)"
trap 'rm -rf "$BACKUP_DIR"' EXIT
for f in "${SOURCES[@]}"; do cp "$f" "$BACKUP_DIR/$(basename "$f")"; done
hash_of() { shasum -a 256 "$1" | cut -d' ' -f1; }
declare -a BEFORE_HASHES
for f in "${SOURCES[@]}"; do BEFORE_HASHES+=("$(hash_of "$f")"); done
restore() { for f in "${SOURCES[@]}"; do cp "$BACKUP_DIR/$(basename "$f")" "$f"; done; }

KILLED=0; SURVIVED=0; declare -a SURVIVORS
# mutate <name> <file> <sed-expression> <invariant>
mutate() {
  local name="$1" file="$2" expr="$3" invariant="$4"
  restore
  local before after
  before="$(hash_of "$file")"
  sed -i '' "$expr" "$file"
  after="$(hash_of "$file")"
  if [[ "$before" == "$after" ]]; then
    echo "  !! $name — SED MATCHED NOTHING (unfilled TODO or stale pattern). Fix the expression."
    SURVIVED=$((SURVIVED + 1)); SURVIVORS+=("$name (sed matched nothing)"); return
  fi
  if sui move test >/dev/null 2>&1; then
    echo "  SURVIVED  $name"; echo "            invariant not covered: $invariant"
    SURVIVED=$((SURVIVED + 1)); SURVIVORS+=("$name")
  else
    echo "  killed    $name"; KILLED=$((KILLED + 1))
  fi
}

echo "Mutation testing projectx_raffle"
echo

# --- 1. Fee cap. The platform fee must never exceed 10% (1000 bps); delete the cap assert.
mutate "fee cap removed" sources/raffle_v1.move \
  's|    assert!(fee_bps <= MAX_FEE_BPS, EFeeTooHigh);||' \
  "platform fee must never exceed 10% (1000 bps)"

# --- 2. Fee snapshot. The fee must be stamped into the raffle at creation; make settlement
# --- read the live platform rate instead of the stamped one.
mutate "fee snapshot zeroed at creation" sources/raffle_v1.move \
  's|        fee_bps_snapshot: platform.fee_bps,|        fee_bps_snapshot: 0,|' \
  "the fee is snapshotted at creation, not read live at settlement"

# --- 3. Refund path. A raffle that ends below its minimum entries must refund, not draw;
# --- force the draw branch regardless.
mutate "refund path removed" sources/raffle_v1.move \
  's|    raffle.state = if (minimum_met) CLOSED else REFUNDING;|    raffle.state = CLOSED;|' \
  "a raffle ending below min entries refunds instead of drawing"

# --- 4. Double-claim guard. A prize/refund must be claimable exactly once; delete the
# --- already-claimed assert.
mutate "double-claim guard removed" sources/raffle_v1.move \
  's|    assert!(!e.refunded, EAlreadyClaimed);||' \
  "a prize or refund is claimable exactly once"

# --- 5. Seal-before-draw ordering. Entries must be sealed before randomness is drawn;
# --- remove the sealed-state assert in the draw path.
mutate "draw before seal allowed" sources/raffle_v1.move \
  's|    assert!(raffle.state == CLOSED, ENotClosed);||' \
  "entries are sealed before randomness is drawn"

# --- 6. Free-entry weight. A free entry must carry the same weight as a paid one;
# --- multiply the free-entry weight.
mutate "free-entry weight inflated" sources/raffle_v1.move \
  's|const TICKETS_PER_FREE_ENTRY: u64 = 1;|const TICKETS_PER_FREE_ENTRY: u64 = 2;|' \
  "a free entry carries the same weight as a paid one"

# --- 7. Weight equality, second angle. Paid and free weights must be equal — equal odds
# --- is the legal invariant; make them unequal from the paid side.
mutate "paid vs free weight unequal" sources/raffle_v1.move \
  's|    raffle.index.add(slot, (tickets as u128));|    raffle.index.add(slot, if (free) { (tickets as u128) } else { (tickets as u128) * 2 });|' \
  "paid and free entries have equal odds (AMOE weight equality)"

# --- 8. Fenwick prefix-sum update. The tree must be updated on every entry; drop the
# --- propagation step in the update loop so prefix sums go stale.
mutate "fenwick new-node creation skipped" sources/fenwick.move \
  's|            f.nodes.add(i, delta);||' \
  "every entry updates the Fenwick prefix sums used to pick the winner"

# --- 9. Pause switch. A paused platform must reject new raffles/entries; delete the
# --- pause assert.
mutate "pause switch ignored" sources/raffle_v1.move \
  's|    assert!(!platform.paused, EPlatformPaused);||' \
  "a paused platform rejects new raffles and entries"

restore

echo
echo "Verifying sources restored byte-identical..."
RESTORE_OK=1
for i in "${!SOURCES[@]}"; do
  now="$(hash_of "${SOURCES[$i]}")"
  if [[ "$now" != "${BEFORE_HASHES[$i]}" ]]; then
    echo "  MISMATCH ${SOURCES[$i]}"
    RESTORE_OK=0
  fi
done
[[ $RESTORE_OK == 1 ]] && echo "  all ${#SOURCES[@]} sources match their pre-run hashes"

echo
echo "killed: $KILLED   survived: $SURVIVED"
if [[ $SURVIVED -gt 0 ]]; then
  echo
  echo "Survivors:"
  for s in "${SURVIVORS[@]}"; do echo "  - $s"; done
  exit 1
fi
[[ $RESTORE_OK == 1 ]] || exit 1
exit 0