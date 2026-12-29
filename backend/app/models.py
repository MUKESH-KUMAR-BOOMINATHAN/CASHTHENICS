"""Database tables. Every user-owned row carries user_id; all queries filter by it."""

from datetime import date, datetime, timezone
from decimal import Decimal

from sqlalchemy import (
    Boolean,
    Date,
    DateTime,
    Float,
    ForeignKey,
    Index,
    Integer,
    Numeric,
    String,
    UniqueConstraint,
)
from sqlalchemy.orm import Mapped, mapped_column

from .db import Base

Money = Numeric(12, 2)
LocalDate = date  # alias: a column named `date` would shadow the type under deferred annotations


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


class EmailCampaign(Base):
    """Operator-level dispatch guard. Contains no recipient data."""
    __tablename__ = "email_campaigns"
    slug: Mapped[str] = mapped_column(String(60), primary_key=True)
    list_id: Mapped[int | None]
    campaign_id: Mapped[int | None]
    attempted_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    accepted_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))


class User(Base):
    __tablename__ = "users"
    id: Mapped[int] = mapped_column(primary_key=True)
    email: Mapped[str] = mapped_column(String(254), unique=True, index=True)
    password_hash: Mapped[str] = mapped_column(String(255))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    email_verified_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), default=None)


class EmailOtp(Base):
    """One-time emailed code. Only an HMAC of the code is stored.

    purpose: "verify" (confirm the email at sign-up) or "reset" (set a new password).
    A code is only accepted for its own purpose.
    """

    __tablename__ = "email_otps"
    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    purpose: Mapped[str] = mapped_column(String(16), default="verify", server_default="verify")
    code_hash: Mapped[str] = mapped_column(String(64))
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    attempts: Mapped[int] = mapped_column(Integer, default=0)
    consumed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), default=None)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class Profile(Base):
    __tablename__ = "profiles"
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), primary_key=True)
    display_name: Mapped[str] = mapped_column(String(40), default="")
    monthly_salary: Mapped[Decimal] = mapped_column(Money, default=Decimal("0"))
    salary_day: Mapped[int] = mapped_column(Integer, default=1)
    rent: Mapped[Decimal] = mapped_column(Money, default=Decimal("0"))
    mess_cost: Mapped[Decimal] = mapped_column(Money, default=Decimal("0"))
    other_fixed: Mapped[Decimal] = mapped_column(Money, default=Decimal("0"))
    savings_target: Mapped[Decimal] = mapped_column(Money, default=Decimal("0"))
    # Optional cap on the daily amount (0 = off). Edited only via the daily-plan endpoint.
    daily_limit: Mapped[Decimal] = mapped_column(Money, default=Decimal("0"))
    refunds_reduce_spending: Mapped[bool] = mapped_column(Boolean, default=True)
    timezone: Mapped[str] = mapped_column(String(64), default="Asia/Kolkata")
    # Habit day ends at this local hour, so a 1 AM check-in counts for "yesterday".
    day_end_hour: Mapped[int] = mapped_column(Integer, default=4)
    onboarded: Mapped[bool] = mapped_column(Boolean, default=False)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow)


class RefreshToken(Base):
    __tablename__ = "refresh_tokens"
    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    token_hash: Mapped[str] = mapped_column(String(64), unique=True)
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    revoked_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class Consent(Base):
    __tablename__ = "consents"
    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    type: Mapped[str] = mapped_column(String(40))
    version: Mapped[str] = mapped_column(String(40))
    granted_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    revoked_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)


class BudgetOpening(Base):
    """One initial reconciliation per account, separate from itemized transactions."""
    __tablename__ = "budget_openings"
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), primary_key=True)
    started_on: Mapped[date] = mapped_column(Date)
    mode: Mapped[str] = mapped_column(String(12))
    amount: Mapped[Decimal] = mapped_column(Money)
    adjustment: Mapped[Decimal] = mapped_column(Numeric(14, 2))


class Credit(Base):
    __tablename__ = "credits"
    __table_args__ = (
        UniqueConstraint("user_id", "client_id", name="uq_credit_client"),
        Index("ix_credits_user_date", "user_id", "received_on"),
    )
    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    client_id: Mapped[str] = mapped_column(String(80))
    amount: Mapped[Decimal] = mapped_column(Money)
    kind: Mapped[str] = mapped_column(String(24))
    received_on: Mapped[date] = mapped_column(Date)
    note: Mapped[str] = mapped_column(String(200), default="")
    deleted_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))


class Expense(Base):
    __tablename__ = "expenses"
    __table_args__ = (
        UniqueConstraint("user_id", "client_id", name="uq_expense_client_id"),
        Index("ix_expenses_user_date", "user_id", "spent_on"),
    )
    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    # Generated on the phone; makes retries and offline sync idempotent.
    client_id: Mapped[str | None] = mapped_column(String(64), nullable=True)
    amount: Mapped[Decimal] = mapped_column(Money)
    category: Mapped[str] = mapped_column(String(32))
    note: Mapped[str] = mapped_column(String(200), default="")
    spent_on: Mapped[date] = mapped_column(Date)  # local calendar date, not UTC
    source: Mapped[str] = mapped_column(String(16), default="manual")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow)
    deleted_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)


class DailyPocket(Base):
    """A fixed amount for one category that resets every day and never carries over."""

    __tablename__ = "daily_pockets"
    __table_args__ = (UniqueConstraint("user_id", "category", name="uq_pocket_category"),)
    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    category: Mapped[str] = mapped_column(String(32))
    daily_amount: Mapped[Decimal] = mapped_column(Money)
    position: Mapped[int] = mapped_column(Integer, default=0)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class Habit(Base):
    __tablename__ = "habits"
    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    name: Mapped[str] = mapped_column(String(40))
    kind: Mapped[str] = mapped_column(String(8))  # "bool" | "number"
    target: Mapped[float] = mapped_column(Float, default=1)
    unit: Mapped[str] = mapped_column(String(16), default="")
    icon: Mapped[str] = mapped_column(String(8), default="✅")
    position: Mapped[int] = mapped_column(Integer, default=0)
    started_on: Mapped[date] = mapped_column(Date)  # local habit-day it was added
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    archived_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    archived_on: Mapped[date | None] = mapped_column(Date, nullable=True)  # last local day it was active


class HabitLog(Base):
    __tablename__ = "habit_logs"
    __table_args__ = (UniqueConstraint("habit_id", "date", name="uq_habit_log_day"),)
    id: Mapped[int] = mapped_column(primary_key=True)
    habit_id: Mapped[int] = mapped_column(ForeignKey("habits.id", ondelete="CASCADE"), index=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    date: Mapped[LocalDate] = mapped_column(Date)
    value: Mapped[float] = mapped_column(Float)
    # Target in force when logged, so later target changes never rewrite history.
    target: Mapped[float] = mapped_column(Float)


class Goal(Base):
    __tablename__ = "goals"
    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    name: Mapped[str] = mapped_column(String(40))
    emoji: Mapped[str] = mapped_column(String(8), default="🎯")
    target_amount: Mapped[Decimal] = mapped_column(Money)
    due_date: Mapped[date | None] = mapped_column(Date, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    completed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)


class GoalContribution(Base):
    __tablename__ = "goal_contributions"
    __table_args__ = (UniqueConstraint("user_id", "client_id", name="uq_goal_contribution_client"),)
    client_id: Mapped[str | None] = mapped_column(String(80))
    id: Mapped[int] = mapped_column(primary_key=True)
    goal_id: Mapped[int] = mapped_column(ForeignKey("goals.id", ondelete="CASCADE"), index=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    amount: Mapped[Decimal] = mapped_column(Money)  # negative = withdrawal
    contributed_on: Mapped[date] = mapped_column(Date)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class BudgetLimit(Base):
    __tablename__ = "budget_limits"
    __table_args__ = (UniqueConstraint("user_id", "category", name="uq_limit_category"),)
    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    category: Mapped[str] = mapped_column(String(32))
    monthly_limit: Mapped[Decimal] = mapped_column(Money)


class BudgetAlert(Base):
    __tablename__ = "budget_alerts"
    __table_args__ = (
        UniqueConstraint("user_id", "month_start", "category", "threshold", name="uq_alert_once"),
    )
    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    month_start: Mapped[date] = mapped_column(Date)
    category: Mapped[str] = mapped_column(String(32))
    threshold: Mapped[int] = mapped_column(Integer)  # 70 or 100
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    seen_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)


class BudgetSnapshot(Base):
    """Frozen figures of a closed budget month; later profile edits never change it."""

    __tablename__ = "budget_snapshots"
    __table_args__ = (UniqueConstraint("user_id", "month_start", name="uq_snapshot_month"),)
    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    month_start: Mapped[date] = mapped_column(Date)
    month_end: Mapped[date] = mapped_column(Date)
    salary: Mapped[Decimal] = mapped_column(Money)
    fixed: Mapped[Decimal] = mapped_column(Money)
    savings_target: Mapped[Decimal] = mapped_column(Money)
    spent: Mapped[Decimal] = mapped_column(Money)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


# Order matters for account deletion: children first.
USER_TABLES = [
    BudgetOpening,
    Credit,
    HabitLog,
    Habit,
    GoalContribution,
    Goal,
    Expense,
    BudgetAlert,
    BudgetLimit,
    BudgetSnapshot,
    DailyPocket,
    Consent,
    RefreshToken,
    Profile,
]
