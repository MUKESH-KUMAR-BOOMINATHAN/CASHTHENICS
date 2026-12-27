"""Expenses (spec 02): add, edit, soft delete with undo, list with filters."""

from datetime import date, datetime, timedelta, timezone

from fastapi import APIRouter, HTTPException, Query, Response
from sqlalchemy import delete, select
from sqlalchemy.exc import IntegrityError

from ..deps import DB, CurrentUser, get_profile, local_today
from ..models import Expense
from ..schemas import ExpenseIn, ExpenseList, ExpenseOut, ExpensePatch
from ..services import budget as B

router = APIRouter(prefix="/api/expenses", tags=["expenses"])
UNDO_WINDOW = timedelta(minutes=5)  # the app offers undo for 5 seconds; the server allows a little slack
EARLIEST = date(2000, 1, 1)


def _own(db, user_id: int, expense_id: int, include_deleted: bool = False) -> Expense:
    e = db.get(Expense, expense_id)
    if e is None or e.user_id != user_id or (e.deleted_at is not None and not include_deleted):
        raise HTTPException(404, "That expense was not found.")
    return e


def _check_date(d: date, today: date) -> None:
    if d > today:
        raise HTTPException(422, "Expenses can't be dated in the future.")
    if d < EARLIEST:
        raise HTTPException(422, "That date looks too far back.")


def _after_change(db, user, profile, *days: date, expense: Expense | None = None) -> None:
    for d in set(days):
        B.refresh_snapshot_spent(db, user.id, d)
    B.check_alerts(db, user, profile)
    if expense is not None:
        db.refresh(expense)  # return stored values (e.g. 40 -> 40.00)


@router.post("", response_model=ExpenseOut, status_code=201)
def add_expense(body: ExpenseIn, user: CurrentUser, db: DB, response: Response) -> Expense:
    profile = get_profile(db, user)
    today = local_today(profile)
    spent_on = body.spent_on or today
    _check_date(spent_on, today)

    if body.client_id:
        existing = db.execute(
            select(Expense).where(Expense.user_id == user.id, Expense.client_id == body.client_id)
        ).scalar_one_or_none()
        if existing:  # a retry or double tap: return the first one, never a duplicate
            response.status_code = 200
            return existing

    e = Expense(
        user_id=user.id,
        client_id=body.client_id,
        amount=body.amount,
        category=body.category,
        note=body.note,
        spent_on=spent_on,
        source="manual",
    )
    db.add(e)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        existing = db.execute(
            select(Expense).where(Expense.user_id == user.id, Expense.client_id == body.client_id)
        ).scalar_one()
        response.status_code = 200
        return existing
    _after_change(db, user, profile, spent_on, expense=e)
    return e


@router.get("", response_model=ExpenseList)
def list_expenses(
    user: CurrentUser,
    db: DB,
    date_from: date | None = Query(default=None, alias="from"),
    date_to: date | None = Query(default=None, alias="to"),
    category: str | None = None,
    limit: int = Query(default=500, ge=1, le=2000),
) -> ExpenseList:
    stmt = select(Expense).where(Expense.user_id == user.id, Expense.deleted_at.is_(None))
    if date_from:
        stmt = stmt.where(Expense.spent_on >= date_from)
    if date_to:
        stmt = stmt.where(Expense.spent_on <= date_to)
    if category:
        stmt = stmt.where(Expense.category == category)
    rows = db.execute(stmt.order_by(Expense.spent_on.desc(), Expense.id.desc()).limit(limit)).scalars().all()
    by_cat: dict = {}
    for r in rows:
        by_cat[r.category] = by_cat.get(r.category, 0) + r.amount
    total = B.q(sum((r.amount for r in rows), B.ZERO))
    offset = B.ZERO
    if not category:
        profile = get_profile(db, user)
        start, end = date_from or EARLIEST, date_to or local_today(profile)
        if len(rows) == limit:
            total = B.spent_between(db, user.id, start, end)
        offset = B.refund_offset(db, profile, start, end, total)
    return ExpenseList(
        items=[ExpenseOut.model_validate(r) for r in rows],
        total=total - offset,
        refunds_applied=B.q(offset),
        by_category={k: B.q(v) for k, v in sorted(by_cat.items(), key=lambda kv: kv[1], reverse=True)},
    )


@router.patch("/{expense_id}", response_model=ExpenseOut)
def edit_expense(expense_id: int, body: ExpensePatch, user: CurrentUser, db: DB) -> Expense:
    profile = get_profile(db, user)
    e = _own(db, user.id, expense_id)
    old_day = e.spent_on
    changes = body.model_dump(exclude_unset=True)
    if "spent_on" in changes and changes["spent_on"] is not None:
        _check_date(changes["spent_on"], local_today(profile))
    for field, value in changes.items():
        if value is None and field != "note":
            continue
        setattr(e, field, (value or "").strip() if field == "note" else value)
    db.commit()
    _after_change(db, user, profile, old_day, e.spent_on, expense=e)
    return e


@router.delete("/{expense_id}", status_code=204)
def delete_expense(expense_id: int, user: CurrentUser, db: DB) -> Response:
    profile = get_profile(db, user)
    e = _own(db, user.id, expense_id)
    now = datetime.now(timezone.utc)
    e.deleted_at = now
    # Undo window over: remove older soft-deleted rows for good.
    db.execute(delete(Expense).where(Expense.user_id == user.id, Expense.deleted_at < now - UNDO_WINDOW))
    db.commit()
    _after_change(db, user, profile, e.spent_on)
    return Response(status_code=204)


@router.post("/{expense_id}/restore", response_model=ExpenseOut)
def restore_expense(expense_id: int, user: CurrentUser, db: DB) -> Expense:
    profile = get_profile(db, user)
    e = _own(db, user.id, expense_id, include_deleted=True)
    if e.deleted_at is None:
        return e
    deleted = e.deleted_at if e.deleted_at.tzinfo else e.deleted_at.replace(tzinfo=timezone.utc)
    if datetime.now(timezone.utc) - deleted > UNDO_WINDOW:
        raise HTTPException(410, "It's too late to undo that delete.")
    e.deleted_at = None
    db.commit()
    _after_change(db, user, profile, e.spent_on, expense=e)
    return e
