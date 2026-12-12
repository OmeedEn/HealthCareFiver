-- 20261211100100_harden_contract_review_payment_rls.sql
-- Close self-service write holes left in the original (20250523000011) RLS
-- policies for the contracts / reviews / payments / disputes / timesheets
-- tables. Same approach as 20260930000008: policies for row scope, BEFORE
-- triggers (SECURITY INVOKER + is_privileged_writer()) for column rules.
-- service_role (webhooks, admin server code) and admins are unaffected.
--
--   * payments_insert_admin allowed ANY signed-in user to insert a payment
--     row with payer_id = self and an arbitrary payee / amount / status
--     (e.g. 'released'), which shows up on the payee's payments page as
--     real income. Payments are only written by the Stripe webhook and
--     create-payment-intent (service role). -> admin-only insert.
--   * reviews_insert_party never tied reviewee_id to the contract, so a
--     party to ANY completed contract could review (and tank the rating of)
--     any user. reviews_update_own let the reviewer move a review to another
--     reviewee/contract and set admin_hidden = false, undoing moderation.
--   * contracts_insert_facility / contracts_update_{contractor,facility}
--     let a party set platform_fee_pct (create-payment-intent charges the
--     application fee from it, so a facility could pay ~0% platform fee) and
--     reassign the contract to another contractor/facility.
--   * disputes_insert_party let anyone open a dispute "against" any user on
--     any contract, pre-set to a resolved status with a resolution text.
--   * timesheets_insert_contractor did not check the contract, and the
--     contractor policies let a contractor create / move a timesheet
--     straight to 'approved' / 'paid' with approved_by filled in.

-- ============================================================
-- PAYMENTS: inserts are server-side only
-- ============================================================
DROP POLICY IF EXISTS "payments_insert_admin" ON payments;
CREATE POLICY "payments_insert_admin"
  ON payments FOR INSERT
  TO authenticated
  WITH CHECK ((SELECT is_admin()));

-- ============================================================
-- REVIEWS: reviewee must be the other party; identity + moderation columns
-- are fixed after insert
-- ============================================================
DROP POLICY IF EXISTS "reviews_insert_party" ON reviews;
CREATE POLICY "reviews_insert_party"
  ON reviews FOR INSERT
  TO authenticated
  WITH CHECK (
    reviewer_id = (SELECT auth.uid())
    AND admin_hidden = FALSE
    AND EXISTS (
      SELECT 1 FROM contracts c
      WHERE c.id = contract_id
        AND c.status = 'completed'
        AND (
          (c.contractor_id = (SELECT auth.uid()) AND reviewee_id = c.facility_id)
          OR (c.facility_id = (SELECT auth.uid()) AND reviewee_id = c.contractor_id)
        )
    )
  );

CREATE OR REPLACE FUNCTION protect_review_columns()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
BEGIN
  IF is_privileged_writer() THEN
    RETURN NEW;
  END IF;
  IF NEW.reviewer_id IS DISTINCT FROM OLD.reviewer_id
    OR NEW.reviewee_id IS DISTINCT FROM OLD.reviewee_id
    OR NEW.contract_id IS DISTINCT FROM OLD.contract_id
    OR NEW.admin_hidden IS DISTINCT FROM OLD.admin_hidden
  THEN
    RAISE EXCEPTION 'Only admins can change who a review is for or its moderation state'
      USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS reviews_protect_columns ON reviews;
CREATE TRIGGER reviews_protect_columns
  BEFORE UPDATE ON reviews
  FOR EACH ROW EXECUTE FUNCTION protect_review_columns();

-- ============================================================
-- CONTRACTS: platform fee and parties are not user-editable
-- ============================================================
CREATE OR REPLACE FUNCTION protect_contract_columns()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  _default_fee NUMERIC;
BEGIN
  IF is_privileged_writer() THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'INSERT' THEN
    SELECT (value #>> '{}')::NUMERIC INTO _default_fee
      FROM platform_config WHERE key = 'platform_fee_pct';
    NEW.platform_fee_pct := COALESCE(_default_fee, 10);
    RETURN NEW;
  END IF;

  IF NEW.platform_fee_pct IS DISTINCT FROM OLD.platform_fee_pct
    OR NEW.contractor_id IS DISTINCT FROM OLD.contractor_id
    OR NEW.facility_id IS DISTINCT FROM OLD.facility_id
  THEN
    RAISE EXCEPTION 'Only admins can change the platform fee or the parties to a contract'
      USING ERRCODE = '42501';
  END IF;

  -- The contractor can't rewrite the pay they're owed; only the
  -- organization (or an admin) changes a contract's money terms.
  IF (SELECT auth.uid()) = OLD.contractor_id AND (
    NEW.agreed_rate IS DISTINCT FROM OLD.agreed_rate OR
    NEW.rate_type IS DISTINCT FROM OLD.rate_type OR
    NEW.overtime_rate IS DISTINCT FROM OLD.overtime_rate OR
    NEW.total_value IS DISTINCT FROM OLD.total_value
  ) THEN
    RAISE EXCEPTION 'Only the organization can change a contract''s pay terms'
      USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS contracts_protect_columns ON contracts;
CREATE TRIGGER contracts_protect_columns
  BEFORE INSERT OR UPDATE ON contracts
  FOR EACH ROW EXECUTE FUNCTION protect_contract_columns();

-- ============================================================
-- DISPUTES: only against the other party of your own contract, opened as
-- 'open' with no resolution
-- ============================================================
DROP POLICY IF EXISTS "disputes_insert_party" ON disputes;
CREATE POLICY "disputes_insert_party"
  ON disputes FOR INSERT
  TO authenticated
  WITH CHECK (
    opened_by = (SELECT auth.uid())
    AND status = 'open'
    AND resolution IS NULL
    AND resolved_at IS NULL
    AND resolved_by IS NULL
    AND EXISTS (
      SELECT 1 FROM contracts c
      WHERE c.id = contract_id
        AND (
          (c.contractor_id = (SELECT auth.uid()) AND against = c.facility_id)
          OR (c.facility_id = (SELECT auth.uid()) AND against = c.contractor_id)
        )
    )
  );

-- ============================================================
-- TIMESHEETS: must match the contract; the contractor can only draft or
-- submit; approval fields are the facility's / admin's
-- ============================================================
DROP POLICY IF EXISTS "timesheets_insert_contractor" ON timesheets;
CREATE POLICY "timesheets_insert_contractor"
  ON timesheets FOR INSERT
  TO authenticated
  WITH CHECK (
    contractor_id = (SELECT auth.uid())
    AND status IN ('draft', 'submitted')
    AND approved_at IS NULL
    AND approved_by IS NULL
    AND payment_id IS NULL
    AND EXISTS (
      SELECT 1 FROM contracts c
      WHERE c.id = contract_id
        AND c.contractor_id = (SELECT auth.uid())
        AND c.facility_id = timesheets.facility_id
    )
  );

DROP POLICY IF EXISTS "timesheets_update_contractor_draft" ON timesheets;
CREATE POLICY "timesheets_update_contractor_draft"
  ON timesheets FOR UPDATE
  TO authenticated
  USING (contractor_id = (SELECT auth.uid()) AND status = 'draft')
  WITH CHECK (contractor_id = (SELECT auth.uid()) AND status IN ('draft', 'submitted'));

CREATE OR REPLACE FUNCTION protect_timesheet_columns()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
BEGIN
  IF is_privileged_writer() THEN
    RETURN NEW;
  END IF;
  IF NEW.contract_id IS DISTINCT FROM OLD.contract_id
    OR NEW.contractor_id IS DISTINCT FROM OLD.contractor_id
    OR NEW.facility_id IS DISTINCT FROM OLD.facility_id
    OR NEW.payment_id IS DISTINCT FROM OLD.payment_id
    OR (NEW.status = 'paid' AND OLD.status IS DISTINCT FROM 'paid')
  THEN
    RAISE EXCEPTION 'Not allowed to change the contract, parties, payment or paid status of a timesheet'
      USING ERRCODE = '42501';
  END IF;
  -- Approval fields are only set by the facility moving submitted -> approved.
  IF (NEW.approved_at IS DISTINCT FROM OLD.approved_at OR NEW.approved_by IS DISTINCT FROM OLD.approved_by)
    AND OLD.facility_id IS DISTINCT FROM auth.uid()
  THEN
    RAISE EXCEPTION 'Only the facility can approve a timesheet'
      USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS timesheets_protect_columns ON timesheets;
CREATE TRIGGER timesheets_protect_columns
  BEFORE UPDATE ON timesheets
  FOR EACH ROW EXECUTE FUNCTION protect_timesheet_columns();
