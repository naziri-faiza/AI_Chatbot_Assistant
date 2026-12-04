-- Admin RBAC, category toggles, and privacy-safe AI telemetry
ALTER TABLE users
    ADD COLUMN IF NOT EXISTS role VARCHAR(20) NOT NULL DEFAULT 'user';

ALTER TABLE users
    ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT true;

CREATE TABLE IF NOT EXISTS bot_categories (
    id VARCHAR(32) PRIMARY KEY,
    name VARCHAR(64) NOT NULL,
    is_enabled BOOLEAN NOT NULL DEFAULT true,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO bot_categories (id, name, is_enabled)
VALUES
    ('healthcare', 'Healthcare Bot', true),
    ('finance', 'Finance Bot', true),
    ('education', 'Education Bot', true),
    ('technology', 'Technology Bot', true),
    ('general', 'General Assistant', true)
ON CONFLICT (id) DO NOTHING;

CREATE TABLE IF NOT EXISTS ai_request_logs (
    id BIGSERIAL PRIMARY KEY,
    user_id BIGINT REFERENCES users(id) ON DELETE SET NULL,
    category VARCHAR(32) NOT NULL,
    success BOOLEAN NOT NULL,
    latency_ms INTEGER NOT NULL,
    error_code VARCHAR(64),
    prompt_tokens INTEGER,
    completion_tokens INTEGER,
    total_tokens INTEGER,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_ai_request_logs_created
    ON ai_request_logs (created_at DESC);

CREATE INDEX IF NOT EXISTS idx_ai_request_logs_category
    ON ai_request_logs (category);
