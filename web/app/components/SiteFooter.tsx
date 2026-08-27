// Copyright (c) 2026 Northlatch Labs LLC. All rights reserved.
// Built-by: @projectx.sui /|\ · Co-authored-by: Claude
'use client';

import Link from 'next/link';

import { DrawVaultMark } from './DrawVaultMark';
import { useCapabilities } from '../chain/useCapabilities';

export function SiteFooter() {
  const { isAdmin, isOperator } = useCapabilities();


  return (
    <footer className="sitefoot">
      <div className="sitefoot-top">
        <div className="sitefoot-brand">
          <span className="brand-badge">
            <DrawVaultMark className="h-[1.35rem] w-[1.35rem]" />
          </span>
          <div>
            <b>
              Protocol<i>X</i> Raffle
            </b>
            <p>
              Draw infrastructure for competition organisers. The winner is chosen on chain, in
              public, from a list sealed before the draw begins.
            </p>
          </div>
        </div>

        <nav aria-label="Footer">
          <p className="foothead">Competitions</p>
          <Link href="/">All competitions</Link>
          <Link href="/rules">Competition rules</Link>
          <Link href="/organiser/apply">Run a competition</Link>
        </nav>

        <nav aria-label="Verify">
          <p className="foothead">Verify</p>
          <a href="https://suiscan.xyz/mainnet/object/0x44a9e92e005b9375750045304268ea57e86f8a16a68dfac41f593d771cf40a6a" target="_blank" rel="noreferrer">
            The draw contract
          </a>
          <a href="https://suiscan.xyz" target="_blank" rel="noreferrer">
            Suiscan explorer
          </a>
          {isOperator && <a href="/operator">Operator console</a>}
          {isAdmin && <a href="/admin">Platform admin</a>}
        </nav>

        {/* Only hosts verified as answering. A dead link on a live footer is worse than no link.
            The registrar moved into Weir: `suins.protocolx.io` was retired and returns 404.
            `weir.social/names` was verified answering (307 to its own waiting list while the
            alpha is closed) on 22 August 2026, immediately before this link was changed. */}
        <nav aria-label="ProjectX Protocol">
          <p className="foothead">ProjectX Protocol</p>
          <a href="https://projectxprotocol.dev" target="_blank" rel="noreferrer">
            The protocol
          </a>
          <a href="https://weir.social/names" target="_blank" rel="noreferrer">
            Names
          </a>
          <a href="https://projectxprotocol.dev/interfaces" target="_blank" rel="noreferrer">
            All interfaces
          </a>
        </nav>
      </div>

      {/*
        Publisher imprint, mandated by the legal migration (Task R1).

        The second line is the load-bearing one: it names the organiser — not Northlatch — as the
        party running each competition. Northlatch writes and licenses the draw software and is
        not the promoter, sponsor or operator of anything on this site. A reader who assumes
        otherwise is the risk this whole migration exists to remove.
      */}
      {/* The estate's closing seal — the page's last designed object before the legal lines,
          and the footer's bottom edge rules the ledger off in the accent. */}
      <p className="footseal" aria-hidden="true">
        <span className="footseal-glyph" /> ProtocolX &mdash; settled on Sui
      </p>

      <div className="sitefoot-bottom">
        <p>Draw software by Northlatch Labs LLC</p>
        <p className="fine">
          Each competition is run by the organiser named on its page, under the organiser&rsquo;s
          own terms and licence.
        </p>
        <nav aria-label="Legal" className="footlegal">
          <a href="/legal/organiser-terms">Organiser Terms</a>
          <a href="/legal/participant-terms">Participant Terms</a>
          <a href="/legal/privacy">Privacy</a>
          <a href="/legal/excluded-jurisdictions">Excluded Jurisdictions</a>
          <a href="mailto:abuse@protocolx.io">Report a competition</a>
        </nav>
        <p className="fine">
          <a href="mailto:legal@protocolx.io">legal@protocolx.io</a> · © 2026 Northlatch Labs LLC
        </p>
      </div>
    </footer>
  );
}
