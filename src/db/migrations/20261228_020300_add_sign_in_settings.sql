-- UP
-- The sign-in rules the business may change (Settings, Sign-In Security). In a migration, not a seed, because
-- every system needs them, production included. INSERT IGNORE: a value already changed is left alone.
INSERT IGNORE INTO settings (setting_key, value, description) VALUES
  ('auth.lockout_attempts', '5', 'Wrong passwords or codes in a row that lock an account'),
  ('auth.lockout_minutes', '15', 'How long a locked account stays locked'),
  ('auth.confirm_minutes', '5', 'How long Confirm It Is You lasts before it is asked again');

-- DOWN
DELETE FROM settings WHERE setting_key IN ('auth.lockout_attempts', 'auth.lockout_minutes', 'auth.confirm_minutes');
