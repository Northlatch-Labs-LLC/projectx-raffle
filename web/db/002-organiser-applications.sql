-- Copyright (c) 2026 Northlatch Labs LLC. All rights reserved.
-- Built-by: @projectx.sui /|\ · Co-authored-by: Claude
--
-- Organiser applications — the step that was missing between "someone wants to run competitions"
-- and "an address is on the on-chain allowlist".
--
-- # Why this table exists, and why it is not `organiser_competitions`
--
-- `001` records an organiser *per competition*: it is written on the way to creating one, and it
-- is keyed by `raffle_id`. That is the right shape for disclosure, and the wrong shape for
-- admission, because it can only be written by someone who is already admitted —
-- `create_raffle_v2` aborts with `EOrganiserNotAllowed` otherwise. The facts an approver needs in
-- order to *decide* were therefore only obtainable from parties who had already been decided
-- about. This table breaks that circle: it is keyed by wallet address, it is writable by anyone,
-- and nothing on chain is touched until a human approves it.
--
-- # Registration number is the point of the whole record
--
-- D-135: only legally registered raffle businesses are admitted. D-140 names the weak joint —
-- `organiser_legal_name` is free text the contract cannot check, and admission binds to an
-- *address*. The register name and number captured here are what make the read-back in
-- `ORGANISER-ADMISSION.md` §5 possible at all: without them an approver is checking a typed
-- string against nothing.
--
-- # Ordering, and why it is the opposite of `001`
--
-- In `001` the database write happens *before* the chain transaction, because a competition on
-- chain with no organiser behind it is the state the gate exists to prevent. Here the order is
-- reversed on purpose: `allow_organiser` executes first and its digest is recorded afterwards.
-- The chain is the source of truth for permission, so the failure modes are not symmetric —
-- approved-on-chain-but-unrecorded is an unlogged approval, while recorded-approved-but-not-on-chain
-- would tell an approver that someone may create when the contract will refuse them. Fail toward
-- the chain.

BEGIN;

CREATE TABLE IF NOT EXISTS organiser_applications (
  id                        BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,

  -- The address that will be admitted. Lower-cased before insert; the contract compares bytes.
  wallet_address            TEXT        NOT NULL
                            CHECK (wallet_address ~ '^0x[0-9a-f]{1,64}$'),

  -- The legal entity, exactly as registered. This is the string a later competition's on-chain
  -- `organiser_legal_name` is read back against.
  organiser_legal_name      TEXT        NOT NULL
                            CHECK (length(btrim(organiser_legal_name)) BETWEEN 2 AND 200),

  -- The register and the number in it. Both required: a number without a register names nothing,
  -- and a register without a number is not checkable.
  register_name             TEXT        NOT NULL
                            CHECK (length(btrim(register_name)) BETWEEN 2 AND 120),
  registration_number       TEXT        NOT NULL
                            CHECK (length(btrim(registration_number)) BETWEEN 2 AND 64),

  organiser_country         CHAR(2)     NOT NULL CHECK (organiser_country ~ '^[A-Z]{2}$'),
  organiser_state           TEXT        NULL
                            CHECK (organiser_state IS NULL OR organiser_state ~ '^[A-Z0-9]{2,3}$'),

  contact_name              TEXT        NOT NULL
                            CHECK (length(btrim(contact_name)) BETWEEN 2 AND 200),
  organiser_email           TEXT        NOT NULL CHECK (position('@' IN organiser_email) > 1),
  website_url               TEXT        NULL,

  -- Which of the three lawful shapes they intend to run. Same three the competition gate accepts,
  -- so an applicant cannot describe one thing at admission and create another kind later without
  -- that being visible.
  intended_competition_type TEXT        NOT NULL
                            CHECK (intended_competition_type IN
                                   ('free_entry', 'skill_based', 'paid_with_free_alternative')),

  -- The Organiser Terms as published at the moment of acceptance.
  terms_hash                CHAR(64)    NOT NULL CHECK (terms_hash ~ '^[0-9a-f]{64}$'),
  accepted_at               TIMESTAMPTZ NOT NULL DEFAULT now(),

  status                    TEXT        NOT NULL DEFAULT 'pending'
                            CHECK (status IN ('pending', 'approved', 'rejected', 'withdrawn')),
  reviewed_at               TIMESTAMPTZ NULL,
  reviewed_note             TEXT        NULL,

  -- The digest of the `allow_organiser` transaction. Present exactly when status is 'approved',
  -- so the record can always be checked against the chain rather than believed.
  approval_tx_digest        TEXT        NULL,

  created_at                TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at                TIMESTAMPTZ NOT NULL DEFAULT now(),

  -- A US applicant must name a state: the excluded list is applied per state, so a US row without
  -- one has not actually been screened.
  CONSTRAINT app_us_requires_state
    CHECK (organiser_country <> 'US' OR organiser_state IS NOT NULL),

  -- A decision and its timestamp arrive together or not at all.
  CONSTRAINT app_review_is_complete
    CHECK ((status = 'pending') = (reviewed_at IS NULL)),

  -- A refusal must say why. The applicant is told, and a refusal with no reason is not reviewable
  -- by anyone later, including the person who made it.
  CONSTRAINT app_rejected_requires_note
    CHECK (status <> 'rejected' OR length(btrim(coalesce(reviewed_note, ''))) > 0),

  -- An approval must carry the transaction that granted it. Without this the table could claim
  -- someone is admitted while the contract refuses them, which is the one lie this record must
  -- not be able to tell.
  CONSTRAINT app_approved_requires_digest
    CHECK (status <> 'approved' OR length(btrim(coalesce(approval_tx_digest, ''))) > 0)
);

-- One live application per wallet. A partial index rather than a plain UNIQUE, because a rejected
-- or withdrawn applicant must be able to apply again — a permanent lockout on a first refusal is
-- not a policy anyone chose.
CREATE UNIQUE INDEX IF NOT EXISTS organiser_applications_one_open_per_wallet
  ON organiser_applications (wallet_address)
  WHERE status = 'pending';

-- An address may only be approved once at a time, so the queue cannot show two live grants for
-- one wallet after a re-application.
CREATE UNIQUE INDEX IF NOT EXISTS organiser_applications_one_approval_per_wallet
  ON organiser_applications (wallet_address)
  WHERE status = 'approved';

CREATE INDEX IF NOT EXISTS organiser_applications_status_created
  ON organiser_applications (status, created_at DESC);

-- `updated_at` maintained by the database, never by the caller. A timestamp the submitting party
-- controls is not evidence — the same rule `001` applies to `accepted_at`.
CREATE OR REPLACE FUNCTION organiser_applications_touch() RETURNS trigger AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS organiser_applications_touch_trg ON organiser_applications;
CREATE TRIGGER organiser_applications_touch_trg
  BEFORE UPDATE ON organiser_applications
  FOR EACH ROW EXECUTE FUNCTION organiser_applications_touch();

COMMIT;
