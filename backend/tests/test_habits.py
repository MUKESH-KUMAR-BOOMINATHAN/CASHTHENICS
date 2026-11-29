from datetime import date, datetime, timedelta
from types import SimpleNamespace
from zoneinfo import ZoneInfo

from app.deps import habit_today
from app.services import habits as H

D = date(2026, 11, 20)


def log(value, target=1):
    return SimpleNamespace(value=value, target=target)


def test_streak_counts_consecutive_days_and_today_is_not_a_break():
    logs = {D - timedelta(days=i): log(1) for i in range(1, 4)}  # 3 days before today
    done = H.done_days(logs)
    assert H.current_streak(done, D) == 3  # today not logged yet: streak intact
    done.add(D)
    assert H.current_streak(done, D) == 4


def test_logged_zero_and_missing_day_break_streak():
    logs = {D - timedelta(days=1): log(1), D - timedelta(days=2): log(0), D - timedelta(days=3): log(1)}
    assert H.current_streak(H.done_days(logs), D) == 1
    logs = {D - timedelta(days=1): log(1), D - timedelta(days=3): log(1)}
    assert H.current_streak(H.done_days(logs), D) == 1


def test_numeric_targets_use_the_target_in_force_that_day():
    logs = {D - timedelta(days=2): log(6, target=6), D - timedelta(days=1): log(6, target=8)}
    done = H.done_days(logs)
    assert D - timedelta(days=2) in done
    assert D - timedelta(days=1) not in done


def test_longest_streak():
    days = [D - timedelta(days=i) for i in (0, 1, 2, 5, 6, 7, 8, 9)]
    assert H.longest_streak(set(days)) == 5


def test_weekly_score_matches_manual_count():
    h1 = SimpleNamespace(id=1, started_on=D - timedelta(days=30), archived_on=None)
    h2 = SimpleNamespace(id=2, started_on=D - timedelta(days=2), archived_on=None)  # 3 eligible days
    logs = {
        1: {D - timedelta(days=i): log(1) for i in range(4)},  # 4 of 7
        2: {D: log(1)},  # 1 of 3
    }
    # (4 + 1) / (7 + 3) = 50%
    assert H.score([h1, h2], logs, D - timedelta(days=6), D) == 50


def test_day_end_hour_moves_late_night_to_previous_day():
    p = SimpleNamespace(day_end_hour=4, timezone="Asia/Kolkata")
    late = datetime(2026, 11, 21, 1, 30, tzinfo=ZoneInfo("Asia/Kolkata"))
    assert habit_today(p, late) == date(2026, 11, 20)
    morning = datetime(2026, 11, 21, 7, 0, tzinfo=ZoneInfo("Asia/Kolkata"))
    assert habit_today(p, morning) == date(2026, 11, 21)


def test_checkin_flow_via_api(client, auth):
    h = client.post("/api/habits", json={"name": "Workout", "kind": "bool", "icon": "💪"}, headers=auth).json()
    summary = client.get("/api/habits", headers=auth).json()
    today = summary["today"]
    r = client.put(f"/api/habits/{h['id']}/logs/{today}", json={"value": 1}, headers=auth).json()
    assert r["done"] and r["current_streak"] == 1

    future = (date.fromisoformat(today) + timedelta(days=1)).isoformat()
    assert client.put(f"/api/habits/{h['id']}/logs/{future}", json={"value": 1}, headers=auth).status_code == 422
    too_old = (date.fromisoformat(today) - timedelta(days=7)).isoformat()
    assert client.put(f"/api/habits/{h['id']}/logs/{too_old}", json={"value": 1}, headers=auth).status_code == 422

    assert client.post(f"/api/habits/{h['id']}/archive", headers=auth).status_code == 200
    assert client.get("/api/habits", headers=auth).json()["habits"] == []


def test_soft_cap_signal(client, auth):
    for i in range(6):
        r = client.post("/api/habits", json={"name": f"H{i}", "kind": "bool"}, headers=auth).json()
    assert r["over_soft_cap"] is True
