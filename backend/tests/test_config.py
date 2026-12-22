import pytest

from app.config import Settings

STRONG = "x" * 40


def prod(**overrides) -> Settings:
    values = dict(env="prod", jwt_secret=STRONG, cookie_secure=True, database_url="postgresql+psycopg://u:p@host/db")
    values.update(overrides)
    return Settings(_env_file=None, **values)


def test_prod_with_postgres_is_accepted():
    prod().validate_for_prod()


def test_prod_refuses_sqlite_with_a_clear_message():
    with pytest.raises(RuntimeError, match="CT_ENV=dev"):
        prod(database_url="sqlite:///./cashthenics.db").validate_for_prod()


def test_dev_allows_sqlite():
    Settings(_env_file=None, env="dev", database_url="sqlite:///./cashthenics.db").validate_for_prod()
