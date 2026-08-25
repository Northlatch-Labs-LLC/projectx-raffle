#!/usr/bin/env bash
#
# Testnet dress rehearsal: create a competition, fund entrants, and have them buy in.
#
# Stops before close, draw and claim on purpose. Those three are the paths that have never been
# signed in a browser on any network, and they are the ones a mainnet launch is most likely to
# fail on, so they are driven from the operator console by hand rather than automated away here.
#
# Safe to re-run: it creates a new competition each time and never touches an existing one.

set -euo pipefail

NETWORK=testnet
PKG=0xda74e975726b6d4262a023fc5f06897845d1f9e899ac4f37e3739f9ef715d9bc
PLATFORM=0x77faa83910ef00fa298d5e17c3517a326a3d6a55f54a58d353d319c6ae5aaaeb
ADMIN=0x1965c86e56bdf2838e6fbe23cab5f23efb9eab5897ae3f832df83d5585f542ae

TICKET_MIST=10000000        # 0.01 SUI
TOTAL=1000
MIN=5
MAX_PER=500
CLOSE_MINUTES=60
FUND_EACH_MIST=150000000    # 0.15 SUI: enough for a few tickets and the gas to buy them
ENTRANTS=3

say() { printf '\n\033[1m%s\033[0m\n' "$*"; }
die() { printf '\n\033[31m%s\033[0m\n' "$*" >&2; exit 1; }

[ "$(sui client active-env)" = "$NETWORK" ] || die "Active env is $(sui client active-env), not $NETWORK. Run: sui client switch --env $NETWORK"
[ "$(sui client active-address)" = "$ADMIN" ] || die "Active address is not the admin. Run: sui client switch --address $ADMIN"

say "1/5  Checking gas"
# The balance index has been observed reporting SUI with no coin objects behind it, so this
# checks for spendable coins rather than a total. A balance you cannot spend is not gas.
GAS_JSON=$(sui client gas --json 2>/dev/null || echo '[]')
COINS=$(echo "$GAS_JSON" | python3 -c 'import json,sys; print(len(json.load(sys.stdin)))')
[ "$COINS" -gt 0 ] || die "No spendable gas coins. Fund $ADMIN at https://faucet.sui.io/?address=$ADMIN and re-run."
echo "$GAS_JSON" | python3 -c '
import json,sys
g=json.load(sys.stdin)
t=sum(int(c.get("mistBalance",c.get("balance",0))) for c in g)
print(f"     {len(g)} coin(s), {t/1e9:.4f} SUI spendable")
'

NOW_MS=$(python3 -c 'import time; print(int(time.time()*1000))')
CLOSE_MS=$(( NOW_MS + CLOSE_MINUTES * 60 * 1000 ))

say "2/5  Creating the competition (sales close in ${CLOSE_MINUTES} minutes)"
CREATE_OUT=$(sui client ptb \
  --move-call "${PKG}::raffle_v1::create_raffle<0x2::sui::SUI>" \
    @"$PLATFORM" \
    "'ProjectX Rehearsal Ltd'" \
    "'Testnet rehearsal draw'" \
    "'A testnet rehearsal. The prize is the result itself: a draw anyone can re-derive from chain.'" \
    "$TICKET_MIST" "$TOTAL" "$MIN" "$MAX_PER" \
    "$NOW_MS" "$CLOSE_MS" "$CLOSE_MS" 3600000 \
  --assign cap \
  --transfer-objects "[cap]" @"$ADMIN" \
  --gas-budget 100000000 --json 2>&1)

RAFFLE=$(echo "$CREATE_OUT" | python3 -c '
import json,sys
d=json.load(sys.stdin)
for c in d.get("objectChanges",[]):
    if c.get("type")=="created" and c.get("objectType","").split("<")[0].endswith("::raffle_v1::Raffle"):
        print(c["objectId"]); break
' 2>/dev/null) || true
[ -n "${RAFFLE:-}" ] || die "Could not read the new raffle id. Full output:\n$CREATE_OUT"
DIGEST=$(echo "$CREATE_OUT" | python3 -c 'import json,sys; print(json.load(sys.stdin)["digest"])')
echo "     raffle  $RAFFLE"
echo "     digest  $DIGEST"

say "3/5  Funding $ENTRANTS entrants"
mapfile -t POOL < <(sui client addresses --json 2>/dev/null \
  | python3 -c '
import json,sys
d=json.load(sys.stdin)
rows=d["addresses"] if isinstance(d,dict) and "addresses" in d else d
for r in rows:
    a=r[1] if isinstance(r,list) else r.get("address",r)
    print(a)
' | grep -v "$ADMIN" | head -n "$ENTRANTS")
[ "${#POOL[@]}" -ge 1 ] || die "No other addresses in the address book to use as entrants."

for A in "${POOL[@]}"; do
  sui client pay-sui --input-coins "$(sui client gas --json | python3 -c 'import json,sys; print(json.load(sys.stdin)[0]["gasCoinId"])')" \
    --recipients "$A" --amounts "$FUND_EACH_MIST" --gas-budget 20000000 >/dev/null
  echo "     funded $A"
done

say "4/5  Buying tickets from each entrant"
for A in "${POOL[@]}"; do
  sui client switch --address "$A" >/dev/null
  N=$(( (RANDOM % 4) + 2 ))
  COST=$(( TICKET_MIST * N ))
  sui client ptb \
    --split-coins gas "[$COST]" --assign pay \
    --move-call "${PKG}::raffle_v1::buy_tickets<0x2::sui::SUI>" @"$RAFFLE" pay.0 "$N" @0x6 \
    --assign change \
    --merge-coins gas "[change]" \
    --gas-budget 60000000 >/dev/null
  echo "     $A bought $N tickets"
done
sui client switch --address "$ADMIN" >/dev/null

say "5/5  Ready"
cat <<EOF

  Competition   $RAFFLE
  Enter at      http://localhost:3037/raffle/$RAFFLE?network=testnet
  Operate at    http://localhost:3037/operator?network=testnet

  Sales close in ${CLOSE_MINUTES} minutes. After that, from the operator console in a browser:
    1. Seal the entrant list
    2. Draw the winner
    3. Claim the proceeds

  Those three signatures are the point of this rehearsal — they have never been made in a
  browser on any network.
EOF
