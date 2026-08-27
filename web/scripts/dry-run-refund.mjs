// Copyright (c) 2026 Northlatch Labs LLC. All rights reserved.
// Built-by: @projectx.sui /|\ · Co-authored-by: Claude
/**
 * Dry-runs `claim_refund` against the live refunding raffle, for every entrant in it.
 *
 * A refund button that has never been simulated is a button we hope works. Dry-running costs
 * nothing, needs no signature, and is the only way to know the transaction this page builds is one
 * the contract will actually accept — including for the cases it must refuse.
 *
 * Usage: node scripts/dry-run-refund.mjs <raffleId>
 */
import { SuiClient } from '@mysten/sui/client';
import { Transaction } from '@mysten/sui/transactions';

const RPC = 'https://rpc-mainnet.suiscan.xyz';
// Must track app/chain/deployments.ts DEPLOYMENT.packageId — a stale id here dry-runs
// superseded bytecode and reports success for code nobody runs anymore (v6, 2026-08-26).
const PKG = '0xb475146208b53d16c3498c9757d623386c17fc197df544386ed496a74e79f8ee';
const ORIG = '0x44a9e92e005b9375750045304268ea57e86f8a16a68dfac41f593d771cf40a6a';
const COIN = '0x2::sui::SUI';

/** Aborts we expect and what each one means, so a refusal reads as a verdict not a failure. */
const ABORTS = {
  1: 'EWrongVersion — the raffle predates this package version',
  9: 'ENotRefunding — this raffle is not refunding',
  19: 'EAlreadyClaimed — this entrant has already been refunded',
  20: 'ENothingToRefund — this entrant paid nothing (free entry)',
};

const raffleId = process.argv[2];
if (!raffleId) {
  console.error('usage: node scripts/dry-run-refund.mjs <raffleId>');
  process.exit(2);
}

const client = new SuiClient({ url: RPC });

function buildClaimRefund(raffleId, sender) {
  const tx = new Transaction();
  const [coin] = tx.moveCall({
    target: `${PKG}::raffle_v1::claim_refund`,
    typeArguments: [COIN],
    arguments: [tx.object(raffleId)],
  });
  tx.transferObjects([coin], tx.pure.address(sender));
  tx.setSender(sender);
  // Explicit, because the automatic budget is itself a dry run: without this, building a
  // transaction that will abort throws inside build() and the abort can never be read and
  // classified. A harness that cannot build the failing cases can only test the passing ones.
  tx.setGasBudget(50_000_000);
  return tx;
}

const obj = await client.getObject({ id: raffleId, options: { showContent: true } });
const f = obj.data?.content?.fields;
if (!f) throw new Error(`no raffle at ${raffleId}`);
const tableId = f.entrants.fields.id.id;
console.log(`raffle ${raffleId}`);
console.log(`  state ${f.state}  sold ${f.sold}  escrow ${Number(f.escrow) / 1e9} SUI  entrants ${f.entrants.fields.size}`);

// Entrant addresses come from the event log, the same way the public list is built.
const seen = [];
let cursor = null;
for (let page = 0; page < 20; page += 1) {
  const res = await client.queryEvents({
    query: { MoveEventType: `${ORIG}::raffle_v1::TicketsBought` },
    cursor,
    limit: 50,
    order: 'ascending',
  });
  for (const ev of res.data) {
    const j = ev.parsedJson;
    if (j?.raffle === raffleId && !seen.includes(j.entrant)) seen.push(j.entrant);
  }
  if (!res.hasNextPage || !res.nextCursor) break;
  cursor = res.nextCursor;
}

// An address that never entered is the case the contract aborts on rather than refusing politely,
// so it is worth simulating explicitly rather than assuming.
const NEVER_ENTERED = '0x000000000000000000000000000000000000000000000000000000000000dead';
const subjects = [...seen, NEVER_ENTERED];
console.log(`  simulating ${subjects.length} senders (${seen.length} real, 1 non-entrant)\n`);

let refundable = 0n;
for (const who of subjects) {
  const field = await client
    .getDynamicFieldObject({ parentId: tableId, name: { type: 'address', value: who } })
    .catch(() => null);
  const rec = field?.data?.content?.fields?.value?.fields ?? null;
  const label = `${who.slice(0, 12)}…`;

  const tx = buildClaimRefund(raffleId, who);
  const bytes = await tx.build({ client });
  const res = await client.dryRunTransactionBlock({ transactionBlock: bytes });
  const status = res.effects.status;

  if (status.status === 'success') {
    const paid = BigInt(rec?.paid ?? 0);
    refundable += paid;
    const gas =
      BigInt(res.effects.gasUsed.computationCost) +
      BigInt(res.effects.gasUsed.storageCost) -
      BigInt(res.effects.gasUsed.storageRebate);
    console.log(`  SIMULATED  ${label} refunds ${Number(paid) / 1e9} SUI   net gas ${gas} MIST`);
  } else {
    // An address with no record aborts in the framework's `borrow_child_object_mut`, not in
    // raffle_v1 — `claim_refund` borrows the table entry before it can check anything. So the
    // abort is classified by where it came from, not only by its number: code 1 from
    // dynamic_field is "never entered", while code 1 from raffle_v1 is EWrongVersion.
    const framework = /dynamic_field/.test(status.error ?? '');
    const m = /MoveAbort\(.*?, (\d+)\)/.exec(status.error ?? '');
    const code = m ? Number(m[1]) : null;
    const why = framework
      ? 'no entry in this raffle — aborts in dynamic_field, before raffle_v1 can refuse it'
      : code != null && ABORTS[code]
        ? ABORTS[code]
        : (status.error ?? 'unknown');
    const expected = rec === null || code === 19 || code === 20;
    console.log(`  ${expected ? 'DECLINED ' : 'FAILED   '}  ${label} ${why}`);
  }
}

console.log(`\n  refundable now: ${Number(refundable) / 1e9} SUI of ${Number(f.escrow) / 1e9} SUI in escrow`);
if (refundable !== BigInt(f.escrow)) {
  console.log('  note: the two differ when some entrants have already claimed, or entered free.');
}
