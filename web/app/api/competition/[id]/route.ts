// Copyright (c) 2026 Northlatch Labs LLC. All rights reserved.
// Built-by: @projectx.sui /|\ · Co-authored-by: Claude
import { NextResponse } from 'next/server';

import { recordForRaffle } from '../../../lib/onboarding-repo';
import { COMPETITION_TYPE_LABELS } from '../../../domain/onboarding';

/**
 * Public disclosure data for one competition (spec R4).
 *
 * # What is deliberately public here, and what is not
 *
 * The organiser's legal name, country, contact email and declared competition type are published
 * *on purpose*. Naming the promoter is the entire point of the disclosure block, and the organiser
 * consents to exactly this list in the acceptance text before the record is written. The Privacy
 * Policy says the same in §1.
 *
 * Everything else in the record stays server-side: the internal id, the wallet address that
 * accepted, the acceptance timestamp and the terms hash. Those are evidence for a dispute, not
 * information an entrant needs, and publishing an address alongside a legal name links a person to
 * a wallet for no benefit to anyone.
 *
 * # Failure behaviour
 *
 * A missing record and an unreachable database both return `{ record: null }` with HTTP 200, and
 * the page then renders "not recorded" for the fields the chain does not carry. A competition page
 * must not fail to load because a compliance database is down — the entrant still needs to see the
 * chain state, the rules and the free-entry route.
 */
export const dynamic = 'force-dynamic';

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;

  // Sui object ids are 0x + up to 64 hex. Rejecting anything else keeps a malformed path from
  // reaching the query at all.
  if (!/^0x[0-9a-fA-F]{1,64}$/.test(id)) {
    return NextResponse.json({ error: 'invalid competition id' }, { status: 400 });
  }

  const record = await recordForRaffle(id.toLowerCase());
  if (!record) return NextResponse.json({ record: null });

  return NextResponse.json({
    record: {
      organiserLegalName: record.organiserLegalName,
      organiserCountry: record.organiserCountry,
      organiserState: record.organiserState,
      organiserEmail: record.organiserEmail,
      competitionType: record.competitionType,
      competitionTypeLabel: COMPETITION_TYPE_LABELS[record.competitionType],
      prizeDescription: record.prizeDescription,
      prizeValueUsdCents: record.prizeValueUsdCents,
      organiserTermsUrl: record.organiserTermsUrl,
      usesTemplate: record.usesTemplate,
      delisted: record.delistedAt !== null,
    },
  });
}
