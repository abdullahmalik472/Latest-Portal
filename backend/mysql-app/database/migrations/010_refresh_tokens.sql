-- Short-lived access tokens + rotating refresh tokens.
--
-- sessions becomes the token FAMILY: one row per sign-in on one device. It no longer holds a token itself.
--   expires_at  absolute end of the sign-in (SESSION_TTL_HOURS); no refresh can extend it.
--   revoked_at  set on logout, or when a refresh token is reused (theft signal): every token of the
--               family stops working at its next refresh.
-- refresh_tokens holds every refresh token the family was ever given (SHA-256 only, never the token):
--   used_at IS NULL      the one current token
--   used_at IS NOT NULL  already exchanged; presenting it again after the grace period means someone
--                        kept a copy, so the family is revoked.
-- Old opaque session tokens cannot be converted, so existing sessions are removed: everyone signs in once more.
DELETE FROM sessions;

ALTER TABLE sessions
  DROP INDEX uq_sessions_token,
  DROP COLUMN token_hash,
  ADD COLUMN revoked_at     DATETIME(3) NULL AFTER last_seen_at,
  ADD COLUMN revoked_reason VARCHAR(32) NULL AFTER revoked_at;

CREATE TABLE IF NOT EXISTS refresh_tokens (
  token_hash  CHAR(64)    NOT NULL,
  session_id  CHAR(36)    NOT NULL,
  created_at  DATETIME(3) NOT NULL,
  used_at     DATETIME(3) NULL,
  PRIMARY KEY (token_hash),
  KEY ix_refresh_tokens_session (session_id),
  CONSTRAINT fk_refresh_tokens_session FOREIGN KEY (session_id) REFERENCES sessions (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
