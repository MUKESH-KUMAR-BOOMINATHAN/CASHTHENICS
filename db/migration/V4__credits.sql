CREATE TABLE credits (
    id SERIAL PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    client_id VARCHAR(80) NOT NULL,
    amount NUMERIC(12,2) NOT NULL CHECK (amount > 0),
    kind VARCHAR(24) NOT NULL,
    received_on DATE NOT NULL,
    deleted_at TIMESTAMPTZ,
    CONSTRAINT uq_credit_client UNIQUE (user_id, client_id)
);
CREATE INDEX ix_credits_user_date ON credits(user_id, received_on);
