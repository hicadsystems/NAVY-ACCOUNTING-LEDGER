-- UP
-- The audit trail records refused sign-ins and lockouts. The address throttle counts the refused sign-ins of
-- an address, so it holds across a restart of the app.
ALTER TABLE audit_trail
  MODIFY action ENUM('INSERT','UPDATE','DELETE','SIGN IN','SIGN OUT','LOCK','UNLOCK','SIGN IN FAILED','LOCKOUT') NOT NULL;

ALTER TABLE audit_trail ADD KEY idx_audit_ip (ip_address, action, created_at);

-- DOWN
-- The two actions stay in the column's list: taking them out would mean rewriting audit history.
ALTER TABLE audit_trail DROP KEY idx_audit_ip;
