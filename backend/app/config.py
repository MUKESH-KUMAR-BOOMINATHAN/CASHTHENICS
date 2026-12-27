"""App settings, read from environment variables (prefix CT_) or backend/.env."""

from functools import lru_cache
from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict

BACKEND_DIR = Path(__file__).resolve().parent.parent
DEV_SECRET = "dev-only-insecure-secret-change-me-in-production-0123456789"


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=BACKEND_DIR / ".env", env_prefix="CT_", extra="ignore")

    env: str = "dev"  # dev | test | prod
    database_url: str = f"sqlite:///{(BACKEND_DIR / 'cashthenics.db').as_posix()}"
    jwt_secret: str = DEV_SECRET
    access_token_minutes: int = 15
    refresh_token_days: int = 30
    # Cookies must be Secure behind HTTPS in production.
    cookie_secure: bool = False
    # Built frontend served from the same origin (single deploy).
    frontend_dist: Path = BACKEND_DIR.parent / "frontend" / "dist"
    policy_version: str = "2026-12-v2"
    login_failures_per_minute: int = 5
    # Email one-time-code verification for new accounts (HTTPS mail API; Render free blocks SMTP).
    email_verification: bool = False
    brevo_api_key: str = ""
    brevo_folder_id: int = 0
    brevo_setup: bool = False
    brevo_webhook_secret: str = ""
    mail_from: str = ""  # a sender address verified in the mail provider
    mail_from_name: str = "Cashthenics"
    otp_minutes: int = 10
    otp_max_attempts: int = 5
    otp_resend_seconds: int = 60

    def validate_for_prod(self) -> None:
        if self.env == "prod":
            # Production never creates tables (Flyway owns the schema), so a local SQLite file would stay
            # empty and every sign-up would fail with "no such table". Say so at startup instead.
            if self.database_url.startswith("sqlite"):
                raise RuntimeError(
                    "CT_ENV=prod needs CT_DATABASE_URL pointing at PostgreSQL migrated by Flyway. "
                    "For a local run, set CT_ENV=dev and CT_COOKIE_SECURE=false in backend/.env"
                )
            if self.jwt_secret == DEV_SECRET or len(self.jwt_secret) < 32:
                raise RuntimeError("CT_JWT_SECRET must be a random value of at least 32 characters in production")
            if not self.cookie_secure:
                raise RuntimeError("CT_COOKIE_SECURE must be true in production")
            if self.email_verification and not (self.brevo_api_key and self.mail_from):
                raise RuntimeError("CT_BREVO_API_KEY and CT_MAIL_FROM are required when CT_EMAIL_VERIFICATION is on")


@lru_cache
def get_settings() -> Settings:
    s = Settings()
    s.validate_for_prod()
    return s
