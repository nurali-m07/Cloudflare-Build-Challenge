/**
 * Insights Service
 *
 * Handles storage and retrieval of AI-generated insights.
 */

import type { Period, Insights, InsightsRow, ThemeInsight } from '../types';

/**
 * Convert a database row to an Insights object (parse JSON fields)
 */
function rowToInsights(row: InsightsRow): Insights {
  return {
    id: row.id,
    period: row.period,
    generated_at: row.generated_at,
    summary: row.summary,
    top_themes: JSON.parse(row.top_themes || '[]') as ThemeInsight[],
    alerts: JSON.parse(row.alerts || '[]') as string[],
    positive_highlights: JSON.parse(row.positive_highlights || '[]') as string[],
    feedback_count: row.feedback_count,
  };
}

/**
 * Get the most recent insights for a given period
 *
 * @param db - D1 Database instance
 * @param period - Time period (day, week, month, quarter)
 * @returns Insights object or null if not found
 */
export async function getLatestInsights(
  db: D1Database,
  period: Period
): Promise<Insights | null> {
  const row = await db
    .prepare(
      `SELECT *
      FROM insights
      WHERE period = ?
      ORDER BY generated_at DESC
      LIMIT 1`
    )
    .bind(period)
    .first<InsightsRow>();

  if (!row) {
    return null;
  }

  return rowToInsights(row);
}

/**
 * Get insights by ID
 *
 * @param db - D1 Database instance
 * @param id - Insights ID
 * @returns Insights object or null if not found
 */
export async function getInsightsById(
  db: D1Database,
  id: string
): Promise<Insights | null> {
  const row = await db
    .prepare('SELECT * FROM insights WHERE id = ?')
    .bind(id)
    .first<InsightsRow>();

  if (!row) {
    return null;
  }

  return rowToInsights(row);
}

/**
 * Save insights (INSERT OR REPLACE)
 *
 * @param db - D1 Database instance
 * @param insights - Insights object to save
 */
export async function saveInsights(
  db: D1Database,
  insights: Insights
): Promise<void> {
  await db
    .prepare(
      `INSERT OR REPLACE INTO insights
        (id, period, generated_at, summary, top_themes, alerts, positive_highlights, feedback_count)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .bind(
      insights.id,
      insights.period,
      insights.generated_at,
      insights.summary,
      JSON.stringify(insights.top_themes),
      JSON.stringify(insights.alerts),
      JSON.stringify(insights.positive_highlights),
      insights.feedback_count
    )
    .run();
}

/**
 * Delete old insights (keep only the most recent per period)
 *
 * @param db - D1 Database instance
 * @param keepCount - Number of recent insights to keep per period (default: 5)
 */
export async function cleanupOldInsights(
  db: D1Database,
  keepCount: number = 5
): Promise<void> {
  // Delete insights that are not in the top N per period
  await db
    .prepare(
      `DELETE FROM insights
      WHERE id NOT IN (
        SELECT id FROM (
          SELECT id, ROW_NUMBER() OVER (PARTITION BY period ORDER BY generated_at DESC) as rn
          FROM insights
        )
        WHERE rn <= ?
      )`
    )
    .bind(keepCount)
    .run();
}

/**
 * Generate an insights ID based on period and date
 *
 * @param period - Time period
 * @param date - Date for the insights (defaults to now)
 * @returns Insights ID string
 */
export function generateInsightsId(period: Period, date: Date = new Date()): string {
  const dateStr = date.toISOString().split('T')[0];
  return `${period}-${dateStr}`;
}

/**
 * List all insights for a period
 *
 * @param db - D1 Database instance
 * @param period - Time period (optional, returns all if not specified)
 * @param limit - Maximum number of insights to return
 * @returns Array of Insights objects
 */
export async function listInsights(
  db: D1Database,
  period?: Period,
  limit: number = 10
): Promise<Insights[]> {
  let query: string;
  let params: (string | number)[];

  if (period) {
    query = `SELECT * FROM insights WHERE period = ? ORDER BY generated_at DESC LIMIT ?`;
    params = [period, limit];
  } else {
    query = `SELECT * FROM insights ORDER BY generated_at DESC LIMIT ?`;
    params = [limit];
  }

  const result = await db.prepare(query).bind(...params).all<InsightsRow>();

  return (result.results || []).map(rowToInsights);
}
