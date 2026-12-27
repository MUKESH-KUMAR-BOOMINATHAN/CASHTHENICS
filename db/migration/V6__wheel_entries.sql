ALTER TABLE credits ADD COLUMN note VARCHAR(200) NOT NULL DEFAULT '';
ALTER TABLE goal_contributions ADD COLUMN client_id VARCHAR(80);
ALTER TABLE goal_contributions ADD CONSTRAINT uq_goal_contribution_client UNIQUE (user_id, client_id);
