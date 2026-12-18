"""Environment configuration shared by the API, tests and local tools."""

import re
from pathlib import Path
from secrets import token_urlsafe
from typing import Literal
from urllib.parse import urlsplit

from pydantic import Field, SecretStr, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

ROOT = Path(__file__).resolve().parents[3]


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=ROOT / ".env", extra="ignore")
    environment: Literal["development", "test", "production"] = "development"
    database_url: str = f"sqlite:///{(ROOT / '.local' / 'skillmatch.db').as_posix()}"
    secret_key: SecretStr = SecretStr("")
    app_origins: str = "http://localhost:5173,http://127.0.0.1:5173,http://localhost:8000,http://127.0.0.1:8000,http://localhost:8080,http://127.0.0.1:8080"
    session_hours: int = Field(default=24, ge=1, le=720)
    cpu_threads: int = Field(default=2, ge=1, le=16)
    model_dir: Path = ROOT / "models-cache"
    semantic_enabled: bool = True
    google_auth_enabled: bool = False
    google_client_id: str = ""

    @property
    def google_client(self) -> str | None:
        """Keep password and guest access available even when GIS is misconfigured."""
        client = self.google_client_id.strip()
        if self.google_auth_enabled and re.fullmatch(
            r"[0-9]+-[a-zA-Z0-9_-]{5,150}\.apps\.googleusercontent\.com", client
        ):
            return client
        return None

    @property
    def origins(self) -> list[str]:
        return [o.strip().rstrip("/") for o in self.app_origins.split(",") if o.strip()]

    @property
    def production(self) -> bool:
        return self.environment == "production"

    @model_validator(mode="after")
    def validate_config(self):
        secret = self.secret_key.get_secret_value()
        if self.production and (len(secret) < 32 or len(set(secret)) < 10):
            raise ValueError("Set SECRET_KEY to a long random value in production.")
        if not secret:
            self.secret_key = SecretStr(token_urlsafe(48))
        if not self.origins:
            raise ValueError("Configure APP_ORIGINS.")
        for origin in self.origins:
            parts = urlsplit(origin)
            if (
                not parts.hostname
                or parts.scheme not in ("http", "https")
                or "*" in origin
                or parts.username
                or parts.path
                or parts.query
                or parts.fragment
                or (self.production and parts.scheme != "https")
            ):
                raise ValueError("Use exact HTTP(S) origins. Production requires HTTPS.")
        return self
