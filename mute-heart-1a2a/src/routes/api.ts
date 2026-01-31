/**
 * API Router
 *
 * All API endpoints for the Feedback Aggregator.
 */

import { Hono } from 'hono';
import type { Env, Period, FeedbackSource, SentimentLabel, CreateFeedbackRequest, SeedRequest } from '../types';
import { listFeedback, getFeedbackById, type ListFeedbackFilters } from '../services/feedback';
import { getStats, getSentimentTrends, getSourceDistribution } from '../services/stats';
import { getLatestInsights } from '../services/insights';
import { seedDatabase } from '../services/seed';

const api = new Hono<{ Bindings: Env }>();

// ============================================================================
// Health Check
// ============================================================================

api.get('/health', (c) => {
  return c.json({
    status: 'ok',
    timestamp: new Date().toISOString(),
  });
});

// ============================================================================
// Feedback Endpoints
// ============================================================================

/**
 * GET /api/feedback - List feedback with filtering and pagination
 */
api.get('/feedback', async (c) => {
  const filters: ListFeedbackFilters = {
    source: c.req.query('source') as FeedbackSource | undefined,
    sentiment: c.req.query('sentiment') as SentimentLabel | undefined,
    period: (c.req.query('period') as Period) || 'week',
    page: parseInt(c.req.query('page') || '1', 10),
    limit: parseInt(c.req.query('limit') || '20', 10),
    search: c.req.query('search'),
  };

  const result = await listFeedback(c.env.DB, filters);
  return c.json(result);
});

/**
 * GET /api/feedback/:id - Get single feedback by ID
 */
api.get('/feedback/:id', async (c) => {
  const id = c.req.param('id');
  const feedback = await getFeedbackById(c.env.DB, id);

  if (!feedback) {
    return c.json({ error: 'Feedback not found' }, 404);
  }

  return c.json(feedback);
});

/**
 * POST /api/feedback - Add new feedback
 * Triggers ProcessFeedbackWorkflow for AI analysis
 */
api.post('/feedback', async (c) => {
  const body = await c.req.json<CreateFeedbackRequest>();

  // Validate required fields
  if (!body.source || !body.content) {
    return c.json({ error: 'source and content are required' }, 400);
  }

  // Validate source
  const validSources: FeedbackSource[] = ['discord', 'github', 'twitter', 'support', 'email', 'forum'];
  if (!validSources.includes(body.source)) {
    return c.json({ error: `Invalid source. Must be one of: ${validSources.join(', ')}` }, 400);
  }

  const feedbackId = crypto.randomUUID();
  const now = new Date().toISOString();

  // Trigger the ProcessFeedbackWorkflow
  const instance = await c.env.PROCESS_FEEDBACK_WORKFLOW.create({
    params: {
      id: feedbackId,
      source: body.source,
      content: body.content,
      created_at: now,
      metadata: body.metadata || {},
    },
  });

  return c.json({
    status: 'processing',
    feedback_id: feedbackId,
    workflow_id: instance.id,
  });
});

// ============================================================================
// Stats Endpoints
// ============================================================================

/**
 * GET /api/stats - Get aggregated statistics
 */
api.get('/stats', async (c) => {
  const period = (c.req.query('period') as Period) || 'week';
  const stats = await getStats(c.env.DB, period);
  return c.json(stats);
});

/**
 * GET /api/sentiment/trends - Get sentiment trends over time
 */
api.get('/sentiment/trends', async (c) => {
  const period = (c.req.query('period') as Period) || 'week';
  const trends = await getSentimentTrends(c.env.DB, period);
  return c.json(trends);
});

/**
 * GET /api/sources - Get source distribution
 */
api.get('/sources', async (c) => {
  const period = (c.req.query('period') as Period) || 'week';
  const distribution = await getSourceDistribution(c.env.DB, period);

  // Transform to array format for frontend chart
  const data = Object.entries(distribution)
    .filter(([_, count]) => count > 0) // Only include sources with feedback
    .map(([source, count]) => ({ source, count }));

  return c.json({ data });
});

// ============================================================================
// Insights Endpoints
// ============================================================================

/**
 * GET /api/insights - Get latest insights
 */
api.get('/insights', async (c) => {
  const period = (c.req.query('period') as Period) || 'week';
  const insights = await getLatestInsights(c.env.DB, period);

  if (!insights) {
    return c.json({
      message: 'No insights available for this period',
      period,
    });
  }

  return c.json(insights);
});

/**
 * POST /api/insights/generate - Trigger insight generation workflow
 */
api.post('/insights/generate', async (c) => {
  const body = await c.req.json<{ period?: Period }>().catch(() => ({ period: undefined }));
  const period: Period = body.period || 'week';

  // Validate period
  const validPeriods: Period[] = ['day', 'week', 'month', 'quarter'];
  if (!validPeriods.includes(period)) {
    return c.json({ error: `Invalid period. Must be one of: ${validPeriods.join(', ')}` }, 400);
  }

  // Trigger the GenerateInsightsWorkflow
  const instance = await c.env.GENERATE_INSIGHTS_WORKFLOW.create({
    params: { period },
  });

  return c.json({
    status: 'generating',
    workflow_id: instance.id,
  });
});

// ============================================================================
// Workflow Status Endpoint
// ============================================================================

/**
 * GET /api/workflow/:id - Check workflow status
 */
api.get('/workflow/:id', async (c) => {
  const id = c.req.param('id');

  try {
    // Try to get the workflow instance from ProcessFeedbackWorkflow
    const feedbackInstance = await c.env.PROCESS_FEEDBACK_WORKFLOW.get(id);
    if (feedbackInstance) {
      const status = await feedbackInstance.status();
      return c.json({
        id,
        status: status.status,
        output: status.output,
      });
    }
  } catch {
    // Instance not found in ProcessFeedbackWorkflow, try GenerateInsightsWorkflow
  }

  try {
    const insightsInstance = await c.env.GENERATE_INSIGHTS_WORKFLOW.get(id);
    if (insightsInstance) {
      const status = await insightsInstance.status();
      return c.json({
        id,
        status: status.status,
        output: status.output,
      });
    }
  } catch {
    // Instance not found
  }

  return c.json({ error: 'Workflow not found' }, 404);
});

// ============================================================================
// Utility Endpoints
// ============================================================================

/**
 * POST /api/seed - Seed database with mock data
 */
api.post('/seed', async (c) => {
  const body = await c.req.json<SeedRequest>().catch(() => ({ count: undefined, clear_existing: undefined }));
  const count = body.count || 200;
  const clearExisting = body.clear_existing || false;

  const seededCount = await seedDatabase(c.env.DB, count, clearExisting);

  return c.json({
    status: 'success',
    seeded_count: seededCount,
  });
});

export default api;
