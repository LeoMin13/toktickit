-- Rollback for 20261210041639_add_actions_taken_and_ticket_version
-- Restores the Lab 3 database schema while preserving all Lab 1-3 tables and rows.

DROP TABLE IF EXISTS "ActionTaken";

DROP INDEX IF EXISTS "Ticket_currentStatus_idx";
DROP INDEX IF EXISTS "Ticket_ticketOwnerId_currentStatus_idx";
DROP INDEX IF EXISTS "Ticket_requesterId_currentStatus_idx";

ALTER TABLE "Ticket" DROP COLUMN IF EXISTS "version";
