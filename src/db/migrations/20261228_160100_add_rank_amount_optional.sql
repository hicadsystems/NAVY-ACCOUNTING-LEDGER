-- UP
-- Contract and Retired stand in the Rank table beside the Navy's ranks, and may have no amount on Pay Per-Rank.
ALTER TABLE ref_rank
  ADD COLUMN amount_optional TINYINT(1) NOT NULL DEFAULT 0 COMMENT 'its amount on Pay Per-Rank may be blank: none is due' AFTER code;

-- DOWN
ALTER TABLE ref_rank DROP COLUMN amount_optional;
