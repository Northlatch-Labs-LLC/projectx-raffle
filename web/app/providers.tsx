// Copyright (c) 2026 Northlatch Labs LLC. All rights reserved.
// Built-by: @projectx.sui /|\ · Co-authored-by: Claude
'use client';

import type { ReactNode } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { SuiClientProvider, WalletProvider, createNetworkConfig } from '@mysten/dapp-kit';
import '@mysten/dapp-kit/dist/index.css';
import { RPC } from './chain/deployments';

/**
 * ⚠️ Not `getFullnodeUrl(...)`, and not an oversight.
 *
 * Sui Foundation fullnodes disabled JSON-RPC in July 2026 and decommission it fully in
 * mid-October. Every method this app needs answers "Method not found" on fullnode.mainnet.sui.io
 * — verified by hand. dapp-kit 0.18 types `SuiClientProvider` to a JSON-RPC `SuiClient`, so the
 * client cannot simply be swapped for `SuiGrpcClient`; the endpoint has to be a host that still
 * speaks JSON-RPC. These are the same mirrors the V1 daemon and the token launcher use, so this
 * project has one endpoint decision rather than three that drift apart.
 *
 * ⚠️ These mirrors have been observed serving stale data: during the testnet deployment one
 * returned a coin the official fullnode no longer held, which cost two failed publishes. Reads
 * here are for display; anything that must be right is settled by the contract when the
 * transaction executes.
 */
const { networkConfig } = createNetworkConfig({
  mainnet: { url: RPC },
});

const queryClient = new QueryClient();

export function Providers({ children }: { children: ReactNode }) {
  return (
    <QueryClientProvider client={queryClient}>
      {/* Mainnet by default. There is no network picker: asking an entrant which chain they want
          is asking a question they cannot answer, and the wrong guess spends real money. Whether
          mainnet has a competition running is shown as live status instead. */}
      <SuiClientProvider networks={networkConfig} defaultNetwork="mainnet">
        <WalletProvider autoConnect>{children}</WalletProvider>
      </SuiClientProvider>
    </QueryClientProvider>
  );
}
