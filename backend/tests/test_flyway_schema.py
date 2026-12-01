"""The Flyway baseline must describe every table and column the models define."""
import re
from pathlib import Path

from app.db import Base
import app.models  # noqa: F401

MIGRATIONS = Path(__file__).resolve().parents[2] / "db" / "migration"


def _sql() -> str:
    return "\n".join(p.read_text(encoding="utf-8") for p in sorted(MIGRATIONS.glob("V*.sql")))


def test_migrations_cover_models():
    sql = _sql()
    for table in Base.metadata.sorted_tables:
        m = re.search(rf"CREATE TABLE {table.name} \((.*?)\n\);", sql, re.S)
        assert m, f"missing table {table.name}"
        for col in table.columns:
            assert re.search(rf"^\s*{col.name} ", m.group(1), re.M), f"{table.name}.{col.name} missing"
