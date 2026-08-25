-- Organiser onboarding (migration spec Task R3)
--
-- One row per competition, written before the competition can be created on chain, holding the
-- facts the chain cannot: the organiser's contact email, the competition's declared type, the
-- prize's stated value, and the organiser's acceptance of a specific version of the Organiser
-- Terms.
--
-- # Why this is off chain
--
-- An email address on a public ledger is permanent and world-readable. The Privacy Policy grants
-- erasure rights and sets a retention period of "the competition plus 6 years"; neither is
-- possible on chain. So the identifying data lives here and the chain holds only what it must —
-- the organiser's legal name, which is already public on the competition page by design.
--
-- # What makes a record trustworthy
--
-- `terms_hash` is the SHA-256 of the exact Organiser Terms document the organiser was shown. If
-- the document is later edited, old acceptances still point at what was actually accepted, and a
-- dispute is settled by comparing hashes rather than by anyone's memory of the wording. Storing a
-- version label instead would be worthless the first time a document was edited without a bump.
--
-- `accepted_at` is set by the database (`now()`), not by the application and never by the client:
-- an acceptance timestamp the submitting party controls is not evidence of anything.

CREATE TABLE IF NOT EXISTS organiser_competitions (
  -- Surrogate key. The on-chain raffle id is filled in *after* the create transaction succeeds,
  -- so it cannot be the primary key: the record has to exist before the chain object does, or the
  -- gate is not a gate.
  id                      BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,

  raffle_id               TEXT UNIQUE,

  -- Who is running it. Published on the competition page; the organiser consents to that in the
  -- acceptance text, which is why consent and publication are recorded together.
  organiser_legal_name    TEXT        NOT NULL CHECK (length(btrim(organiser_legal_name)) BETWEEN 2 AND 200),
  organiser_country       CHAR(2)     NOT NULL CHECK (organiser_country ~ '^[A-Z]{2}$'),
  organiser_state         TEXT        NULL     CHECK (organiser_state IS NULL OR organiser_state ~ '^[A-Z0-9]{2,3}$'),
  organiser_email         TEXT        NOT NULL CHECK (position('@' IN organiser_email) > 1),

  -- The three lawful shapes from the Organiser Terms §3(c). Anything else is refused, at the
  -- column, so a future code path cannot introduce a fourth by accident.
  competition_type        TEXT        NOT NULL
                          CHECK (competition_type IN ('free_entry', 'skill_based', 'paid_with_free_alternative')),

  prize_description       TEXT        NOT NULL CHECK (length(btrim(prize_description)) BETWEEN 2 AND 2000),
  -- Integer cents. Money is never a float; a prize "worth 10.00" that rounds to 9.999999 in a
  -- dispute is a problem nobody should have to have.
  prize_value_usd_cents   BIGINT      NOT NULL CHECK (prize_value_usd_cents >= 0),

  -- The organiser's own terms, or NULL meaning "the Participant Terms template applies" — which
  -- the organiser is told explicitly at the point of acceptance.
  organiser_terms_url     TEXT        NULL,
  organiser_terms_text    TEXT        NULL,

  -- Acceptance. All three together or the row is meaningless, enforced below rather than by
  -- convention.
  terms_hash              CHAR(64)    NOT NULL CHECK (terms_hash ~ '^[0-9a-f]{64}$'),
  accepted_at             TIMESTAMPTZ NOT NULL DEFAULT now(),
  accepted_by_address     TEXT        NOT NULL CHECK (accepted_by_address ~ '^0x[0-9a-f]{1,64}$'),

  -- Set when an admin delists (Task R6). The chain is untouched; this only hides it from the
  -- interface, and the reason is recorded so a delisting is a dated statement rather than a flag.
  delisted_at             TIMESTAMPTZ NULL,
  delisted_reason         TEXT        NULL,

  created_at              TIMESTAMPTZ NOT NULL DEFAULT now(),

  -- A US organiser must name a state: the excluded-jurisdictions list carries sub-national
  -- entries (CA-QC), and screening a US organiser without a state cannot be done.
  CONSTRAINT us_requires_state CHECK (organiser_country <> 'US' OR organiser_state IS NOT NULL),

  -- Delisting is a pair: a time and a reason, or neither.
  CONSTRAINT delist_is_complete CHECK ((delisted_at IS NULL) = (delisted_reason IS NULL))
);

CREATE INDEX IF NOT EXISTS organiser_competitions_raffle_id_idx
  ON organiser_competitions (raffle_id) WHERE raffle_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS organiser_competitions_address_idx
  ON organiser_competitions (accepted_by_address);

-- An append-only record of every accepted version, kept separately from the competition row.
--
-- The competition row can be corrected — a typo in a prize description, a delisting. An
-- acceptance cannot: it is a statement someone made at a moment, and the whole reason to keep it
-- is that it is not editable afterwards. Separating the two means a correction to the former can
-- never quietly rewrite the latter.
CREATE TABLE IF NOT EXISTS organiser_acceptances (
  id                      BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  organiser_email         TEXT        NOT NULL,
  organiser_legal_name    TEXT        NOT NULL,
  accepted_by_address     TEXT        NOT NULL,
  terms_hash              CHAR(64)    NOT NULL CHECK (terms_hash ~ '^[0-9a-f]{64}$'),
  accepted_at             TIMESTAMPTZ NOT NULL DEFAULT now(),
  -- The competition this acceptance was given for, once it exists on chain.
  raffle_id               TEXT        NULL
);

CREATE INDEX IF NOT EXISTS organiser_acceptances_email_idx ON organiser_acceptances (organiser_email);
