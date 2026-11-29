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
    policy_version: str = "2026-11-v1"
    login_failures_per_minute: int = 5

    def validate_for_prod(self) -> None:
        if self.env == "prod":
            if self.jwt_secret == DEV_SECRET or len(self.jwt_secret) < 32:
                raise RuntimeError("CT_JWT_SECRET must be a random value of at least 32 characters in production")
            if not self.cookie_secure:
                raise RuntimeError("CT_COOKIE_SECURE must be true in production")


@lru_cache
def get_settings() -> Settings:
    s = Settings()
    s.validate_for_prod()
    return s
