-- Daily plan: an optional daily spending limit and per-category daily pockets.
-- 0 means "no daily limit", so existing users keep today's behaviour.
ALTER TABLE profiles ADD COLUMN daily_limit NUMERIC(12, 2) NOT NULL DEFAULT 0;

CREATE TABLE daily_pockets (
	id SERIAL NOT NULL,
	user_id INTEGER NOT NULL,
	category VARCHAR(32) NOT NULL,
	daily_amount NUMERIC(12, 2) NOT NULL,
	position INTEGER NOT NULL,
	created_at TIMESTAMP WITH TIME ZONE NOT NULL,
	PRIMARY KEY (id),
	CONSTRAINT uq_pocket_category UNIQUE (user_id, category),
	FOREIGN KEY(user_id) REFERENCES users (id) ON DELETE CASCADE
);

CREATE INDEX ix_daily_pockets_user_id ON daily_pockets (user_id);
