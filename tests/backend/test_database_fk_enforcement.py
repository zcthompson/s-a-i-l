"""V40 regression: SQLite FK enforcement is unconditional (PostgreSQL parity).

The local default engine used to leave FKs off (network-fs-only pragma), so
delete paths silently depended on manual cleanup. CI's PostgreSQL job runs
the full suite with FKs enforced — this pins the local parity.
"""
import pytest
from backend.database import _engine, create_engine
from backend.models.use_case import Base, CustomerUser
from sqlalchemy import create_engine as sa_create_engine
from sqlalchemy import text
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import sessionmaker


def test_default_local_engine_enforces_foreign_keys(tmp_path):
    engine = create_engine(f"sqlite:///{tmp_path / 'fk-default.db'}")
    with engine.connect() as conn:
        assert conn.execute(text("PRAGMA foreign_keys")).scalar() == 1


def test_network_fs_engine_keeps_performance_pragmas(tmp_path):
    engine = _engine(f"sqlite:///{tmp_path / 'fk-nf.db'}", True, 5, 10, sa_create_engine)
    with engine.connect() as conn:
        assert conn.execute(text("PRAGMA foreign_keys")).scalar() == 1
        # FULL synchronous + DELETE journaling stay network-fs-only.
        assert conn.execute(text("PRAGMA synchronous")).scalar() == 2
        assert conn.execute(text("PRAGMA journal_mode")).scalar() == "delete"


def test_orphan_child_row_is_rejected(tmp_path):
    engine = create_engine(f"sqlite:///{tmp_path / 'fk-orphan.db'}")
    Base.metadata.create_all(engine)
    session = sessionmaker(bind=engine)()
    session.add(CustomerUser(customer_id=999999, user_id=999999, role="owner"))
    with pytest.raises(IntegrityError):
        session.commit()
    session.rollback()
    session.close()
