-- Keep 0_init immutable. Existing obsolete statuses must be reconciled explicitly.
BEGIN;
ALTER TABLE findit_upload.items DROP CONSTRAINT items_status_check;
ALTER TABLE findit_upload.items ADD CONSTRAINT items_status_check
  CHECK (status IN ('REPORTED', 'AVAILABLE', 'REJECTED', 'RETURNED', 'ARCHIVED'));
COMMIT;
