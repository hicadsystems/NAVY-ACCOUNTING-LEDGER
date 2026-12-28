-- UP
-- Two-step sign-in, the lockout and re-authentication. The TOTP secret is kept encrypted (AES-256-GCM,
-- src/shared/crypto); totp_last_step is the last 30-second step a code was accepted for, so a code works once.
-- failed_attempts counts wrong passwords and codes in a row; locked_until is set when they reach the limit.
ALTER TABLE users
  ADD COLUMN totp_key_version SMALLINT UNSIGNED NULL,
  ADD COLUMN totp_iv          VARBINARY(12)     NULL,
  ADD COLUMN totp_tag         VARBINARY(16)     NULL,
  ADD COLUMN totp_ciphertext  VARBINARY(255)    NULL,
  ADD COLUMN totp_enabled_at  DATETIME          NULL,
  ADD COLUMN totp_last_step   BIGINT UNSIGNED   NULL,
  ADD COLUMN failed_attempts  SMALLINT UNSIGNED NOT NULL DEFAULT 0,
  ADD COLUMN locked_until     DATETIME          NULL;

-- when the person last confirmed who they are (password or code) in this session
ALTER TABLE user_sessions
  ADD COLUMN confirmed_at DATETIME NULL AFTER lock_reason;

-- the one-use recovery codes, as bcrypt hashes
CREATE TABLE user_recovery_codes (
  id         INT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id    INT UNSIGNED NOT NULL,
  code_hash  VARCHAR(255) NOT NULL,
  used_at    DATETIME     NULL,
  created_at DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_user_recovery_codes_user (user_id),
  CONSTRAINT fk_user_recovery_codes_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='One-use recovery codes for two-step sign-in (hashed).';

-- DOWN
DROP TABLE user_recovery_codes;
ALTER TABLE user_sessions DROP COLUMN confirmed_at;
ALTER TABLE users
  DROP COLUMN totp_key_version,
  DROP COLUMN totp_iv,
  DROP COLUMN totp_tag,
  DROP COLUMN totp_ciphertext,
  DROP COLUMN totp_enabled_at,
  DROP COLUMN totp_last_step,
  DROP COLUMN failed_attempts,
  DROP COLUMN locked_until;
