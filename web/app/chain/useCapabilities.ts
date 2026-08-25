// Copyright (c) 2026 Northlatch Labs LLC. All rights reserved.
// Built-by: @projectx.sui /|\ · Co-authored-by: Claude
'use client';

import { useEffect, useState } from 'react';
import { useCurrentAccount, useSuiClient } from '@mysten/dapp-kit';
import { ORIGINAL_PACKAGE_ID, DEPLOYMENT } from './deployments';

/**
 * What the connected wallet is allowed to do, read from the capabilities it actually holds.
 *
 * V1.0.1 gates its admin link on an environment allowlist. This asks the chain instead, because
 * an allowlist is a copy of the authority and copies drift: rotate the cap to a new wallet and
 * the list still names the old one, silently. The cap is the authority, so the cap is what gets
 * asked.
 *
 * Presentation only, and deliberately so. Hiding a link secures nothing — anyone can type the
 * URL, and the pages behind them already refuse without the capability, as does the contract.
 * This decides what is worth showing, never what is permitted.
 */
export function useCapabilities(): { isAdmin: boolean; isOperator: boolean; ready: boolean } {
  const client = useSuiClient();
  const account = useCurrentAccount();
  const [caps, setCaps] = useState({ isAdmin: false, isOperator: false, ready: false });

  useEffect(() => {
    const owner = account?.address;
    if (!owner) {
      setCaps({ isAdmin: false, isOperator: false, ready: true });
      return;
    }
    let cancelled = false;
    const owned = (name: string) =>
      client
        .getOwnedObjects({
          owner,
          filter: { StructType: `${ORIGINAL_PACKAGE_ID}::raffle_v1::${name}` },
          options: { showType: true },
          limit: 1,
        })
        .then((r) => r.data.length > 0)
        // A failed read must not grant anything. Fail closed: no cap seen, no link shown.
        .catch(() => false);

    void Promise.all([owned('PlatformCap'), owned('OperatorCap')]).then(([isAdmin, isOperator]) => {
      if (!cancelled) setCaps({ isAdmin, isOperator, ready: true });
    });
    return () => {
      cancelled = true;
    };
  }, [client, account?.address]);

  return caps;
}
