-- 20261211100100_protect_contract_fee_columns.sql
-- contracts_update_contractor / contracts_update_facility let either party
-- update ANY column of their own contract. /api/stripe/create-payment-intent
-- takes the Ocora fee from contracts.platform_fee_pct, so a facility could set
-- it to 0 right before paying (or a contractor could), and a contractor could
-- rewrite the agreed pay they're owed.
--
-- RLS can't restrict UPDATE by column, so (as in
-- 20260930000008_protect_privileged_columns.sql) a BEFORE trigger enforces it:
--   * platform_fee_pct: admins / service role only.
--   * money terms (agreed_rate, rate_type, overtime_rate, total_value) and the
--     parties: the contractor may not change them.
-- is_privileged_writer() (service_role, postgres, admins) is exempt.

CREATE OR REPLACE FUNCTION protect_contracts_money_columns()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
BEGIN
  IF is_privileged_writer() THEN
    RETURN NEW;
  END IF;

  IF NEW.platform_fee_pct IS DISTINCT FROM OLD.platform_fee_pct THEN
    RAISE EXCEPTION 'Only admins can change the platform fee on a contract'
      USING ERRCODE = '42501';
  END IF;

  IF NEW.contractor_id IS DISTINCT FROM OLD.contractor_id
     OR NEW.facility_id IS DISTINCT FROM OLD.facility_id THEN
    RAISE EXCEPTION 'The parties to a contract can''t be changed'
      USING ERRCODE = '42501';
  END IF;

  IF auth.uid() = OLD.contractor_id AND (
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

DROP TRIGGER IF EXISTS contracts_protect_money ON contracts;
CREATE TRIGGER contracts_protect_money
  BEFORE UPDATE ON contracts
  FOR EACH ROW EXECUTE FUNCTION protect_contracts_money_columns();
