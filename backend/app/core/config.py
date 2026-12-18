"""Environment configuration shared by the API, tests and local tools."""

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
    model_dir: Path = ROOT / "models-cache"
    semantic_enabled: bool = True
    cpu_threads: int = Field(default=2, ge=1, le=16)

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
