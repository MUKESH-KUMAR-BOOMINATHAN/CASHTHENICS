"""Request/response shapes. Money is Decimal and travels as a string in JSON."""

from datetime import date
from decimal import Decimal
from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator

from .categories import CATEGORY_KEYS

NonNegMoney = Annotated[Decimal, Field(ge=0, max_digits=12, decimal_places=2)]
PosMoney = Annotated[Decimal, Field(gt=0, max_digits=12, decimal_places=2)]
AnyMoney = Annotated[Decimal, Field(max_digits=12, decimal_places=2)]


class ORM(BaseModel):
    model_config = ConfigDict(from_attributes=True)


# ---------- auth ----------
class RegisterIn(BaseModel):
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)
    age_confirmed: bool
    accept_policy: bool
    email_updates: bool = Field(default=False, strict=True)

    @field_validator("email")
    @classmethod
    def lower(cls, v: str) -> str:
        return v.strip().lower()


class LoginIn(BaseModel):
    email: str = Field(max_length=254)
    password: str = Field(max_length=128)


class VerificationRequiredOut(BaseModel):
    verification_required: bool = True
    email: str


class VerifyEmailIn(BaseModel):
    email: str = Field(max_length=254)
    code: str = Field(pattern=r"^\d{6}$")


class ResendCodeIn(BaseModel):
    email: str = Field(max_length=254)


class ForgotPasswordIn(BaseModel):
    email: str = Field(max_length=254)


class ResetPasswordIn(BaseModel):
    email: str = Field(max_length=254)
    code: str = Field(pattern=r"^\d{6}$")
    password: str = Field(min_length=8, max_length=128)


class TokenOut(BaseModel):
    access_token: str
    token_type: str = "bearer"


# ---------- profile ----------
class OpeningIn(BaseModel):
    mode: Literal["spent", "balance"]
    amount: NonNegMoney
    cycle_start: date


class ProfileIn(BaseModel):
    refunds_reduce_spending: bool = True
    opening: OpeningIn | None = None
    display_name: str = Field(default="", max_length=40)
    monthly_salary: NonNegMoney = Decimal("0")
    salary_day: int = Field(default=1, ge=1, le=31)
    rent: NonNegMoney = Decimal("0")
    mess_cost: NonNegMoney = Decimal("0")
    other_fixed: NonNegMoney = Decimal("0")
    savings_target: NonNegMoney = Decimal("0")
    timezone: str = Field(default="Asia/Kolkata", max_length=64)
    day_end_hour: int = Field(default=4, ge=0, le=6)
    onboarded: bool = True

    @field_validator("timezone")
    @classmethod
    def valid_tz(cls, v: str) -> str:
        from zoneinfo import ZoneInfo

        try:
            ZoneInfo(v)
        except Exception as exc:
            raise ValueError("Unknown timezone") from exc
        return v


class ProfileOut(ORM):
    refunds_reduce_spending: bool
    display_name: str
    monthly_salary: Decimal
    salary_day: int
    rent: Decimal
    mess_cost: Decimal
    other_fixed: Decimal
    savings_target: Decimal
    timezone: str
    day_end_hour: int
    onboarded: bool


class EmailUpdatesIn(BaseModel):
    model_config = ConfigDict(extra="forbid")
    enabled: bool = Field(strict=True)


class MeOut(BaseModel):
    id: int
    email: str
    email_updates: bool
    show_email_invite: bool
    profile: ProfileOut


# ---------- expenses ----------
class CreditIn(BaseModel):
    note: str = Field(default="", max_length=200)
    client_id: str = Field(min_length=1, max_length=80)
    amount: PosMoney
    kind: Literal["Bonus", "Freelance", "Cashback", "Refund", "Gift", "Interest", "Other"]
    received_on: date


class CreditOut(CreditIn, ORM):
    id: int


class ExpenseIn(BaseModel):
    amount: PosMoney
    category: str
    note: str = Field(default="", max_length=200)
    spent_on: date | None = None
    client_id: str | None = Field(default=None, max_length=64)

    @field_validator("category")
    @classmethod
    def known_category(cls, v: str) -> str:
        if v not in CATEGORY_KEYS:
            raise ValueError("Pick one of the listed categories")
        return v

    @field_validator("note")
    @classmethod
    def strip_note(cls, v: str) -> str:
        return v.strip()


class ExpensePatch(BaseModel):
    amount: PosMoney | None = None
    category: str | None = None
    note: str | None = Field(default=None, max_length=200)
    spent_on: date | None = None

    @field_validator("category")
    @classmethod
    def known_category(cls, v: str | None) -> str | None:
        if v is not None and v not in CATEGORY_KEYS:
            raise ValueError("Pick one of the listed categories")
        return v


class ExpenseOut(ORM):
    id: int
    amount: Decimal
    category: str
    note: str
    spent_on: date
    source: str


class ExpenseList(BaseModel):
    refunds_applied: Decimal
    items: list[ExpenseOut]
    total: Decimal
    by_category: dict[str, Decimal]


# ---------- habits ----------
class HabitIn(BaseModel):
    name: str = Field(min_length=1, max_length=40)
    kind: Literal["bool", "number"]
    target: float = Field(default=1, gt=0, le=1_000_000)
    unit: str = Field(default="", max_length=16)
    icon: str = Field(default="✅", max_length=8)


class HabitPatch(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=40)
    target: float | None = Field(default=None, gt=0, le=1_000_000)
    unit: str | None = Field(default=None, max_length=16)
    icon: str | None = Field(default=None, max_length=8)


class HabitLogIn(BaseModel):
    value: float = Field(ge=0, le=1_000_000)


# ---------- goals & limits ----------
class GoalIn(BaseModel):
    name: str = Field(min_length=1, max_length=40)
    emoji: str = Field(default="🎯", max_length=8)
    target_amount: PosMoney
    due_date: date | None = None


class GoalPatch(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=40)
    emoji: str | None = Field(default=None, max_length=8)
    target_amount: PosMoney | None = None
    due_date: date | None = None
    completed: bool | None = None


class ContributionIn(BaseModel):
    client_id: str | None = Field(default=None, min_length=1, max_length=80)
    amount: AnyMoney

    @field_validator("amount")
    @classmethod
    def non_zero(cls, v: Decimal) -> Decimal:
        if v == 0:
            raise ValueError("Amount cannot be zero")
        return v


class LimitsIn(BaseModel):
    limits: dict[str, NonNegMoney]

    @field_validator("limits")
    @classmethod
    def known(cls, v: dict) -> dict:
        bad = set(v) - CATEGORY_KEYS
        if bad:
            raise ValueError(f"Unknown categories: {', '.join(sorted(bad))}")
        return v


class DeleteAccountIn(BaseModel):
    password: str = Field(max_length=128)


# ---------- daily plan ----------
MAX_POCKETS = 6


class PocketIn(BaseModel):
    category: str
    daily_amount: PosMoney

    @field_validator("category")
    @classmethod
    def known_category(cls, v: str) -> str:
        if v not in CATEGORY_KEYS:
            raise ValueError("Pick one of the listed categories")
        return v


class DailyPlanIn(BaseModel):
    daily_limit: NonNegMoney = Decimal("0")  # 0 = no daily limit
    pockets: list[PocketIn] = Field(default_factory=list, max_length=MAX_POCKETS)

    @field_validator("pockets")
    @classmethod
    def one_pocket_per_category(cls, v: list[PocketIn]) -> list[PocketIn]:
        cats = [p.category for p in v]
        if len(cats) != len(set(cats)):
            raise ValueError("Each category can have only one daily pocket")
        return v
