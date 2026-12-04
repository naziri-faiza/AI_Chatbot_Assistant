-- Day 9 & Day 10: Personalization columns and performance indexes
ALTER TABLE conversations
    ADD COLUMN IF NOT EXISTS category VARCHAR(32) NOT NULL DEFAULT 'general';

ALTER TABLE messages
    ADD COLUMN IF NOT EXISTS feedback SMALLINT;

CREATE INDEX IF NOT EXISTS idx_conversations_user_updated
    ON conversations (user_id, updated_at DESC);

CREATE INDEX IF NOT EXISTS idx_messages_conversation_created
    ON messages (conversation_id, created_at ASC, id ASC);
