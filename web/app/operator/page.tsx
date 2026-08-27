// Copyright (c) 2026 Northlatch Labs LLC. All rights reserved.
// Built-by: @projectx.sui /|\ · Co-authored-by: Claude
'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  useCurrentAccount,
  useSignAndExecuteTransaction,
  useSuiClient,
} from '@mysten/dapp-kit';
import { V3Footer, V3Nav } from '../v3/Chrome';
import { v3Fonts } from '../v3/fonts';
import v3s from '../v3.module.css';
import {
  buildClaimProceeds,
  buildClose,
  buildDraw,
  buildRecordFreeEntry,
  findOperatorCaps,
  readRaffle,
  stateName,
  type ChainRaffle,
} from '../chain/client';
import { STATE, DEPLOYMENT, SUI_CHAIN, presentationFor } from '../chain/deployments';
import { isWrongChain, WRONG_CHAIN_MESSAGE } from '../chain/network';
import { formatMinor } from '../domain/raffle';

/**
 * Running a competition you already hold the cap for.
 *
 * The organiser console creates raffles; this operates them. Split because they are different
 * jobs done at different times — creation happens once, and everything here happens while a
 * competition is live or finishing.
 */
export default function OperatorPage() {
  const client = useSuiClient();
  const account = useCurrentAccount();
  const { mutateAsync: signAndExecute } = useSignAndExecuteTransaction();

  const deployment = DEPLOYMENT;
  const [caps, setCaps] = useState<{ capId: string; raffleId: string }[]>([]);
  const [selected, setSelected] = useState<{ capId: string; raffleId: string } | null>(null);
  const [raffle, setRaffle] = useState<ChainRaffle | null>(null);

  const [freeAddr, setFreeAddr] = useState('');
  const [freeCount, setFreeCount] = useState('1');
  const [busy, setBusy] = useState<string | null>(null);
  const [digest, setDigest] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    if (!deployment || !account) { setCaps([]); setSelected(null); setRaffle(null); return; }
    const found = await findOperatorCaps(client, deployment, account.address).catch(() => []);
    setCaps(found);
    // The selection has to be re-checked against what this wallet holds, not merely kept. Keeping
    // it meant switching wallets left the previous wallet's cap selected: the dropdown showed a
    // value absent from its own options, and every button built a transaction against a cap the
    // signer does not own, which the contract can only refuse.
    const pick = found.find((c) => c.capId === selected?.capId) ?? found[0] ?? null;
    setSelected(pick);
    if (pick) {
      const presentation = presentationFor(pick.raffleId);
      setRaffle(await readRaffle(client, pick.raffleId, presentation).catch(() => null));
    } else setRaffle(null);
  }, [client, deployment, account, selected]);

  // eslint-disable-next-line react-hooks/exhaustive-deps -- `refresh` is deliberately omitted; see below
  useEffect(() => { void refresh(); }, [client, deployment, account]);

  // Loading the raffle has to follow the dropdown, not just the wallet.
  //
  // `refresh` is the only thing that reads a raffle, and it deliberately does not depend on
  // `selected` — including it would re-run on every selection change and fight its own setState.
  // The cost was that choosing a different competition changed `selected` and nothing else: the
  // page kept showing whichever cap happened to be first, and every button stayed gated behind a
  // stale `raffle`. From the outside the console simply did nothing.
  useEffect(() => {
    let live = true;
    if (!deployment || !selected) { setRaffle(null); return; }
    readRaffle(client, selected.raffleId, presentationFor(selected.raffleId))
      .then((r) => { if (live) setRaffle(r); })
      .catch(() => { if (live) setRaffle(null); });
    return () => { live = false; };
  }, [client, deployment, selected]);

  const run = useCallback(async (label: string, make: () => ReturnType<typeof buildClose>) => {
    setBusy(label); setError(null); setDigest(null);
    try {
      const res = await signAndExecute({ transaction: make(), chain: SUI_CHAIN });
      setDigest(res.digest);
      await refresh();
    } catch (e) {
      const d = e instanceof Error ? [e.message, (e as { cause?: unknown }).cause ? String((e as { cause?: unknown }).cause) : ''].filter(Boolean).join(' — ') : JSON.stringify(e);
      setError(d || 'The wallet returned an error with no message.');
      console.error('operator: action failed', e);
    } finally { setBusy(null); }
  }, [signAndExecute, refresh]);

  if (!deployment) {
    return <div className={`${v3s.page} ${v3Fonts}`}><V3Nav /><main id="main">
      <section className="hero"><h1>Not deployed on mainnet.</h1></section>
    </main><V3Footer lastSettlement={null} /></div>;
  }

  const D = deployment.decimals, S = deployment.symbol;
  const now = Date.now();
  // Every action here signs. A wallet reporting a practice network cannot produce a signature this
  // contract will accept, so the buttons go down rather than sending the operator to their wallet
  // for a refusal.
  const wrongChain = account != null && isWrongChain(account.chains);
  const canClose = !wrongChain && raffle != null && raffle.state === STATE.OPEN && now >= raffle.spec.closesAtMs;
  const canDraw = !wrongChain && raffle != null && raffle.state === STATE.CLOSED && now >= raffle.spec.drawAtMs;
  const canClaim = !wrongChain && raffle != null && raffle.state === STATE.DRAWN;
  const canRecordFree = !wrongChain && raffle != null && raffle.state === STATE.OPEN && now < raffle.spec.closesAtMs;

  // A disabled button has to say which of several reasons is holding it, not one guessed reason.
  // "Draw — not until the list is sealed" was shown on a raffle that was already sealed and merely
  // waiting for its draw time, and on one that had gone to refunding and would never draw at all.
  // A control that misreports why it is disabled reads, correctly, as a control that is broken.
  const at = (ms: number) => new Date(ms).toLocaleString();
  const closeLabel =
    raffle == null ? 'Seal the entrant list'
    : raffle.state !== STATE.OPEN ? 'Sealed'
    : now < raffle.spec.closesAtMs ? `Seal — sales close ${at(raffle.spec.closesAtMs)}`
    : 'Seal the entrant list';
  const drawLabel =
    raffle == null ? 'Draw the winner'
    : raffle.state === STATE.DRAWN ? 'Already drawn'
    : raffle.state === STATE.REFUNDING ? 'No draw — closed under its minimum'
    : raffle.state === STATE.OPEN ? 'Draw — not until the list is sealed'
    : now < raffle.spec.drawAtMs ? `Draw opens ${at(raffle.spec.drawAtMs)}`
    : 'Draw the winner';
  const claimLabel =
    raffle == null ? 'Claim proceeds'
    : raffle.state === STATE.REFUNDING ? 'No proceeds — entrants are refunded'
    : raffle.state === STATE.DRAWN ? 'Claim proceeds'
    : 'Claim — not until drawn';

  return (
    <div className={`${v3s.page} ${v3Fonts}`}>
      <V3Nav />
      <main>
        <section className="hero">
          <p className="promoter">Operator console</p>
          <h1>Run a competition</h1>
          <p className="lede">
            Everything here needs the OperatorCap for the competition in question. Holding it is
            the whole authority: recording free entries, drawing, and claiming the proceeds.
          </p>
        </section>

        {!account ? (
          <section className="panel"><p className="muted">Connect the wallet holding the OperatorCap.</p></section>
        ) : wrongChain ? (
          <section className="panel"><p className="muted">{WRONG_CHAIN_MESSAGE}. This console only operates the mainnet platform.</p></section>
        ) : caps.length === 0 ? (
          <section className="panel">
            <p className="muted">
              This wallet holds no OperatorCap on mainnet. Create a competition on the{' '}
              <a href={`/organiser`}>organiser console</a> and the cap arrives here.
            </p>
          </section>
        ) : (
          <>
            <section className="panel form">
              <label className="wide">
                <span>Competition</span>
                <select
                  value={selected?.capId ?? ''}
                  onChange={(e) => { const c = caps.find((x) => x.capId === e.target.value) ?? null; setSelected(c); }}
                >
                  {caps.map((c) => (
                    <option key={c.capId} value={c.capId}>{c.raffleId.slice(0, 20)}…</option>
                  ))}
                </select>
                <small>{caps.length} cap{caps.length === 1 ? '' : 's'} in this wallet.</small>
              </label>
            </section>

            {raffle && (
              <section className="panel stats">
                {/* The dropdown can only show a truncated id, which is not enough to act on. */}
                <div className="stat wide">
                  <span className="k">Operating</span>
                  <span className="v">{raffle.spec.title} — {raffle.spec.organiserLegalName}</span>
                  <a
                    className="digest"
                    href={`https://suiscan.xyz/mainnet/object/${raffle.id}`}
                    target="_blank"
                    rel="noreferrer"
                  >
                    <code>{raffle.id}</code>
                  </a>
                  <small>
                    The competition object on chain. Every figure below is read from it — open it
                    on the explorer to confirm this is the one you mean before you sign.
                  </small>
                </div>
                <div className="stat"><span className="k">State</span><span className="v big">{stateName(raffle.state)}</span></div>
                <div className="stat"><span className="k">Sold</span><span className="v big">{raffle.sold.toLocaleString()} / {raffle.spec.totalTickets.toLocaleString()}</span>
                  <small>Minimum {raffle.spec.minTickets.toLocaleString()} or every entrant is refunded.</small></div>
                <div className="stat"><span className="k">Escrow</span><span className="v big">{raffle.escrowMinor === null ? <span className="muted">not measured</span> : formatMinor(raffle.escrowMinor, D, S)}</span></div>
                <div className="stat"><span className="k">Winner</span><span className="v">{raffle.winner ?? '—'}</span></div>
                <div className="stat"><span className="k">Sales close</span><span className="v">{new Date(raffle.spec.closesAtMs).toLocaleString()}</span></div>
                <div className="stat"><span className="k">Draw from</span><span className="v">{new Date(raffle.spec.drawAtMs).toLocaleString()}</span></div>
              </section>
            )}

            <section className="panel form">
              <p className="label wide">Record a free entry</p>
              <label className="wide">
                <span>Entrant address</span>
                <input value={freeAddr} onChange={(e) => setFreeAddr(e.target.value.trim())} placeholder="0x…" />
                <small>
                  For a postal or online free entry you have already processed. It adds exactly the
                  weight a paid ticket adds — that is enforced by the contract, not by this form.
                </small>
              </label>
              <label>
                <span>Entries</span>
                <input value={freeCount} onChange={(e) => setFreeCount(e.target.value.replace(/[^\d]/g, ''))} />
              </label>
              <button
                className="go"
                disabled={!canRecordFree || !selected || !/^0x[a-fA-F0-9]{64}$/.test(freeAddr) || Number(freeCount) < 1 || busy !== null}
                onClick={() => selected && void run('free', () => buildRecordFreeEntry(deployment, selected.raffleId, selected.capId, freeAddr, Number(freeCount)))}
              >
                {busy === 'free' ? 'Confirm in your wallet…'
                  : !canRecordFree ? 'Only while sales are open'
                  : !/^0x[a-fA-F0-9]{64}$/.test(freeAddr) ? 'Enter a full 0x address'
                  : `Record ${freeCount} free ${Number(freeCount) === 1 ? 'entry' : 'entries'}`}
              </button>
            </section>

            <section className="panel">
              <p className="label">Run the competition</p>
              <div className="opgrid">
                <button className="go" disabled={!canClose || busy !== null}
                  onClick={() => selected && void run('close', () => buildClose(deployment, selected.raffleId))}>
                  {busy === 'close' ? 'Confirm…' : closeLabel}
                </button>
                <button className="go" disabled={!canDraw || busy !== null}
                  onClick={() => selected && void run('draw', () => buildDraw(deployment, selected.raffleId, selected.capId))}>
                  {busy === 'draw' ? 'Confirm…' : drawLabel}
                </button>
                <button className="go" disabled={!canClaim || busy !== null}
                  onClick={() => selected && account && void run('claim', () => buildClaimProceeds(deployment, selected.raffleId, selected.capId, account.address))}>
                  {busy === 'claim' ? 'Confirm…' : claimLabel}
                </button>
              </div>
              <small className="warnline">
                Sealing needs no cap — it is time-based so it cannot wait on you. Drawing is yours
                only during your exclusive window; after it, anyone may.
              </small>
            </section>
          </>
        )}

        {error && <section className="error"><strong>Failed</strong><p>{error}</p></section>}
        {digest && (
          <section className="done">
            <strong>Done</strong>
            <dl><div><dt>Transaction</dt><dd>
              <a className="digest" href={`https://suiscan.xyz/mainnet/tx/${digest}`} target="_blank" rel="noreferrer"><code>{digest}</code></a>
            </dd></div></dl>
          </section>
        )}

        <section className="panel disclaimer">
          <p className="label">What this console cannot do</p>
          <ul>
            <li><strong>It cannot void a winner or draw again.</strong> No such function exists — entry through the website is impossible without a correct answer, so nobody can be disqualified on that ground afterwards.</li>
            <li><strong>It cannot change a competition once created.</strong> Price, totals, dates and the fee are fixed at creation.</li>
            <li><strong>It cannot refund an individual.</strong> Refunds happen only when a competition closes under its minimum, and each entrant claims their own.</li>
          </ul>
        </section>
      </main>
      <V3Footer lastSettlement={null} />
    </div>
  );
}
