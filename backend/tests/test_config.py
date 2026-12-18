import pytest
from app.core.config import Settings
from pydantic import ValidationError


def test_ephemeral_dev_secret():
    assert (
        Settings(_env_file=None, secret_key="").secret_key
        != Settings(_env_file=None, secret_key="").secret_key
    )


@pytest.mark.parametrize(
    "key,origin",
    [
        ("", "https://example.org"),
        ("0123456789abcde" * 4, "http://example.org"),
        ("0123456789abcde" * 4, "https://*.example.org"),
    ],
)
def test_production_configuration(key, origin):
    with pytest.raises(ValidationError):
        Settings(environment="production", secret_key=key, app_origins=origin)
