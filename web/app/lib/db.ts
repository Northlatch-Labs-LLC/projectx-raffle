// Copyright (c) 2026 Northlatch Labs LLC. All rights reserved.
// Built-by: @projectx.sui /|\ · Co-authored-by: Claude
import 'server-only';

import { Connector, IpAddressTypes } from '@google-cloud/cloud-sql-connector';
import { GoogleAuth } from 'google-auth-library';
import { Pool, type PoolClient } from 'pg';

/**
 * Connection to the `raffle` database on Cloud SQL, for organiser onboarding records.
 *
 * # Why the connector rather than a connection string
 *
 * `projectx-pg` has **no authorized networks**, and it must stay that way — it is the same
 * instance the protocol daemon writes to. Allowlisting a serverless platform's egress range to
 * reach it would expose the production database far more widely than this feature is worth.
 *
 * The Cloud SQL Node connector avoids the question entirely: it authenticates to the Admin API
 * with a service account, receives a short-lived client certificate, and opens an mTLS connection
 * to the instance. No IP is allowlisted, nothing is publicly reachable, and the credential is an
 * IAM identity that can be revoked in one command rather than a password that has to be rotated
 * everywhere it was copied.
 *
 * The service account holds `roles/cloudsql.client` and nothing else. The database user it then
 * authenticates as owns only the two onboarding tables, in its own database, and cannot see
 * `projectx` — the daemon's data — at all.
 *
 * # Why the pool is a module singleton
 *
 * Serverless invocations reuse a warm process. Creating a pool per request would open a new TLS
 * session per request and exhaust the instance's connection limit under any real load, taking the
 * daemon down with it, since they share an instance. `max: 2` is deliberately small for the same
 * reason: this table is written a handful of times a week, and the protocol's own connections
 * matter more than this feature's latency.
 */

declare global {
  // eslint-disable-next-line no-var
  var __rafflePool: Pool | undefined;
  // eslint-disable-next-line no-var
  var __raffleConnector: Connector | undefined;
}

function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(
      `${name} is not set. Organiser onboarding cannot run without it — see db/001-organiser-onboarding.sql.`,
    );
  }
  return value;
}

/**
 * Credentials come from `GCP_SA_KEY`, a JSON service-account key held as a Vercel Sensitive
 * environment variable. It is parsed here and handed to the connector; it is never logged, never
 * returned, and never included in an error message — a thrown parse error names the variable and
 * says nothing about its contents.
 */
function serviceAccount(): { client_email: string; private_key: string } {
  const raw = requireEnv('GCP_SA_KEY');
  try {
    const parsed = JSON.parse(raw) as { client_email?: string; private_key?: string };
    if (!parsed.client_email || !parsed.private_key) {
      throw new Error('missing client_email or private_key');
    }
    return { client_email: parsed.client_email, private_key: parsed.private_key };
  } catch {
    // Deliberately does not echo the value or the underlying parse error.
    throw new Error('GCP_SA_KEY is not a valid service-account JSON key.');
  }
}

async function createPool(): Promise<Pool> {
  const sa = serviceAccount();
  // The connector takes a GoogleAuth instance, not a bare credentials object. Building it here
  // keeps the key material inside this function: it goes from the environment variable into
  // GoogleAuth and nowhere else.
  const connector = new Connector({
    auth: new GoogleAuth({
      credentials: { client_email: sa.client_email, private_key: sa.private_key },
      scopes: ['https://www.googleapis.com/auth/sqlservice.admin'],
    }),
  });
  globalThis.__raffleConnector = connector;

  const opts = await connector.getOptions({
    instanceConnectionName: requireEnv('CLOUD_SQL_INSTANCE'),
    ipType: IpAddressTypes.PUBLIC,
  });

  return new Pool({
    ...opts,
    user: requireEnv('CLOUD_SQL_USER'),
    password: requireEnv('CLOUD_SQL_PASSWORD'),
    database: requireEnv('CLOUD_SQL_DB'),
    max: 2,
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 10_000,
  });
}

export async function pool(): Promise<Pool> {
  if (!globalThis.__rafflePool) {
    globalThis.__rafflePool = await createPool();
  }
  return globalThis.__rafflePool;
}

/** Run a unit of work on one client, always released. */
export async function withClient<T>(fn: (c: PoolClient) => Promise<T>): Promise<T> {
  const p = await pool();
  const client = await p.connect();
  try {
    return await fn(client);
  } finally {
    client.release();
  }
}

/**
 * Whether onboarding storage is configured at all.
 *
 * Used to decide whether the organiser console may open. It checks configuration only, never
 * connectivity: a page render must not depend on a database round trip, and a missing variable is
 * the failure this actually guards against.
 */
export function onboardingConfigured(): boolean {
  return Boolean(
    process.env.GCP_SA_KEY &&
      process.env.CLOUD_SQL_INSTANCE &&
      process.env.CLOUD_SQL_USER &&
      process.env.CLOUD_SQL_PASSWORD &&
      process.env.CLOUD_SQL_DB,
  );
}
