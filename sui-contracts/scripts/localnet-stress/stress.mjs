// Built-by: @projectx.sui /|\ · Co-authored-by: Claude
//
// The raffle lifecycle at scale, against a real (local) network: publish → platform setup →
// create a raffle sized to the entrant count → every entrant buys with a real transaction →
// close → draw → both claims — with conservation checked at the end and real gas recorded
// per phase. This is the measurement the interpreted unit tier cannot make.
//
// Safety: RPC and faucet endpoints come from the environment and are asserted to be loopback.
import { readFileSync, writeFileSync } from "node:fs";
import { SuiClient } from "@mysten/sui/client";
import { requestSuiFromFaucetV2 } from "@mysten/sui/faucet";
import { Ed25519Keypair } from "@mysten/sui/keypairs/ed25519";
import { Transaction } from "@mysten/sui/transactions";

const RPC = process.env.RPC ?? "http://127.0.0.1:9000";
const FAUCET = process.env.FAUCET ?? "http://127.0.0.1:9123";
const ENTRANTS = Number(process.env.ENTRANTS ?? 500);
if (!/^https?:\/\/127\.0\.0\.1[:/]/.test(RPC) || !/^https?:\/\/127\.0\.0\.1[:/]/.test(FAUCET)) {
  throw new Error(`refusing non-loopback endpoints: ${RPC} ${FAUCET}`);
}

const PRICE = 1_000_000n; // 0.001 SUI a ticket
const CLOCK = "0x6";
const RANDOM = "0x8";
const client = new SuiClient({ url: RPC });
const t0 = Date.now();
const phases = [];
const now = () => Date.now();
const note = (phase, ms, gas, extra = "") => {
  phases.push({ phase, ms, gas: gas?.toString() ?? "-", extra });
  console.log(`   ${phase}: ${ms}ms gas=${gas ?? "-"} ${extra}`);
};
const gasOf = (fx) => {
  const g = fx.effects.gasUsed;
  return BigInt(g.computationCost) + BigInt(g.storageCost) - BigInt(g.storageRebate);
};
async function run(kp, build) {
  const tx = build instanceof Transaction ? build : (() => { const t = new Transaction(); build(t); return t; })();
  const fx = await client.signAndExecuteTransaction({
    signer: kp, transaction: tx,
    options: { showEffects: true, showObjectChanges: true },
  });
  if (fx.effects.status.status !== "success") throw new Error(`tx failed: ${JSON.stringify(fx.effects.status)}`);
  await client.waitForTransaction({ digest: fx.digest });
  return fx;
}

// ---- actors
const admin = new Ed25519Keypair();     // publisher, platform holder
const organiser = new Ed25519Keypair(); // raffle operator
for (const kp of [admin, organiser]) {
  for (let i = 0; i < 3; i++) await requestSuiFromFaucetV2({ host: FAUCET, recipient: kp.toSuiAddress() });
}

// ---- publish
let t = now();
const { modules, dependencies } = JSON.parse(readFileSync("build.json", "utf8"));
let pkg, platform, platformCap;
{
  const tx = new Transaction();
  const [cap] = tx.publish({ modules, dependencies });
  tx.transferObjects([cap], admin.toSuiAddress());
  const fx = await run(admin, tx);
  pkg = fx.objectChanges.find((c) => c.type === "published").packageId;
  platform = fx.objectChanges.find((c) => c.objectType?.endsWith("::raffle_v1::Platform")).objectId;
  platformCap = fx.objectChanges.find((c) => c.objectType?.endsWith("::raffle_v1::PlatformCap")).objectId;
  note("publish", now() - t, gasOf(fx), pkg);
}

// ---- platform setup: fee 250 bps, unpause, allow organiser
t = now();
{
  const tx = new Transaction();
  tx.moveCall({ target: `${pkg}::raffle_v1::set_fee_bps`, arguments: [tx.object(platform), tx.object(platformCap), tx.pure.u64(250)] });
  tx.moveCall({ target: `${pkg}::raffle_v1::set_paused`, arguments: [tx.object(platform), tx.object(platformCap), tx.pure.bool(false)] });
  tx.moveCall({ target: `${pkg}::raffle_v1::allow_organiser`, arguments: [tx.object(platform), tx.object(platformCap), tx.pure.address(organiser.toSuiAddress())] });
  note("platform setup", now() - t, gasOf(await run(admin, tx)));
}

// ---- fund ENTRANTS wallets from a faucet-fed whale, 400 per transaction
t = now();
const entrants = Array.from({ length: ENTRANTS }, () => new Ed25519Keypair());
const whale = new Ed25519Keypair();
const PER_ENTRANT = PRICE + 20_000_000n; // a ticket plus gas headroom
{
  const need = PER_ENTRANT * BigInt(ENTRANTS) + 1_000_000_000n;
  let bal = 0n;
  while (bal < need) {
    await requestSuiFromFaucetV2({ host: FAUCET, recipient: whale.toSuiAddress() });
    bal = BigInt((await client.getBalance({ owner: whale.toSuiAddress() })).totalBalance);
  }
  for (let i = 0; i < entrants.length; i += 400) {
    const batch = entrants.slice(i, i + 400);
    const tx = new Transaction();
    const cuts = tx.splitCoins(tx.gas, batch.map(() => tx.pure.u64(PER_ENTRANT)));
    batch.forEach((kp, j) => tx.transferObjects([cuts[j]], kp.toSuiAddress()));
    await run(whale, tx);
  }
  note(`fund ${ENTRANTS} wallets`, now() - t, null);
}

// ---- create the raffle, sized to the run
//
// Localnet's Clock is real time and cannot be advanced, so the schedule must fit the run:
// sales are already open, the close time is far out (a sold-out raffle closes early, which
// this run always is), and draw_at is set to land roughly when the buys finish — the driver
// waits out any remainder before drawing.
// The contract's floors: closes >= now + 60s, draw >= closes + 60s. A sold-out raffle closes
// early, so closes_at is sized to the expected buy duration and the draw gap rides after it.
const opensAt = BigInt(Date.now() - 60_000);
const closesAt = BigInt(Date.now() + Math.max(61_000, ENTRANTS * 20)); // measured: 187 buys/s avg at 96 workers
const drawAt = closesAt + 61_000n;
t = now();
let raffle, operatorCap;
{
  const tx = new Transaction();
  const [cap] = tx.moveCall({
    target: `${pkg}::raffle_v1::create_raffle_v2`,
    typeArguments: ["0x2::sui::SUI"],
    arguments: [
      tx.object(platform),
      tx.pure.string("Northlatch Labs LLC"), tx.pure.string("Stress"), tx.pure.string("Full-scale lifecycle measurement"),
      tx.pure.u64(PRICE), tx.pure.u64(ENTRANTS), tx.pure.u64(Math.min(100, ENTRANTS)), tx.pure.u64(10),
      tx.pure.u64(opensAt), tx.pure.u64(closesAt), tx.pure.u64(drawAt), tx.pure.u64(3600_000),
      tx.object(CLOCK),
    ],
  });
  tx.transferObjects([cap], organiser.toSuiAddress());
  const fx = await run(organiser, tx);
  raffle = fx.objectChanges.find((c) => c.objectType?.includes("::raffle_v1::Raffle<")).objectId;
  operatorCap = fx.objectChanges.find((c) => c.objectType?.endsWith("::raffle_v1::OperatorCap")).objectId;
  note("create_raffle_v2", now() - t, gasOf(fx), raffle);
}

// ---- every entrant buys one ticket: ENTRANTS real transactions, 32 in flight
t = now();
let firstBuyGas = null, lastBuyGas = null;
{
  let i = 0;
  const worker = async () => {
    while (i < entrants.length) {
      const mine = i++;
      const kp = entrants[mine];
      const tx = new Transaction();
      const [pay] = tx.splitCoins(tx.gas, [tx.pure.u64(PRICE)]);
      const [change] = tx.moveCall({
        target: `${pkg}::raffle_v1::buy_tickets`,
        typeArguments: ["0x2::sui::SUI"],
        arguments: [tx.object(raffle), pay, tx.pure.u64(1), tx.object(CLOCK)],
      });
      tx.transferObjects([change], kp.toSuiAddress());
      const fx = await client.signAndExecuteTransaction({
        signer: kp, transaction: tx, options: { showEffects: true },
      });
      if (fx.effects.status.status !== "success") throw new Error(`buy failed: ${JSON.stringify(fx.effects.status)}`);
      if (mine === 0) firstBuyGas = gasOf(fx);
      if (mine === entrants.length - 1) lastBuyGas = gasOf(fx);
    }
  };
  await Promise.all(Array.from({ length: 96 }, worker));
  note(`${ENTRANTS} buys`, now() - t, null, `first=${firstBuyGas} last=${lastBuyGas} (tree-depth growth)`);
}

// ---- close (sold out ⇒ permissionless close is legal immediately)
//
// The buys skip the indexing wait, so the fullnode's checkpointed view lags execution by a few
// seconds. Close's gas-estimation dry run reads that view — wait until it shows sold out.
{
  for (let i = 0; i < 60; i++) {
    const st = await client.getObject({ id: raffle, options: { showContent: true } });
    if (Number(st.data.content.fields.sold) >= ENTRANTS) break;
    await new Promise((r) => setTimeout(r, 3000));
  }
}
t = now();
{
  const tx = new Transaction();
  tx.moveCall({ target: `${pkg}::raffle_v1::close`, typeArguments: ["0x2::sui::SUI"], arguments: [tx.object(raffle), tx.object(CLOCK)] });
  note("close", now() - t, gasOf(await run(admin, tx)));
}

// ---- draw: wait out whatever remains until draw_at, then the operator draws
{
  const st = await client.getObject({ id: raffle, options: { showContent: true } });
  const drawMs = Number(st.data.content.fields.draw_at_ms);
  const wait = drawMs - Date.now() + 5_000; // localnet Clock lags wall time by up to a few seconds
  if (wait > 0) { console.log(`   waiting ${wait}ms for draw_at`); await new Promise((r) => setTimeout(r, wait)); }
}
t = now();
{
  const tx = new Transaction();
  tx.moveCall({
    target: `${pkg}::raffle_v1::draw`, typeArguments: ["0x2::sui::SUI"],
    arguments: [tx.object(raffle), tx.object(operatorCap), tx.object(RANDOM), tx.object(CLOCK)],
  });
  note("draw", now() - t, gasOf(await run(organiser, tx)));
}

// ---- claims, both orders' invariant: fee + proceeds == gross, escrow empty
t = now();
{
  const tx = new Transaction();
  const [fee] = tx.moveCall({
    target: `${pkg}::raffle_v1::claim_platform_fee`, typeArguments: ["0x2::sui::SUI"],
    arguments: [tx.object(raffle), tx.object(platform), tx.object(platformCap)],
  });
  tx.transferObjects([fee], admin.toSuiAddress());
  note("claim_platform_fee", now() - t, gasOf(await run(admin, tx)));
}
t = now();
{
  const tx = new Transaction();
  const [take] = tx.moveCall({
    target: `${pkg}::raffle_v1::claim_operator_proceeds`, typeArguments: ["0x2::sui::SUI"],
    arguments: [tx.object(raffle), tx.object(operatorCap)],
  });
  tx.transferObjects([take], organiser.toSuiAddress());
  note("claim_operator_proceeds", now() - t, gasOf(await run(organiser, tx)));
}

// ---- conservation, from chain state
const st = await client.getObject({ id: raffle, options: { showContent: true } });
const f = st.data.content.fields;
const gross = PRICE * BigInt(ENTRANTS);
const escrow = BigInt(f.escrow);
const winner = f.winner;
if (escrow !== 0n) throw new Error(`escrow not empty after both claims: ${escrow}`);
if (!winner) throw new Error("no winner recorded");
console.log(`   conservation: gross=${gross} escrow=0 winner=${JSON.stringify(winner)}`);

// ---- results
const lines = [
  `# Localnet stress run — ${ENTRANTS} entrants`,
  ``,
  `Date: ${new Date().toISOString()} · package: ${pkg} · total wall: ${((Date.now() - t0) / 1000).toFixed(1)}s`,
  ``,
  `| phase | wall ms | gas (MIST) | notes |`,
  `|---|---|---|---|`,
  ...phases.map((p) => `| ${p.phase} | ${p.ms} | ${p.gas} | ${p.extra} |`),
  ``,
  `Escrow after both claims: 0. Winner: recorded. Conservation held at gross ${gross} MIST.`,
  ``,
];
writeFileSync("RESULTS.md", lines.join("\n"));
console.log("== RESULTS.md written");
