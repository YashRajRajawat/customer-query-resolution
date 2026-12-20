-- Existing Hibernate schema only. Review SHOW CREATE TABLE and back up first.
-- Stop writers, check ticket_id for nulls and duplicates, and verify query lengths.
ALTER TABLE tickets
    MODIFY COLUMN `query` VARCHAR(4000) NOT NULL,
    MODIFY COLUMN ticket_id VARCHAR(255) NOT NULL,
    ADD UNIQUE KEY uq_tickets_public_id (ticket_id),
    ADD COLUMN version BIGINT NOT NULL DEFAULT 0,
    ADD COLUMN assigned_admin_id BIGINT,
    ADD COLUMN resolution VARCHAR(4000),
    ADD CONSTRAINT fk_ticket_admin FOREIGN KEY (assigned_admin_id) REFERENCES admins(id);
