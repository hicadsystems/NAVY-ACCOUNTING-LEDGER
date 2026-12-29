-- UP
-- Who is due contributions in a fund (src/modules/contributions/contributions.rules.js): every active member, or only
-- those payroll has sent a contribution for, each from the first month it sent one.
ALTER TABLE funds
  ADD COLUMN contributions_due ENUM('everyone', 'sent') NOT NULL DEFAULT 'everyone' COMMENT 'who is due contributions: every active member, or those payroll sends' AFTER contribution_main_id;

-- whether a member was ever sent is asked of every member, among all the months of a fund: answered from the key alone
ALTER TABLE contribution_receipts
  ADD KEY idx_contribution_receipts_sent (member_id, batch_id),
  DROP KEY idx_contribution_receipts_member;

-- DOWN
ALTER TABLE contribution_receipts
  ADD KEY idx_contribution_receipts_member (member_id),
  DROP KEY idx_contribution_receipts_sent;

ALTER TABLE funds
  DROP COLUMN contributions_due;
