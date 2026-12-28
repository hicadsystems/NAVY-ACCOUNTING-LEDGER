-- UP
-- My Profile. photo_file is the random name of the person's own picture under UPLOAD_DIR/photos. The totp_next_*
-- columns hold a new authenticator key while two-step sign-in is being set up again: the key in totp_* keeps working
-- until the first code of the new one is entered, by the session that asked for it.
ALTER TABLE users
  ADD COLUMN photo_file            VARCHAR(40)       NULL,
  ADD COLUMN totp_next_key_version SMALLINT UNSIGNED NULL,
  ADD COLUMN totp_next_iv          VARBINARY(12)     NULL,
  ADD COLUMN totp_next_tag         VARBINARY(16)     NULL,
  ADD COLUMN totp_next_ciphertext  VARBINARY(255)    NULL,
  ADD COLUMN totp_next_session     CHAR(32)          NULL,
  ADD COLUMN totp_next_at          DATETIME          NULL,
  ADD UNIQUE KEY uq_users_photo_file (photo_file);

-- DOWN
ALTER TABLE users
  DROP KEY uq_users_photo_file,
  DROP COLUMN photo_file,
  DROP COLUMN totp_next_key_version,
  DROP COLUMN totp_next_iv,
  DROP COLUMN totp_next_tag,
  DROP COLUMN totp_next_ciphertext,
  DROP COLUMN totp_next_session,
  DROP COLUMN totp_next_at;
