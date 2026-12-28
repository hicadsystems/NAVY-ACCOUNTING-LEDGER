-- UP
-- The fund a person works in: kept with the session on the server, never taken from a request.
ALTER TABLE user_sessions
  ADD COLUMN fund_id INT UNSIGNED NULL AFTER user_id,
  ADD CONSTRAINT fk_user_sessions_fund FOREIGN KEY (fund_id) REFERENCES funds (id) ON DELETE SET NULL;

-- DOWN
ALTER TABLE user_sessions
  DROP FOREIGN KEY fk_user_sessions_fund;
ALTER TABLE user_sessions
  DROP KEY fk_user_sessions_fund,
  DROP COLUMN fund_id;
