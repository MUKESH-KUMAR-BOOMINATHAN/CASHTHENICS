CREATE TABLE budget_openings (
    user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    started_on DATE NOT NULL,
    mode VARCHAR(12) NOT NULL CHECK (mode IN ('spent', 'balance')),
    amount NUMERIC(12,2) NOT NULL CHECK (amount >= 0),
    adjustment NUMERIC(14,2) NOT NULL
);
