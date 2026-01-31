-- Feedback Aggregator Database Schema

-- Main feedback table
CREATE TABLE IF NOT EXISTS feedback (
    id TEXT PRIMARY KEY,
    source TEXT NOT NULL CHECK(source IN ('discord', 'github', 'twitter', 'support', 'email', 'forum')),
    content TEXT NOT NULL,
    sentiment_score REAL DEFAULT 0,
    sentiment_label TEXT DEFAULT 'neutral' CHECK(sentiment_label IN ('positive', 'neutral', 'negative')),
    themes TEXT DEFAULT '[]',
    urgency INTEGER DEFAULT 3 CHECK(urgency BETWEEN 1 AND 5),
    created_at TEXT NOT NULL,
    processed_at TEXT,
    metadata TEXT DEFAULT '{}'
);

-- Cached insights table
CREATE TABLE IF NOT EXISTS insights (
    id TEXT PRIMARY KEY,
    period TEXT NOT NULL CHECK(period IN ('day', 'week', 'month', 'quarter')),
    generated_at TEXT NOT NULL,
    summary TEXT,
    top_themes TEXT DEFAULT '[]',
    alerts TEXT DEFAULT '[]',
    positive_highlights TEXT DEFAULT '[]',
    feedback_count INTEGER DEFAULT 0
);

-- Indexes for common queries
CREATE INDEX IF NOT EXISTS idx_feedback_created_at ON feedback(created_at);
CREATE INDEX IF NOT EXISTS idx_feedback_source ON feedback(source);
CREATE INDEX IF NOT EXISTS idx_feedback_sentiment ON feedback(sentiment_label);
CREATE INDEX IF NOT EXISTS idx_feedback_source_created ON feedback(source, created_at);
CREATE INDEX IF NOT EXISTS idx_insights_period ON insights(period, generated_at);
