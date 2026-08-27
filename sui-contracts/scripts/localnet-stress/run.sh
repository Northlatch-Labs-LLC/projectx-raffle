#!/usr/bin/env bash
# Built-by: @projectx.sui /|\ · Co-authored-by: Claude
#
# Full-lifecycle stress run against a throwaway localnet.
#
# Publishes the raffle package to a fresh local network, runs ENTRANTS real buy transactions
# from ENTRANTS distinct funded addresses, then close → draw → both claims, verifying escrow
# conservation and recording real gas per phase. Nothing here can reach mainnet: every RPC call
# is pinned to 127.0.0.1, and no `sui client` command is used at all.
#
# Usage:  ENTRANTS=60000 ./run.sh        (default 500 — the smoke size)
set -euo pipefail
cd "$(dirname "$0")"

ENTRANTS="${ENTRANTS:-500}"
RPC=http://127.0.0.1:9000
FAUCET=http://127.0.0.1:9123

echo "== building package bytecode"
( cd ../.. && sui move build --dump-bytecode-as-base64 > scripts/localnet-stress/build.json )

echo "== starting throwaway localnet (force-regenesis)"
RUST_LOG=warn sui start --force-regenesis --with-faucet > localnet.log 2>&1 &
LOCALNET_PID=$!
trap 'kill $LOCALNET_PID 2>/dev/null || true' EXIT

rpc_up() {
  curl -s -X POST -H 'Content-Type: application/json' \
    -d '{"jsonrpc":"2.0","id":1,"method":"sui_getChainIdentifier","params":[]}' \
    "$RPC" | grep -q result
}
faucet_up() {
  # any HTTP answer at all means the listener is bound; 000 means connection refused
  [ "$(curl -s -o /dev/null -w '%{http_code}' "$FAUCET/")" != "000" ]
}
for i in $(seq 1 90); do
  rpc_up && faucet_up && break
  sleep 2
done
rpc_up || { echo "localnet RPC did not come up — see localnet.log"; exit 1; }
faucet_up || { echo "faucet did not come up on $FAUCET — see localnet.log"; exit 1; }
echo "== localnet up (pid $LOCALNET_PID), faucet listening"

echo "== driving $ENTRANTS entrants"
ENTRANTS="$ENTRANTS" RPC="$RPC" FAUCET="$FAUCET" node stress.mjs

echo "== done — results in RESULTS.md; localnet stops on exit"
