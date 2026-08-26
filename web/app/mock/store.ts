// Copyright (c) 2026 Northlatch Labs LLC. All rights reserved.
// Built-by: @projectx.sui /|\ · Co-authored-by: Claude
/**
 * The seam where the chain will be.
 *
 * `RaffleClient` is the whole surface the UI is allowed to touch. Today the only implementation
 * holds everything in memory; when `projectx_raffle::raffle_v1` is deployed a second
 * implementation talks to it and nothing above this file changes. Writing the interface now,
 * while there is only one implementation, is the cheap half — retrofitting a seam later is the
 * expensive half.
 *
 * Nothing here pretends to be a chain. It does not simulate latency it cannot predict, gas it
 * cannot price, or failures it would only be guessing at. It stores what a raffle knows so the
 * flow and the arithmetic can be exercised.
 */
import type { CommittedAnswer, RaffleSpec } from '../domain/raffle';
import { commitAnswer, headroom, lineTotal, validateSpec } from '../domain/raffle';

export interface Entry {
  readonly entrant: string;
  readonly quantity: number;
  readonly answer: CommittedAnswer;
  readonly paidMinor: bigint;
  readonly atMs: number;
  /** Free postal entries carry identical odds and pay nothing. RAFFLE-V1.md §2. */
  readonly free: boolean;
}

export interface RaffleView {
  readonly id: string;
  readonly spec: RaffleSpec;
  readonly sold: number;
  readonly grossMinor: bigint;
  readonly drawn: boolean;
  readonly refunding: boolean;
  readonly winner: string | null;
  readonly entries: readonly Entry[];
}

export interface RaffleClient {
  list(): Promise<RaffleView[]>;
  get(id: string): Promise<RaffleView | null>;
  create(spec: RaffleSpec): Promise<string>;
  ticketsOwnedBy(id: string, entrant: string): Promise<number>;
  buy(args: {
    id: string;
    entrant: string;
    quantity: number;
    selectedAnswerIndex: number;
    nowMs: number;
  }): Promise<Entry>;
}

const HOUR = 3_600_000;

/** Mirrors the figures on the live site, so the flow is exercised at a realistic scale. */
function seed(nowMs: number): { spec: RaffleSpec; entries: Entry[] } {
  const spec: RaffleSpec = {
    organiserLegalName: 'Example Competitions Ltd',
    title: 'Win a 2026 Land Rover Defender 110',
    prizeDescription:
      'A 2026 Land Rover Defender 110 X-Dynamic SE, in Santorini Black, delivered to the winner’s UK address. Twelve months road tax and insurance included.',
    ticketPriceMinor: 240n,
    totalTickets: 59_900,
    minTickets: 20_000,
    maxPerEntrant: 500,
    opensAtMs: nowMs - 48 * HOUR,
    closesAtMs: nowMs + 26 * HOUR,
    drawAtMs: nowMs + 27 * HOUR,
    question: {
      prompt: 'What is the capital of France?',
      answers: ['Paris', 'London', 'Amsterdam', 'Lisbon'],
      correctIndex: 0,
    },
    gasSponsored: true,
    freeRoutes: [
      {
        kind: 'postal',
        label: 'Free postal entry',
        instructions:
          'Send an unenclosed postcard with your full name, address, email and your answer to the skill question to: Example Competitions Ltd, PO Box 1234, London, W1A 1AA. One entry per postcard, one postcard per envelope. Must arrive before sales close.',
        maxPerEntrant: 1,
      },
      {
        kind: 'online',
        label: 'Free online entry',
        instructions:
          'Complete the free entry form once per calendar day, answering the same skill question. No purchase, no payment details. Your entry is added to the same draw with the same chance as a paid ticket.',
        maxPerEntrant: 1,
      },
    ],
  };
  // One synthetic entry standing in for the 31,097 already sold. It is a single record rather
  // than 31,097 fabricated ones, because inventing entrants would be inventing evidence.
  const entries: Entry[] = [
    {
      entrant: '(31,097 tickets sold before this session)',
      quantity: 31_097,
      answer: { selectedIndex: 0, correct: true, committedAtMs: nowMs - 40 * HOUR },
      paidMinor: 31_097n * spec.ticketPriceMinor,
      atMs: nowMs - 40 * HOUR,
      free: false,
    },
  ];
  return { spec, entries };
}

export class MockRaffleClient implements RaffleClient {
  private readonly raffles = new Map<string, { spec: RaffleSpec; entries: Entry[]; drawn: boolean; refunding: boolean; winner: string | null }>();
  private nextId = 1;

  constructor(nowMs: number = Date.now()) {
    const { spec, entries } = seed(nowMs);
    this.raffles.set('demo', { spec, entries, drawn: false, refunding: false, winner: null });
  }

  private view(id: string): RaffleView | null {
    const r = this.raffles.get(id);
    if (!r) return null;
    const sold = r.entries.reduce((n, e) => n + e.quantity, 0);
    const grossMinor = r.entries.reduce((n, e) => n + e.paidMinor, 0n);
    return { id, spec: r.spec, sold, grossMinor, drawn: r.drawn, refunding: r.refunding, winner: r.winner, entries: r.entries };
  }

  async list(): Promise<RaffleView[]> {
    return [...this.raffles.keys()].map((id) => this.view(id)!).filter(Boolean);
  }

  async get(id: string): Promise<RaffleView | null> {
    return this.view(id);
  }

  async create(spec: RaffleSpec): Promise<string> {
    validateSpec(spec);
    const id = `raffle-${this.nextId++}`;
    this.raffles.set(id, { spec, entries: [], drawn: false, refunding: false, winner: null });
    return id;
  }

  async ticketsOwnedBy(id: string, entrant: string): Promise<number> {
    const r = this.raffles.get(id);
    if (!r) return 0;
    return r.entries.filter((e) => e.entrant === entrant).reduce((n, e) => n + e.quantity, 0);
  }

  async buy({ id, entrant, quantity, selectedAnswerIndex, nowMs }: {
    id: string; entrant: string; quantity: number; selectedAnswerIndex: number; nowMs: number;
  }): Promise<Entry> {
    const r = this.raffles.get(id);
    if (!r) throw new Error('No such raffle.');

    const sold = r.entries.reduce((n, e) => n + e.quantity, 0);
    const owned = r.entries.filter((e) => e.entrant === entrant).reduce((n, e) => n + e.quantity, 0);
    const room = headroom(r.spec, owned, sold);
    if (quantity < 1 || quantity > room) throw new Error(`You can buy between 1 and ${room} tickets.`);

    // The answer is committed here, with the purchase, and travels with the entry. A wrong
    // answer does not block the sale — it is recorded, and the organiser's rules decide what it
    // means. See the note at the top of domain/raffle.ts.
    const answer = commitAnswer(r.spec.question, selectedAnswerIndex, nowMs);
    const entry: Entry = {
      entrant,
      quantity,
      answer,
      paidMinor: lineTotal(quantity, r.spec.ticketPriceMinor),
      atMs: nowMs,
      free: false,
    };
    r.entries.push(entry);
    return entry;
  }
}
