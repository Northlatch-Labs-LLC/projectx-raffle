// Copyright (c) 2026 Northlatch Labs LLC. All rights reserved.
// Built-by: @projectx.sui /|\ · Co-authored-by: Claude
'use client';

import { useEffect, useState } from 'react';
import { useSuiClient } from '@mysten/dapp-kit';
import { DEPLOYMENT } from '../chain/deployments';

/**
 * Which chain this is, and whether we can currently reach it.
 *
 * The state is read rather than asserted: it goes green only after the Platform object comes
 * back from chain. An indicator that is always green is decoration, and the one moment it
 * matters is the moment the endpoint is down — when a decorative one would still say "live"
 * while every price and ticket count on the page was stale.
 */
export function MainnetPill() {
  const client = useSuiClient();
  const [state, setState] = useState<'checking' | 'live' | 'down'>('checking');

  useEffect(() => {
    let cancelled = false;
    const check = () =>
      client
        .getObject({ id: DEPLOYMENT.platformId, options: { showType: true } })
        .then((r) => !cancelled && setState(r.data ? 'live' : 'down'))
        .catch(() => !cancelled && setState('down'));
    void check();
    const t = setInterval(check, 60_000);
    return () => {
      cancelled = true;
      clearInterval(t);
    };
  }, [client]);

  const label = state === 'live' ? 'Live' : state === 'down' ? 'Unreachable' : 'Connecting';
  return (
    <span
      className={`netpill ${state === 'live' ? 'live' : state === 'down' ? 'bad' : 'wait'}`}
      title={`Sui mainnet · ${label}`}
    >
      <i aria-hidden="true" />
      <b>Sui Mainnet</b>
      <span>{label}</span>
    </span>
  );
}
