-- Baseline schema for Cashthenics (PostgreSQL). Managed by Flyway; do not edit once applied.

CREATE TABLE users (
	id SERIAL NOT NULL, 
	email VARCHAR(254) NOT NULL, 
	password_hash VARCHAR(255) NOT NULL, 
	created_at TIMESTAMP WITH TIME ZONE NOT NULL, 
	PRIMARY KEY (id)
);

CREATE UNIQUE INDEX ix_users_email ON users (email);

CREATE TABLE budget_alerts (
	id SERIAL NOT NULL, 
	user_id INTEGER NOT NULL, 
	month_start DATE NOT NULL, 
	category VARCHAR(32) NOT NULL, 
	threshold INTEGER NOT NULL, 
	created_at TIMESTAMP WITH TIME ZONE NOT NULL, 
	seen_at TIMESTAMP WITH TIME ZONE, 
	PRIMARY KEY (id), 
	CONSTRAINT uq_alert_once UNIQUE (user_id, month_start, category, threshold), 
	FOREIGN KEY(user_id) REFERENCES users (id) ON DELETE CASCADE
);

CREATE INDEX ix_budget_alerts_user_id ON budget_alerts (user_id);

CREATE TABLE budget_limits (
	id SERIAL NOT NULL, 
	user_id INTEGER NOT NULL, 
	category VARCHAR(32) NOT NULL, 
	monthly_limit NUMERIC(12, 2) NOT NULL, 
	PRIMARY KEY (id), 
	CONSTRAINT uq_limit_category UNIQUE (user_id, category), 
	FOREIGN KEY(user_id) REFERENCES users (id) ON DELETE CASCADE
);

CREATE INDEX ix_budget_limits_user_id ON budget_limits (user_id);

CREATE TABLE budget_snapshots (
	id SERIAL NOT NULL, 
	user_id INTEGER NOT NULL, 
	month_start DATE NOT NULL, 
	month_end DATE NOT NULL, 
	salary NUMERIC(12, 2) NOT NULL, 
	fixed NUMERIC(12, 2) NOT NULL, 
	savings_target NUMERIC(12, 2) NOT NULL, 
	spent NUMERIC(12, 2) NOT NULL, 
	created_at TIMESTAMP WITH TIME ZONE NOT NULL, 
	PRIMARY KEY (id), 
	CONSTRAINT uq_snapshot_month UNIQUE (user_id, month_start), 
	FOREIGN KEY(user_id) REFERENCES users (id) ON DELETE CASCADE
);

CREATE INDEX ix_budget_snapshots_user_id ON budget_snapshots (user_id);

CREATE TABLE consents (
	id SERIAL NOT NULL, 
	user_id INTEGER NOT NULL, 
	type VARCHAR(40) NOT NULL, 
	version VARCHAR(40) NOT NULL, 
	granted_at TIMESTAMP WITH TIME ZONE NOT NULL, 
	revoked_at TIMESTAMP WITH TIME ZONE, 
	PRIMARY KEY (id), 
	FOREIGN KEY(user_id) REFERENCES users (id) ON DELETE CASCADE
);

CREATE INDEX ix_consents_user_id ON consents (user_id);

CREATE TABLE expenses (
	id SERIAL NOT NULL, 
	user_id INTEGER NOT NULL, 
	client_id VARCHAR(64), 
	amount NUMERIC(12, 2) NOT NULL, 
	category VARCHAR(32) NOT NULL, 
	note VARCHAR(200) NOT NULL, 
	spent_on DATE NOT NULL, 
	source VARCHAR(16) NOT NULL, 
	created_at TIMESTAMP WITH TIME ZONE NOT NULL, 
	updated_at TIMESTAMP WITH TIME ZONE NOT NULL, 
	deleted_at TIMESTAMP WITH TIME ZONE, 
	PRIMARY KEY (id), 
	CONSTRAINT uq_expense_client_id UNIQUE (user_id, client_id), 
	FOREIGN KEY(user_id) REFERENCES users (id) ON DELETE CASCADE
);

CREATE INDEX ix_expenses_user_date ON expenses (user_id, spent_on);

CREATE TABLE goals (
	id SERIAL NOT NULL, 
	user_id INTEGER NOT NULL, 
	name VARCHAR(40) NOT NULL, 
	emoji VARCHAR(8) NOT NULL, 
	target_amount NUMERIC(12, 2) NOT NULL, 
	due_date DATE, 
	created_at TIMESTAMP WITH TIME ZONE NOT NULL, 
	completed_at TIMESTAMP WITH TIME ZONE, 
	PRIMARY KEY (id), 
	FOREIGN KEY(user_id) REFERENCES users (id) ON DELETE CASCADE
);

CREATE INDEX ix_goals_user_id ON goals (user_id);

CREATE TABLE habits (
	id SERIAL NOT NULL, 
	user_id INTEGER NOT NULL, 
	name VARCHAR(40) NOT NULL, 
	kind VARCHAR(8) NOT NULL, 
	target FLOAT NOT NULL, 
	unit VARCHAR(16) NOT NULL, 
	icon VARCHAR(8) NOT NULL, 
	position INTEGER NOT NULL, 
	started_on DATE NOT NULL, 
	created_at TIMESTAMP WITH TIME ZONE NOT NULL, 
	archived_at TIMESTAMP WITH TIME ZONE, 
	archived_on DATE, 
	PRIMARY KEY (id), 
	FOREIGN KEY(user_id) REFERENCES users (id) ON DELETE CASCADE
);

CREATE INDEX ix_habits_user_id ON habits (user_id);

CREATE TABLE profiles (
	user_id INTEGER NOT NULL, 
	display_name VARCHAR(40) NOT NULL, 
	monthly_salary NUMERIC(12, 2) NOT NULL, 
	salary_day INTEGER NOT NULL, 
	rent NUMERIC(12, 2) NOT NULL, 
	mess_cost NUMERIC(12, 2) NOT NULL, 
	other_fixed NUMERIC(12, 2) NOT NULL, 
	savings_target NUMERIC(12, 2) NOT NULL, 
	timezone VARCHAR(64) NOT NULL, 
	day_end_hour INTEGER NOT NULL, 
	onboarded BOOLEAN NOT NULL, 
	updated_at TIMESTAMP WITH TIME ZONE NOT NULL, 
	PRIMARY KEY (user_id), 
	FOREIGN KEY(user_id) REFERENCES users (id) ON DELETE CASCADE
);

CREATE TABLE refresh_tokens (
	id SERIAL NOT NULL, 
	user_id INTEGER NOT NULL, 
	token_hash VARCHAR(64) NOT NULL, 
	expires_at TIMESTAMP WITH TIME ZONE NOT NULL, 
	revoked_at TIMESTAMP WITH TIME ZONE, 
	created_at TIMESTAMP WITH TIME ZONE NOT NULL, 
	PRIMARY KEY (id), 
	FOREIGN KEY(user_id) REFERENCES users (id) ON DELETE CASCADE, 
	UNIQUE (token_hash)
);

CREATE INDEX ix_refresh_tokens_user_id ON refresh_tokens (user_id);

CREATE TABLE goal_contributions (
	id SERIAL NOT NULL, 
	goal_id INTEGER NOT NULL, 
	user_id INTEGER NOT NULL, 
	amount NUMERIC(12, 2) NOT NULL, 
	contributed_on DATE NOT NULL, 
	created_at TIMESTAMP WITH TIME ZONE NOT NULL, 
	PRIMARY KEY (id), 
	FOREIGN KEY(goal_id) REFERENCES goals (id) ON DELETE CASCADE, 
	FOREIGN KEY(user_id) REFERENCES users (id) ON DELETE CASCADE
);

CREATE INDEX ix_goal_contributions_goal_id ON goal_contributions (goal_id);

CREATE INDEX ix_goal_contributions_user_id ON goal_contributions (user_id);

CREATE TABLE habit_logs (
	id SERIAL NOT NULL, 
	habit_id INTEGER NOT NULL, 
	user_id INTEGER NOT NULL, 
	date DATE NOT NULL, 
	value FLOAT NOT NULL, 
	target FLOAT NOT NULL, 
	PRIMARY KEY (id), 
	CONSTRAINT uq_habit_log_day UNIQUE (habit_id, date), 
	FOREIGN KEY(habit_id) REFERENCES habits (id) ON DELETE CASCADE, 
	FOREIGN KEY(user_id) REFERENCES users (id) ON DELETE CASCADE
);

CREATE INDEX ix_habit_logs_habit_id ON habit_logs (habit_id);

CREATE INDEX ix_habit_logs_user_id ON habit_logs (user_id);
