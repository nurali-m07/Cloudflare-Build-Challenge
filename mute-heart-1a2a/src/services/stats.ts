/**
 * Statistics Service
 *
 * Calculates aggregated statistics and trends from feedback data.
 */

import type {
  Period,
  StatsResponse,
  TrendResponse,
  TrendDataPoint,
  FeedbackSource,
} from '../types';

// Period to days mapping
const PERIOD_DAYS: Record<Period, number> = {
  day: 1,
  week: 7,
  month: 30,
  quarter: 90,
};

// All possible sources for consistent ordering
const ALL_SOURCES: FeedbackSource[] = [
  'discord',
  'github',
  'twitter',
  'support',
  'email',
  'forum',
];

/**
 * Convert period to cutoff date ISO string
 */
function getPeriodCutoff(period: Period): string {
  const days = PERIOD_DAYS[period] || 7;
  return new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString();
}

/**
 * Get the cutoff date for the previous period (for comparison)
 */
function getPreviousPeriodCutoff(period: Period): string {
  const days = PERIOD_DAYS[period] || 7;
  return new Date(Date.now() - days * 2 * 24 * 60 * 60 * 1000).toISOString();
}

// Database result types
interface TotalsResult {
  total: number;
  avg_sentiment: number | null;
  avg_urgency: number | null;
}

interface SentimentDistResult {
  sentiment_label: string;
  count: number;
}

interface TopSourceResult {
  source: string;
  count: number;
}

interface DailyTrendResult {
  date: string;
  avg_sentiment: number;
  count: number;
}

interface SourceTrendResult {
  source: string;
  date: string;
  avg_sentiment: number;
  count: number;
}

interface SourceCountResult {
  source: string;
  count: number;
}

/**
 * Get aggregated statistics for a period
 *
 * @param db - D1 Database instance
 * @param period - Time period (week, month, quarter)
 * @returns StatsResponse with all metrics
 */
export async function getStats(
  db: D1Database,
  period: Period = 'week'
): Promise<StatsResponse> {
  const cutoff = getPeriodCutoff(period);
  const previousCutoff = getPreviousPeriodCutoff(period);

  // Run all queries in parallel for efficiency
  const [totals, distribution, topSource, previousCount] = await Promise.all([
    // Current period totals
    db
      .prepare(
        `SELECT
          COUNT(*) as total,
          AVG(sentiment_score) as avg_sentiment,
          AVG(urgency) as avg_urgency
        FROM feedback
        WHERE created_at > ?`
      )
      .bind(cutoff)
      .first<TotalsResult>(),

    // Sentiment distribution
    db
      .prepare(
        `SELECT sentiment_label, COUNT(*) as count
        FROM feedback
        WHERE created_at > ?
        GROUP BY sentiment_label`
      )
      .bind(cutoff)
      .all<SentimentDistResult>(),

    // Most active source
    db
      .prepare(
        `SELECT source, COUNT(*) as count
        FROM feedback
        WHERE created_at > ?
        GROUP BY source
        ORDER BY count DESC
        LIMIT 1`
      )
      .bind(cutoff)
      .first<TopSourceResult>(),

    // Previous period count for volume change calculation
    db
      .prepare(
        `SELECT COUNT(*) as total
        FROM feedback
        WHERE created_at > ? AND created_at <= ?`
      )
      .bind(previousCutoff, cutoff)
      .first<{ total: number }>(),
  ]);

  // Calculate sentiment distribution percentages
  const total = totals?.total || 0;
  const distributionMap: Record<string, number> = {};

  for (const row of distribution.results || []) {
    distributionMap[row.sentiment_label] = row.count;
  }

  const positiveCount = distributionMap['positive'] || 0;
  const neutralCount = distributionMap['neutral'] || 0;
  const negativeCount = distributionMap['negative'] || 0;

  // Calculate percentages (handle division by zero)
  let positivePercent = 0;
  let neutralPercent = 0;
  let negativePercent = 0;

  if (total > 0) {
    positivePercent = Math.round((positiveCount / total) * 100);
    neutralPercent = Math.round((neutralCount / total) * 100);
    // Ensure they sum to 100 by calculating negative as remainder
    negativePercent = 100 - positivePercent - neutralPercent;
  }

  // Calculate volume change percentage
  const previousTotal = previousCount?.total || 0;
  let volumeChangePercent = 0;

  if (previousTotal > 0) {
    volumeChangePercent = Math.round(
      ((total - previousTotal) / previousTotal) * 100 * 10
    ) / 10;
  } else if (total > 0) {
    volumeChangePercent = 100; // 100% increase from 0
  }

  return {
    total_count: total,
    avg_sentiment: Math.round((totals?.avg_sentiment || 0) * 100) / 100,
    sentiment_distribution: {
      positive: positivePercent,
      neutral: neutralPercent,
      negative: negativePercent,
    },
    most_active_source: topSource?.source || 'none',
    avg_urgency: Math.round((totals?.avg_urgency || 0) * 10) / 10,
    volume_change_percent: volumeChangePercent,
    period,
  };
}

/**
 * Get sentiment trends over time
 *
 * @param db - D1 Database instance
 * @param period - Time period (week, month, quarter)
 * @returns TrendResponse with daily data and by-source breakdown
 */
export async function getSentimentTrends(
  db: D1Database,
  period: Period = 'week'
): Promise<TrendResponse> {
  const cutoff = getPeriodCutoff(period);

  // Run both queries in parallel
  const [dailyTrends, sourceTrends] = await Promise.all([
    // Overall daily trends
    db
      .prepare(
        `SELECT
          DATE(created_at) as date,
          AVG(sentiment_score) as avg_sentiment,
          COUNT(*) as count
        FROM feedback
        WHERE created_at > ?
        GROUP BY DATE(created_at)
        ORDER BY date ASC`
      )
      .bind(cutoff)
      .all<DailyTrendResult>(),

    // Trends by source
    db
      .prepare(
        `SELECT
          source,
          DATE(created_at) as date,
          AVG(sentiment_score) as avg_sentiment,
          COUNT(*) as count
        FROM feedback
        WHERE created_at > ?
        GROUP BY source, DATE(created_at)
        ORDER BY source, date ASC`
      )
      .bind(cutoff)
      .all<SourceTrendResult>(),
  ]);

  // Format daily data
  const data: TrendDataPoint[] = (dailyTrends.results || []).map((row) => ({
    date: row.date,
    avg_sentiment: Math.round(row.avg_sentiment * 100) / 100,
    count: row.count,
  }));

  // Group source trends by source
  const bySource: Record<string, TrendDataPoint[]> = {};

  // Initialize all sources with empty arrays
  for (const source of ALL_SOURCES) {
    bySource[source] = [];
  }

  // Populate with actual data
  for (const row of sourceTrends.results || []) {
    if (!bySource[row.source]) {
      bySource[row.source] = [];
    }
    bySource[row.source].push({
      date: row.date,
      avg_sentiment: Math.round(row.avg_sentiment * 100) / 100,
      count: row.count,
    });
  }

  return {
    period,
    data,
    by_source: bySource,
  };
}

/**
 * Get source distribution for pie chart
 *
 * @param db - D1 Database instance
 * @param period - Time period (week, month, quarter)
 * @returns Object with source counts
 */
export async function getSourceDistribution(
  db: D1Database,
  period: Period = 'week'
): Promise<Record<string, number>> {
  const cutoff = getPeriodCutoff(period);

  const result = await db
    .prepare(
      `SELECT source, COUNT(*) as count
      FROM feedback
      WHERE created_at > ?
      GROUP BY source
      ORDER BY count DESC`
    )
    .bind(cutoff)
    .all<SourceCountResult>();

  // Build distribution object
  const distribution: Record<string, number> = {};

  // Initialize all sources with 0
  for (const source of ALL_SOURCES) {
    distribution[source] = 0;
  }

  // Populate with actual counts
  for (const row of result.results || []) {
    distribution[row.source] = row.count;
  }

  return distribution;
}
