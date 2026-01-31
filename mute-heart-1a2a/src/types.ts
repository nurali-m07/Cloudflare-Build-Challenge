// Environment bindings
export interface Env {
  DB: D1Database;
  AI: Ai;
  PROCESS_FEEDBACK_WORKFLOW: Workflow;
  GENERATE_INSIGHTS_WORKFLOW: Workflow;
}

// Source platforms
export type FeedbackSource = 'discord' | 'github' | 'twitter' | 'support' | 'email' | 'forum';

// Sentiment labels
export type SentimentLabel = 'positive' | 'neutral' | 'negative';

// Time periods
export type Period = 'day' | 'week' | 'month' | 'quarter';

// Feedback entry
export interface Feedback {
  id: string;
  source: FeedbackSource;
  content: string;
  sentiment_score: number;      // -1.0 to 1.0
  sentiment_label: SentimentLabel;
  themes: string[];             // JSON array stored as TEXT
  urgency: number;              // 1-5
  created_at: string;           // ISO timestamp
  processed_at: string | null;  // ISO timestamp
  metadata: Record<string, unknown>; // JSON object stored as TEXT
}

// Raw feedback row from database (before JSON parsing)
export interface FeedbackRow {
  id: string;
  source: FeedbackSource;
  content: string;
  sentiment_score: number;
  sentiment_label: SentimentLabel;
  themes: string;               // JSON string
  urgency: number;
  created_at: string;
  processed_at: string | null;
  metadata: string;             // JSON string
}

// Theme insight from AI analysis
export interface ThemeInsight {
  name: string;
  frequency: number;
  sentiment: 'mostly positive' | 'mixed' | 'mostly negative';
  root_cause: string;
  solution: string;
  urgency: number;
  business_value: string;
}

// Computed insights
export interface Insights {
  id: string;                   // e.g., "week-2024-01-15"
  period: Period;
  generated_at: string;
  summary: string;
  top_themes: ThemeInsight[];
  alerts: string[];
  positive_highlights: string[];
  feedback_count: number;
}

// Raw insights row from database (before JSON parsing)
export interface InsightsRow {
  id: string;
  period: Period;
  generated_at: string;
  summary: string;
  top_themes: string;           // JSON string
  alerts: string;               // JSON string
  positive_highlights: string;  // JSON string
  feedback_count: number;
}

// API response types
export interface StatsResponse {
  total_count: number;
  avg_sentiment: number;
  sentiment_distribution: {
    positive: number;
    neutral: number;
    negative: number;
  };
  most_active_source: string;
  avg_urgency: number;
  volume_change_percent: number;
  period: string;
}

export interface TrendDataPoint {
  date: string;
  avg_sentiment: number;
  count: number;
}

export interface TrendResponse {
  period: string;
  data: TrendDataPoint[];
  by_source: Record<string, TrendDataPoint[]>;
}

export interface PaginationInfo {
  page: number;
  limit: number;
  total: number;
  total_pages: number;
}

export interface PaginatedResponse<T> {
  data: T[];
  pagination: PaginationInfo;
}

// Workflow input types
export interface ProcessFeedbackInput {
  id: string;
  source: FeedbackSource;
  content: string;
  created_at: string;
  metadata?: Record<string, unknown>;
}

export interface GenerateInsightsInput {
  period: Period;
}

// API request/response types
export interface CreateFeedbackRequest {
  source: FeedbackSource;
  content: string;
  metadata?: Record<string, unknown>;
}

export interface CreateFeedbackResponse {
  status: 'processing';
  feedback_id: string;
  workflow_id: string;
}

export interface GenerateInsightsResponse {
  status: 'generating';
  workflow_id: string;
}

export interface WorkflowStatusResponse {
  id: string;
  status: 'running' | 'complete' | 'error';
  output?: unknown;
}

export interface SeedRequest {
  count?: number;
  clear_existing?: boolean;
}

export interface SeedResponse {
  status: 'success';
  seeded_count: number;
}
