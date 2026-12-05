// Copyright (c) 2026 Northlatch Labs LLC. All rights reserved.
// Built-by: @projectx.sui · Co-authored-by: Claude

/**
 * The chain endpoint, spoken in the dialect the app already knows.
 *
 * # Why this exists
 *
 * Sui Foundation disabled JSON-RPC on its public fullnodes in July 2026, and the app moved to a
 * mirror. In November 2026 that mirror died too — and so did every other public JSON-RPC host we
 * could find. Checked by hand on 24 Nov 2026, one POST `sui_getChainIdentifier` each: Foundation
 * (deprecation notice), suiscan (404), publicnode ("deprecated, use gRPC"), Blast ("no longer
 * available"), BlockPI, OmniTech, 1RPC, drpc, Tatum, OnFinality, nodies, grove, chainstack (dead,
 * DNS-gone or erroring), Ankr (API key required). The age of the free public Sui JSON-RPC mirror
 * is over. What remains healthy is the official GraphQL endpoint, `graphql.mainnet.sui.io` —
 * keyless, free, and the direction the whole Sui toolchain is moving in.
 *
 * The app has one chain-reading implementation, `chain/client.ts` — six hundred lines of verified
 * read logic typed against the JSON-RPC `SuiClient` that dapp-kit hands the browser — and one
 * endpoint constant. Rewriting the reader against a different protocol would have been a protocol
 * migration with real money on the line. Instead this module *speaks JSON-RPC* and *answers from
 * GraphQL*:
 *
 * - the browser reaches it over HTTP, through `app/api/rpc/route.ts`, at the `RPC` constant;
 * - server code calls `handleRpc` in process, so a server render never makes an HTTP request to
 *   its own deployment — a self-call that would be a deployed function depending on its own
 *   availability, with a relative URL Node's fetch cannot even parse.
 *
 * # What is translated
 *
 * `sui_getObject`, `sui_multiGetObjects`, `suix_getOwnedObjects`, `suix_queryEvents` and
 * `sui_getChainIdentifier` — the five reads the app performs, each verified against live mainnet
 * responses on 24 Nov 2026 before this was written. The GraphQL `contents.json` of an object is
 * the same Move-field map the JSON-RPC served, with one shape difference rebuilt in
 * `nestDynamicWrappers`: JSON-RPC nests a `Table` as `{fields: {id: {id}, size}, type}` while
 * GraphQL flattens it to `{id, size}`.
 *
 * # What is deliberately NOT translated
 *
 * `sui_devInspectTransactionBlock` — behind it sit the free-entry ticket probe, the
 * organiser-allowlist check and the delisting read. GraphQL's `simulateTransaction` takes a
 * different transaction encoding and does not return Move return values in devInspect's shape;
 * faking a match would be a lie with money attached. Each of those callers already documents its
 * own failure mode — fail closed (allowlist), fail to zero (ticket probe), fail open (delistings)
 * — and each now exercises the mode it always claimed, exactly as during any RPC outage. Wiring
 * them to a simulation endpoint is follow-up work against real shapes, not a guess inside a fix.
 *
 * # Honest limits
 *
 * **The event window is capped.** GraphQL cannot seek to a JSON-RPC event cursor, so a window of
 * at most `MAX_EVENTS` matching events is read (ten GraphQL round trips at most, whatever the
 * caller does) and the caller's cursor is applied positionally inside it. If the catalogue ever
 * outgrows the window, a caller paging past the cap sees `hasNextPage` stay true while the page
 * repeats — bounded, and visible rather than a short list dressed as complete. Every catalogue
 * this platform has ever had fits many times over. Unbounded event paging against a public RPC
 * once cost this project 99,616 calls against a budget of 12; the cap is that scar's scar.
 *
 * **Upstream failure stays visible.** A GraphQL outage surfaces as JSON-RPC error code -32000,
 * which the HTTP route turns into HTTP 502 and the pages render as their usual "could not reach
 * the network" state. Nothing here invents data to keep a page looking alive.
 */

/** The official GraphQL endpoint. Overridable for tests and for a self-hosted instance. */
const GRAPHQL_URL = process.env.SUI_GRAPHQL_URL ?? 'https://graphql.mainnet.sui.io/graphql';

/** How long the upstream may take to answer one GraphQL query. */
const UPSTREAM_TIMEOUT_MS = 8_000;

/**
 * The event window, in events. 500 events = 10 GraphQL pages of 50, bounded whatever the caller
 * does. See "Honest limits" above for what a caller sees past the cap.
 */
const MAX_EVENTS = 500;

// ────────────────────────────────────────────────────────────────────────────────────────────
// JSON-RPC error plumbing
// ────────────────────────────────────────────────────────────────────────────────────────────

class RpcError extends Error {
  constructor(
    readonly code: number,
    message: string,
  ) {
    super(message);
  }
}

class UpstreamError extends RpcError {
  constructor(message: string) {
    super(-32000, `upstream GraphQL failed: ${message}`);
  }
}

const METHOD_NOT_SUPPORTED = -32601;
const INVALID_PARAMS = -32602;

// ────────────────────────────────────────────────────────────────────────────────────────────
// Address and type validation — the GraphQL query is built from these strings
// ────────────────────────────────────────────────────────────────────────────────────────────

function normalizeAddress(raw: unknown, what: string): string {
  if (typeof raw !== 'string' || !/^0[xX][0-9a-fA-F]{1,64}$/.test(raw)) {
    throw new RpcError(INVALID_PARAMS, `${what} is not a Sui address`);
  }
  return `0x${raw.slice(2).toLowerCase().padStart(64, '0')}`;
}

/** `package::module::Name` — generic arguments are stripped, where GraphQL's type filter wants it. */
function normalizeStructType(raw: unknown, what: string): string {
  if (typeof raw !== 'string' || !/^0[xX][0-9a-fA-F]{1,64}::[A-Za-z0-9_]+::[A-Za-z0-9_]+/.test(raw)) {
    throw new RpcError(INVALID_PARAMS, `${what} is not a Move struct type`);
  }
  return raw.replace(/<.*/, '');
}

/** A string embedded in a GraphQL query. A JSON string literal is a GraphQL string literal. */
function gqlLit(s: string): string {
  return JSON.stringify(s);
}

// ────────────────────────────────────────────────────────────────────────────────────────────
// GraphQL transport
// ────────────────────────────────────────────────────────────────────────────────────────────

async function gql<T = Record<string, unknown>>(
  query: string,
  revalidateSeconds?: number,
): Promise<T> {
  const next = typeof revalidateSeconds === 'number' ? { revalidate: revalidateSeconds } : undefined;
  let res: Response;
  try {
    res = await fetch(GRAPHQL_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ query }),
      signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
      ...(next ? { next } : {}),
    });
  } catch (err) {
    throw new UpstreamError(err instanceof Error ? err.message : 'network error');
  }
  if (!res.ok) throw new UpstreamError(`HTTP ${res.status}`);
  const json = (await res.json().catch(() => null)) as
    | { data?: T; errors?: { message: string }[] }
    | null;
  if (!json) throw new UpstreamError('malformed response body');
  if (json.errors?.length) throw new UpstreamError(json.errors.map((e) => e.message).join('; '));
  if (json.data === undefined || json.data === null) throw new UpstreamError('empty response');
  return json.data;
}

// ────────────────────────────────────────────────────────────────────────────────────────────
// Object reads
// ────────────────────────────────────────────────────────────────────────────────────────────

const OBJECT_FIELDS = `
  address
  digest
  version
  owner { __typename ... on AddressOwner { address { address } } }
  asMoveObject { contents { type { repr } json } }
`;

/**
 * Rebuilds the nesting JSON-RPC used where GraphQL flattens.
 *
 * JSON-RPC rendered a dynamic-field-backed collection as `{fields: {id: {id}, size}, type}`;
 * GraphQL's `contents.json` gives the same map flat: `{id, size}`. `readEntrant` walks the nested
 * shape, and the contract's entrant ledger is a `Table`, so the flat form is re-nested wherever
 * that two-key shape is recognised. Everything else — strings, numbers, arrays, `null`s — passes
 * through untouched.
 */
function nestDynamicWrappers(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(nestDynamicWrappers);
  if (v === null || typeof v !== 'object') return v;
  const o = v as Record<string, unknown>;
  const keys = Object.keys(o);
  if (
    keys.length === 2 &&
    typeof o.id === 'string' &&
    /^0[xX][0-9a-fA-F]{1,64}$/.test(o.id) &&
    'size' in o
  ) {
    return {
      fields: { id: { id: o.id }, size: o.size },
      type: '0x0000000000000000000000000000000000000000000000000000000000000002::table::Table',
    };
  }
  const out: Record<string, unknown> = {};
  for (const [k, val] of Object.entries(o)) out[k] = nestDynamicWrappers(val);
  return out;
}

interface ObjectOptions {
  showContent?: boolean;
  showType?: boolean;
  showOwner?: boolean;
}

interface JsonRpcObjectData {
  objectId: string;
  version: string;
  /** Every object carries one, packages included — JSON-RPC always served it. */
  digest?: string;
  owner?: unknown;
  type?: string;
  content?: unknown;
}

function objectDataFrom(
  node: Record<string, unknown> | null,
  options: ObjectOptions | undefined,
): JsonRpcObjectData | null {
  if (!node) return null;
  const moveObj = node.asMoveObject as
    | { contents?: { type?: { repr?: string }; json?: unknown } }
    | null;
  const contents = moveObj?.contents;
  // Base fields first, Move contents only when they exist: a Move *package* has no
  // asMoveObject (its payload is modules, not fields), and returning null for one — as the
  // first cut of this mapping did — made sui_getObject answer "objectNotFound" for the very
  // package the whole app is built on. The verify page now reads the live digest off that
  // object, so a package must come back as a found object with its identity and digest.
  const data: JsonRpcObjectData = {
    objectId: node.address as string,
    version: String(node.version),
  };
  if (typeof node.digest === 'string' && node.digest) data.digest = node.digest;
  if (options?.showOwner && node.owner != null) {
    const o = node.owner as { __typename: string; address?: { address?: string } | string };
    const ownerAddress = typeof o.address === 'object' && o.address !== null ? o.address.address : o.address;
    data.owner =
      o.__typename === 'AddressOwner' && ownerAddress
        ? { AddressOwner: ownerAddress }
        : o.__typename;
  }
  if (contents?.type?.repr) {
    if (options?.showType) data.type = contents.type.repr;
    if (options?.showContent) {
      data.content = {
        dataType: 'moveObject',
        type: contents.type.repr,
        fields: nestDynamicWrappers(contents.json ?? {}),
      };
    }
  }
  return data;
}

/** A missing object is a result-level error in Sui JSON-RPC, not a protocol-level one. */
function missingObject(): { data: null; error: { code: string; message?: string } } {
  return { data: null, error: { code: 'objectNotFound', message: 'object not found' } };
}

function readObjectOptions(raw: unknown): ObjectOptions {
  if (raw == null || typeof raw !== 'object') return {};
  const o = raw as Record<string, unknown>;
  const flag = (v: unknown) => v === true;
  return {
    showContent: flag(o.showContent),
    showType: flag(o.showType),
    showOwner: flag(o.showOwner),
  };
}

async function suiGetObject(params: unknown[], revalidate?: number) {
  const id = normalizeAddress(params[0], 'objectId');
  const options = readObjectOptions(params[1]);
  const data = await gql<{ object: Record<string, unknown> | null }>(
    `{ object(address: ${gqlLit(id)}) { ${OBJECT_FIELDS} } }`,
    revalidate,
  );
  const obj = objectDataFrom(data.object, options);
  // SuiObjectResponse: `result` IS `{data, error}` — data when found, the objectNotFound error
  // shape when not. client.ts reads `res.data?.content` off this, so the nesting is load-bearing.
  return obj == null ? missingObject() : { data: obj };
}

async function suiMultiGetObjects(params: unknown[], revalidate?: number) {
  const ids = Array.isArray(params[0]) ? params[0] : null;
  if (!ids || ids.length === 0) throw new RpcError(INVALID_PARAMS, 'ids must be a non-empty array');
  if (ids.length > 50) throw new RpcError(INVALID_PARAMS, 'at most 50 objects per call');
  const options = readObjectOptions(params[1]);
  const normalized = ids.map((raw) => normalizeAddress(raw, 'objectId'));
  const query = `{ ${normalized
    .map((id, i) => `r${i}: object(address: ${gqlLit(id)}) { ${OBJECT_FIELDS} }`)
    .join(' ')} }`;
  const data = await gql<Record<string, Record<string, unknown> | null>>(query, revalidate);
  // JSON-RPC's sui_multiGetObjects result IS the array of SuiObjectResponses — no {data} wrapper.
  // The SDK passes the transport result straight through, and client.ts iterates it directly.
  return normalized.map((_, i) => {
    const obj = objectDataFrom(data[`r${i}`] ?? null, options);
    return obj == null ? missingObject() : { data: obj };
  });
}

// ────────────────────────────────────────────────────────────────────────────────────────────
// Owned-object reads
// ────────────────────────────────────────────────────────────────────────────────────────────

async function suixGetOwnedObjects(params: unknown[], revalidate?: number) {
  const owner = normalizeAddress(params[0], 'owner');
  const opts = (params[1] ?? {}) as {
    filter?: { StructType?: string };
    options?: ObjectOptions;
  };
  const limit = Math.min(Number(params[3] ?? 50) || 50, 50);
  const cursor = params[2] as { gql?: string } | null;
  if (cursor != null && typeof cursor !== 'object') {
    throw new RpcError(INVALID_PARAMS, 'cursor must be null or an object');
  }
  const type = opts.filter?.StructType
    ? normalizeStructType(opts.filter.StructType, 'filter.StructType')
    : null;
  const filterParts = [`owner: ${gqlLit(owner)}`];
  if (type) filterParts.push(`type: ${gqlLit(type)}`);
  const after = typeof cursor?.gql === 'string' ? `, after: ${gqlLit(cursor.gql)}` : '';
  const options = opts.options;
  const data = await gql<{
    objects: {
      nodes: Record<string, unknown>[];
      pageInfo: { hasNextPage: boolean; endCursor: string | null };
    };
  }>(
    `{ objects(filter: { ${filterParts.join(', ')} }, first: ${limit}${after}) {
        nodes { ${OBJECT_FIELDS} }
        pageInfo { hasNextPage endCursor }
      } }`,
    revalidate,
  );
  return {
    data: data.objects.nodes.map(
      (node) => {
        const obj = objectDataFrom(node, options);
        return obj == null ? { data: null } : { data: obj };
      },
    ),
    nextCursor:
      data.objects.pageInfo.hasNextPage && data.objects.pageInfo.endCursor
        ? { gql: data.objects.pageInfo.endCursor }
        : null,
    hasNextPage: data.objects.pageInfo.hasNextPage,
  };
}

// ────────────────────────────────────────────────────────────────────────────────────────────
// Event reads
// ────────────────────────────────────────────────────────────────────────────────────────────

interface MappedEvent {
  id: { txDigest: string; eventSeq: string };
  type: string;
  parsedJson: unknown;
  /** JSON-RPC carried this as a string; the app `Number()`s it. Faithful beats pretty. */
  timestampMs: string;
  sender: string;
  txDigest: string;
}

function eventFilter(raw: unknown): { type?: string; module?: string } {
  if (raw == null || typeof raw !== 'object') {
    throw new RpcError(INVALID_PARAMS, 'event filter must be an object');
  }
  const o = raw as Record<string, unknown>;
  if (typeof o.MoveEventType === 'string') {
    return { type: normalizeStructType(o.MoveEventType, 'MoveEventType') };
  }
  if (typeof o.MoveModule === 'object' && o.MoveModule !== null) {
    const m = o.MoveModule as { package?: unknown; module?: unknown };
    const pkg = normalizeAddress(m.package, 'MoveModule.package');
    if (typeof m.module !== 'string' || !/^[A-Za-z0-9_]+$/.test(m.module)) {
      throw new RpcError(INVALID_PARAMS, 'MoveModule.module is not a module name');
    }
    return { module: `${pkg}::${m.module}` };
  }
  throw new RpcError(INVALID_PARAMS, 'only MoveEventType and MoveModule filters are supported');
}

const EVENT_FIELDS = `
  timestamp
  sequenceNumber
  transaction { digest }
  sender { address }
  contents { type { repr } json }
`;

function mapEventNode(node: Record<string, unknown>): MappedEvent {
  const contents = node.contents as { type?: { repr?: string }; json?: unknown } | null;
  const digest = (node.transaction as { digest?: string } | null)?.digest ?? '';
  const ms = Date.parse(String(node.timestamp ?? ''));
  return {
    id: { txDigest: digest, eventSeq: String(node.sequenceNumber ?? '0') },
    type: contents?.type?.repr ?? '',
    parsedJson: contents?.json ?? null,
    timestampMs: Number.isFinite(ms) ? String(ms) : '0',
    sender: ((node.sender as { address?: string } | null)?.address ?? '').toLowerCase(),
    txDigest: digest,
  };
}

function cursorKey(cursor: unknown): { txDigest: string; eventSeq: string } | null {
  if (cursor == null) return null;
  if (typeof cursor !== 'object') {
    throw new RpcError(INVALID_PARAMS, 'cursor must be null or an object');
  }
  const c = cursor as { txDigest?: unknown; eventSeq?: unknown };
  if (typeof c.txDigest !== 'string' || typeof c.eventSeq !== 'string') {
    throw new RpcError(INVALID_PARAMS, 'cursor must carry txDigest and eventSeq');
  }
  return { txDigest: c.txDigest, eventSeq: c.eventSeq };
}

/**
 * The bounded event window.
 *
 * Ascending reads page forward from the oldest event. Descending reads page backward from the
 * newest — GraphQL offers no "seek to end then walk back by absolute position", but `last` with
 * `before` does exactly that walk — so the assembled window is already newest-first. Either way
 * the cost is at most MAX_EVENTS/50 round trips, whatever the catalogue does.
 */
async function fetchEventWindow(
  filter: { type?: string; module?: string },
  descending: boolean,
  revalidate?: number,
): Promise<MappedEvent[]> {
  const filterLit = filter.type ? `type: ${gqlLit(filter.type)}` : `module: ${gqlLit(filter.module ?? '')}`;
  const events: MappedEvent[] = [];

  if (!descending) {
    let after: string | null = null;
    while (events.length < MAX_EVENTS) {
      const afterPart: string = after ? `, after: ${gqlLit(after)}` : '';
      const data: { events: { nodes: Record<string, unknown>[]; pageInfo: { hasNextPage: boolean; endCursor: string | null } } } =
        await gql(
          `{ events(filter: { ${filterLit} }, first: 50${afterPart}) {
            nodes { ${EVENT_FIELDS} }
            pageInfo { hasNextPage endCursor }
          } }`,
          revalidate,
        );
      for (const node of data.events.nodes) events.push(mapEventNode(node));
      if (!data.events.pageInfo.hasNextPage || !data.events.pageInfo.endCursor) break;
      after = data.events.pageInfo.endCursor;
    }
    return events; // oldest first
  }

  let before: string | null = null;
  while (events.length < MAX_EVENTS) {
    const beforePart: string = before ? `, before: ${gqlLit(before)}` : '';
    const data: { events: { nodes: Record<string, unknown>[]; pageInfo: { hasPreviousPage: boolean; startCursor: string | null } } } =
      await gql(
        `{ events(filter: { ${filterLit} }, last: 50${beforePart}) {
          nodes { ${EVENT_FIELDS} }
          pageInfo { hasPreviousPage startCursor }
        } }`,
        revalidate,
      );
    // Each backward batch arrives oldest-first within itself; batches are newest batch first.
    for (const node of data.events.nodes) events.push(mapEventNode(node));
    if (!data.events.pageInfo.hasPreviousPage || !data.events.pageInfo.startCursor) break;
    before = data.events.pageInfo.startCursor;
  }
  return events.reverse(); // newest first overall
}

async function suixQueryEvents(params: unknown[], revalidate?: number) {
  const filter = eventFilter(params[0]);
  const cursor = cursorKey(params[1]);
  const limit = Math.min(Number(params[2] ?? 50) || 50, MAX_EVENTS);
  const descending = params[3] === true;

  const window = await fetchEventWindow(filter, descending, revalidate);

  let start = 0;
  if (cursor) {
    const idx = window.findIndex(
      (e) => e.id.txDigest === cursor.txDigest && e.id.eventSeq === cursor.eventSeq,
    );
    if (idx >= 0) start = idx + 1;
  }

  const page = window.slice(start, start + limit);
  const last = page[page.length - 1];
  return {
    data: page.map((e) => ({
      id: e.id,
      type: e.type,
      parsedJson: e.parsedJson,
      timestampMs: e.timestampMs,
      sender: e.sender,
      txDigest: e.txDigest,
    })),
    nextCursor: last ? { txDigest: last.id.txDigest, eventSeq: last.id.eventSeq } : null,
    hasNextPage: Boolean(last) && start + limit < window.length,
  };
}

// ────────────────────────────────────────────────────────────────────────────────────────────
// Dynamic-field enumeration
// ────────────────────────────────────────────────────────────────────────────────────────────

/**
 * `suix_getDynamicFields`: the Platform's allowlist and delisting markers, one page at a time.
 *
 * JSON-RPC names each field `{name: {type, value}, objectType, objectId, ...}`; GraphQL's
 * `dynamicFields` gives `{name: {type: {repr}, json}, value: {...}}` on the parent object. The
 * app's consumer matches on `name.type.includes('::Delisted')` and reads
 * `name.value.raffle`, both of which this reconstruction serves.
 */
async function suixGetDynamicFields(params: unknown[], revalidate?: number) {
  const parentId = normalizeAddress(params[0], 'parentId');
  const limit = Math.min(Number(params[2] ?? 50) || 50, 50);
  const cursor = params[1] as { gql?: string } | null;
  if (cursor != null && typeof cursor !== 'object') {
    throw new RpcError(INVALID_PARAMS, 'cursor must be null or an object');
  }
  const after = typeof cursor?.gql === 'string' ? `, after: ${gqlLit(cursor.gql)}` : '';
  const data = await gql<{
    object: {
      dynamicFields: {
        nodes: {
          address: string;
          name: { type: { repr: string }; json: unknown };
        }[];
        pageInfo: { hasNextPage: boolean; endCursor: string | null };
      } | null;
    } | null;
  }>(
    `{ object(address: ${gqlLit(parentId)}) {
        dynamicFields(first: ${limit}${after}) {
          nodes { address name { type { repr } json } }
          pageInfo { hasNextPage endCursor }
        }
      } }`,
    revalidate,
  );
  const conn = data.object?.dynamicFields;
  return {
    data: (conn?.nodes ?? []).map((n) => ({
      objectId: n.address,
      name: { type: n.name.type.repr, value: n.name.json },
      objectType: 'DynamicField',
    })),
    nextCursor:
      conn?.pageInfo.hasNextPage && conn.pageInfo.endCursor
        ? { gql: conn.pageInfo.endCursor }
        : null,
    hasNextPage: conn?.pageInfo.hasNextPage ?? false,
  };
}

// ────────────────────────────────────────────────────────────────────────────────────────────
// Chain identifier
// ────────────────────────────────────────────────────────────────────────────────────────────

/** Base58 (Bitcoin alphabet) to number, low 64 bits — GraphQL's `chainIdentifier` is a u64 as b58. */
function base58ToU64(s: string): number {
  const ALPHABET = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
  let n = 0n;
  for (const c of s) {
    const i = ALPHABET.indexOf(c);
    if (i < 0) throw new UpstreamError(`chainIdentifier is not base58 (saw ${JSON.stringify(c)})`);
    n = n * 58n + BigInt(i);
  }
  return Number(n & 0xffffffffffffffffn);
}

async function suiGetChainIdentifier(_params: unknown[], revalidate?: number) {
  const data = await gql<{ chainIdentifier: string }>(`{ chainIdentifier }`, revalidate);
  return { result: base58ToU64(data.chainIdentifier) };
}

// ────────────────────────────────────────────────────────────────────────────────────────────
// Dispatch
// ────────────────────────────────────────────────────────────────────────────────────────────

// A JSON-RPC result is usually an object, but sui_multiGetObjects' result is a bare array — the
// protocol allows both, and the dispatch type has to allow what the wire carries, not what is
// convenient.
type RpcResult = Record<string, unknown> | unknown[];

const METHODS: Record<string, (params: unknown[], revalidate?: number) => Promise<RpcResult>> = {
  sui_getObject: suiGetObject,
  sui_multiGetObjects: suiMultiGetObjects,
  suix_getOwnedObjects: suixGetOwnedObjects,
  suix_getDynamicFields: suixGetDynamicFields,
  suix_queryEvents: suixQueryEvents,
  sui_getChainIdentifier: suiGetChainIdentifier,
};

const NOT_SUPPORTED = new Set([
  'sui_devInspectTransactionBlock',
  'sui_dryRunTransactionBlock',
  'suix_getDynamicFieldObject',
]);

async function dispatch(method: string, params: unknown[], revalidate?: number): Promise<RpcResult> {
  const handler = METHODS[method];
  if (handler) return handler(params, revalidate);
  if (NOT_SUPPORTED.has(method)) {
    throw new RpcError(
      METHOD_NOT_SUPPORTED,
      `${method} is not served by this bridge; GraphQL cannot reproduce devInspect's ` +
        `return-value shape. Callers of it fail closed/open by their own documented design.`,
    );
  }
  throw new RpcError(METHOD_NOT_SUPPORTED, `method ${method} is not served by this bridge`);
}

export interface RpcResponse {
  jsonrpc: '2.0';
  id: unknown;
  result?: RpcResult;
  error?: { code: number; message: string };
}

interface JsonRpcRequest {
  jsonrpc?: unknown;
  id?: unknown;
  method?: unknown;
  params?: unknown;
}

async function handleOne(req: JsonRpcRequest, revalidate?: number): Promise<RpcResponse> {
  const id = req.id ?? null;
  const method = typeof req.method === 'string' ? req.method : '';
  const params = Array.isArray(req.params) ? req.params : [];
  try {
    if (!method) throw new RpcError(INVALID_PARAMS, 'missing method');
    const result = await dispatch(method, params, revalidate);
    return { jsonrpc: '2.0', id, result };
  } catch (err) {
    if (err instanceof RpcError) {
      return { jsonrpc: '2.0', id, error: { code: err.code, message: err.message } };
    }
    return {
      jsonrpc: '2.0',
      id,
      error: { code: -32603, message: err instanceof Error ? err.message : 'internal error' },
    };
  }
}

/**
 * One JSON-RPC request or batch, answered from GraphQL.
 *
 * `revalidateSeconds` threads the caller's caching window onto the upstream GraphQL reads, so a
 * server page and the reads that feed it keep sharing one clock length (the invariant
 * `server.test.ts` has pinned since the server reader existed).
 */
export async function handleRpc(
  body: unknown,
  revalidateSeconds?: number,
): Promise<RpcResponse | RpcResponse[]> {
  if (Array.isArray(body)) {
    return Promise.all(body.map((r) => handleOne(r as JsonRpcRequest, revalidateSeconds)));
  }
  return handleOne(body as JsonRpcRequest, revalidateSeconds);
}

/** Whether a response (or any response in a batch) is an upstream failure — HTTP 502 material. */
export function isUpstreamFailure(res: RpcResponse | RpcResponse[]): boolean {
  const one = (r: RpcResponse) => r.error?.code === -32000;
  return Array.isArray(res) ? res.some(one) : one(res);
}
