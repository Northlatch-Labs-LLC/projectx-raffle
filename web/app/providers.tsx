// Copyright (c) 2026 Northlatch Labs LLC. All rights reserved.
// Built-by: @projectx.sui · Co-authored-by: Claude
'use client';

import type { ReactNode } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { SuiClientProvider, WalletProvider, createNetworkConfig } from '@mysten/dapp-kit';
import '@mysten/dapp-kit/dist/index.css';
import { RPC } from './chain/deployments';

/**
 * ⚠️ Not `getFullnodeUrl(...)`, and not an oversight.
 *
 * The browser's client speaks JSON-RPC to this app's own bridge route (`app/api/rpc`), which
 * answers from Sui's official GraphQL endpoint. Sui Foundation disabled JSON-RPC on its public
 * fullnodes in July 2026, and by November 2026 every public mirror had died or deprecated with
 * them — the full history sits in `chain/deployments.ts`, where the constant is defined. The
 * translation lives in one place so this project keeps one endpoint decision rather than three
 * that drift apart.
 *
 * ⚠️ These reads are for display; anything that must be right is settled by the contract when
 * the transaction executes. That was true of every mirror before this one, too.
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
