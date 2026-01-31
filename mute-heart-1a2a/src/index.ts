/**
 * Feedback Aggregator - Main Entry Point
 *
 * A Cloudflare Workers application that aggregates and analyzes
 * customer feedback using D1, Workers AI, and Workflows.
 */

import { Hono } from 'hono';
import { cors } from 'hono/cors';
import type { Env } from './types';
import apiRoutes from './routes/api';

// Export workflow classes (required by Cloudflare)
export { ProcessFeedbackWorkflow } from './workflows/process-feedback';
export { GenerateInsightsWorkflow } from './workflows/generate-insights';

// Create main Hono app
const app = new Hono<{ Bindings: Env }>();

// ============================================================================
// Middleware
// ============================================================================

// Enable CORS for all API routes (allow all origins for development)
app.use('/api/*', cors({
  origin: '*',
  allowMethods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  allowHeaders: ['Content-Type', 'Authorization'],
}));

// Error handling middleware
app.onError((err, c) => {
  console.error('Error:', err);
  return c.json({
    error: 'Internal Server Error',
    message: err.message,
  }, 500);
});

// ============================================================================
// Routes
// ============================================================================

// Mount API routes at /api
app.route('/api', apiRoutes);

// Static files are served automatically by Cloudflare Workers Assets
// configured in wrangler.jsonc with "assets": { "directory": "./public" }
// No explicit serveStatic needed - Cloudflare handles it

// ============================================================================
// Export
// ============================================================================

export default app;
