CREATE TABLE email_campaigns (
    slug VARCHAR(60) PRIMARY KEY,
    list_id INTEGER,
    campaign_id INTEGER,
    attempted_at TIMESTAMP WITH TIME ZONE,
    accepted_at TIMESTAMP WITH TIME ZONE
);
