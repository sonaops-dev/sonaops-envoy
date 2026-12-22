SET LOCAL lock_timeout = '30s';

ALTER TABLE services DROP COLUMN suppression_management_allowed;
