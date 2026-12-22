"""Expense categories built for PG life (spec 02).

Rent, regular mess fees, and other fixed costs live in the profile and are never
logged as expenses, so they are never counted twice.
"""

CATEGORIES: list[dict] = [
    {"key": "food_delivery", "label": "Food delivery", "emoji": "🛵"},
    {"key": "mess_extras", "label": "Mess extras", "emoji": "🍛"},
    {"key": "snacks", "label": "Snacks & chai", "emoji": "☕"},
    {"key": "groceries", "label": "Groceries", "emoji": "🛒"},
    {"key": "travel", "label": "Travel", "emoji": "🛺"},
    {"key": "recharge_bills", "label": "Recharge & bills", "emoji": "📱"},
    {"key": "laundry", "label": "Laundry", "emoji": "🧺"},
    {"key": "money_home", "label": "Sent home", "emoji": "🏠"},
    {"key": "shopping", "label": "Shopping", "emoji": "🛍️"},
    {"key": "health", "label": "Health", "emoji": "💊"},
    {"key": "entertainment", "label": "Fun & outings", "emoji": "🎬"},
    {"key": "other", "label": "Other", "emoji": "✨"},
]

CATEGORY_KEYS = {c["key"] for c in CATEGORIES}
LABELS = {c["key"]: c["label"] for c in CATEGORIES}

HABIT_PRESETS: list[dict] = [
    {"name": "Water", "kind": "number", "target": 8, "unit": "glasses", "icon": "💧"},
    {"name": "Sleep", "kind": "number", "target": 7, "unit": "hours", "icon": "😴"},
    {"name": "Workout", "kind": "bool", "target": 1, "unit": "", "icon": "💪"},
    {"name": "Home-cooked meal", "kind": "bool", "target": 1, "unit": "", "icon": "🥗"},
    {"name": "Steps", "kind": "number", "target": 6000, "unit": "steps", "icon": "👟"},
]
