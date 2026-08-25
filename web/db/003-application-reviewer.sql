-- Copyright (c) 2026 Northlatch Labs LLC. All rights reserved.
-- Built-by: @projectx.sui /|\ · Co-authored-by: Claude
--
-- Record WHO decided each application.
--
-- `002` recorded the decision, when it was taken, the reason for a refusal and the transaction
-- that granted an approval — everything except the one fact an audit actually starts from. The
-- reviewer's address is already proven at the moment of the decision: `authenticateAdmin` verifies
-- a signature over a fresh challenge and confirms that signer holds the `PlatformCap` on chain.
-- It was simply being discarded.
--
-- That matters more here than in most places. The `PlatformCap` is transferable, so "the capability
-- holder approved it" is not a fixed identity — it is whoever held the cap at that moment, and
-- without the address there is no way to establish which. D-135 leaves "who signs off" open as an
-- operator decision; this is the column that makes any answer to it checkable afterwards.
--
-- Also widens the revocation path. `markRevoked` previously wrote `rejected`, which conflates two
-- different events: never admitted, versus admitted and later withdrawn. It now writes `withdrawn`
-- — already permitted by `002`'s status CHECK — and clears `approval_tx_digest`, because a digest
-- left behind points at a grant that has since been reversed on chain.

BEGIN;

ALTER TABLE organiser_applications
  ADD COLUMN IF NOT EXISTS reviewed_by_address TEXT NULL
  CHECK (reviewed_by_address IS NULL OR reviewed_by_address ~ '^0x[0-9a-f]{1,64}$');

-- A decision without a decider is not reviewable. Enforced only for rows decided from now on:
-- existing rows predate the column and cannot be back-filled truthfully, and inventing an address
-- for them would be worse than leaving the gap visible.
--
-- NOT VALID skips the check against existing rows while applying it to every future insert and
-- update. Deliberately never VALIDATEd — doing so would fail on exactly the historic rows this
-- clause exists to tolerate.
-- `ADD COLUMN IF NOT EXISTS` above says this file is meant to tolerate a second run, but
-- `ADD CONSTRAINT` has no IF NOT EXISTS form in PostgreSQL: a re-run would abort with
-- duplicate_object and roll the whole transaction back, so the file would only be idempotent
-- until the first time anyone actually relied on it. Guarded explicitly.
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
     WHERE conname = 'app_decision_names_its_reviewer'
       AND conrelid = 'organiser_applications'::regclass
  ) THEN
    ALTER TABLE organiser_applications
      ADD CONSTRAINT app_decision_names_its_reviewer
      CHECK (status = 'pending' OR reviewed_by_address IS NOT NULL) NOT VALID;
  END IF;
END $$;

-- A withdrawn approval must not keep pointing at the transaction that granted it.
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
     WHERE conname = 'app_withdrawn_clears_digest'
       AND conrelid = 'organiser_applications'::regclass
  ) THEN
    ALTER TABLE organiser_applications
      ADD CONSTRAINT app_withdrawn_clears_digest
      CHECK (status <> 'withdrawn' OR approval_tx_digest IS NULL) NOT VALID;
  END IF;
END $$;

COMMIT;
