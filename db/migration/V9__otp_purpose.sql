-- Password reset by emailed code. A code now only works for what it was sent for:
-- 'verify' confirms an email address at sign-up, 'reset' sets a new password.
-- Existing codes are sign-up verification codes.
ALTER TABLE email_otps ADD COLUMN purpose VARCHAR(16) NOT NULL DEFAULT 'verify';
