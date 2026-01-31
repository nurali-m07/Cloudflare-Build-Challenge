/**
 * Feedback Database Operations
 *
 * Handles CRUD operations for feedback entries in D1.
 */

import type {
  Feedback,
  FeedbackRow,
  FeedbackSource,
  SentimentLabel,
  Period,
  PaginatedResponse,
  PaginationInfo,
} from '../types';

// Period to days mapping
const PERIOD_DAYS: Record<Period, number> = {
  day: 1,
  week: 7,
  month: 30,
  quarter: 90,
};

/**
 * Convert period to cutoff date ISO string
 */
function getPeriodCutoff(period: Period): string {
  const days = PERIOD_DAYS[period] || 7;
  return new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString();
}

/**
 * Convert a database row to a Feedback object (parse JSON fields)
 */
function rowToFeedback(row: FeedbackRow): Feedback {
  return {
    ...row,
    themes: JSON.parse(row.themes || '[]'),
    metadata: JSON.parse(row.metadata || '{}'),
  };
}

/**
 * Filter options for listing feedback
 */
export interface ListFeedbackFilters {
  source?: FeedbackSource;
  sentiment?: SentimentLabel;
  period?: Period;
  page?: number;
  limit?: number;
  search?: string;
}

/**
 * List feedback with filtering and pagination
 *
 * @param db - D1 Database instance
 * @param filters - Filter options
 * @returns Paginated feedback results
 */
export async function listFeedback(
  db: D1Database,
  filters: ListFeedbackFilters = {}
): Promise<PaginatedResponse<Feedback>> {
  const {
    source,
    sentiment,
    period = 'week',
    page = 1,
    limit: requestedLimit = 20,
    search,
  } = filters;

  // Clamp limit to max 100
  const limit = Math.min(Math.max(1, requestedLimit), 100);
  const offset = (Math.max(1, page) - 1) * limit;
  const cutoff = getPeriodCutoff(period);

  // Build WHERE clauses dynamically
  const conditions: string[] = ['created_at > ?'];
  const params: (string | number)[] = [cutoff];

  if (source) {
    conditions.push('source = ?');
    params.push(source);
  }

  if (sentiment) {
    conditions.push('sentiment_label = ?');
    params.push(sentiment);
  }

  if (search) {
    conditions.push('content LIKE ?');
    params.push(`%${search}%`);
  }

  const whereClause = conditions.join(' AND ');

  // Run count and data queries in parallel
  const [countResult, dataResult] = await Promise.all([
    db
      .prepare(`SELECT COUNT(*) as total FROM feedback WHERE ${whereClause}`)
      .bind(...params)
      .first<{ total: number }>(),
    db
      .prepare(
        `SELECT * FROM feedback WHERE ${whereClause} ORDER BY created_at DESC LIMIT ? OFFSET ?`
      )
      .bind(...params, limit, offset)
      .all<FeedbackRow>(),
  ]);

  const total = countResult?.total || 0;
  const totalPages = Math.ceil(total / limit);

  const pagination: PaginationInfo = {
    page,
    limit,
    total,
    total_pages: totalPages,
  };

  const data = (dataResult.results || []).map(rowToFeedback);

  return { data, pagination };
}

/**
 * Get a single feedback entry by ID
 *
 * @param db - D1 Database instance
 * @param id - Feedback ID
 * @returns Feedback object or null if not found
 */
export async function getFeedbackById(
  db: D1Database,
  id: string
): Promise<Feedback | null> {
  const row = await db
    .prepare('SELECT * FROM feedback WHERE id = ?')
    .bind(id)
    .first<FeedbackRow>();

  if (!row) {
    return null;
  }

  return rowToFeedback(row);
}

/**
 * Count feedback entries for a given period
 *
 * @param db - D1 Database instance
 * @param period - Time period to count
 * @returns Count of feedback entries
 */
export async function countFeedback(
  db: D1Database,
  period: Period = 'week'
): Promise<number> {
  const cutoff = getPeriodCutoff(period);

  const result = await db
    .prepare('SELECT COUNT(*) as total FROM feedback WHERE created_at > ?')
    .bind(cutoff)
    .first<{ total: number }>();

  return result?.total || 0;
}

/**
 * Insert a feedback entry directly (for seeding or bulk imports)
 *
 * @param db - D1 Database instance
 * @param feedback - Feedback object to insert
 */
export async function insertFeedback(
  db: D1Database,
  feedback: Feedback
): Promise<void> {
  await db
    .prepare(
      `INSERT INTO feedback (id, source, content, sentiment_score, sentiment_label, themes, urgency, created_at, processed_at, metadata)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .bind(
      feedback.id,
      feedback.source,
      feedback.content,
      feedback.sentiment_score,
      feedback.sentiment_label,
      JSON.stringify(feedback.themes),
      feedback.urgency,
      feedback.created_at,
      feedback.processed_at,
      JSON.stringify(feedback.metadata)
    )
    .run();
}
