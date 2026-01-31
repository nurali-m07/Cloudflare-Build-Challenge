/**
 * Generate Insights Workflow
 *
 * Generates AI-powered insights from recent feedback:
 * 1. Fetch recent feedback from D1
 * 2. Generate AI insights (summary, themes, alerts, highlights)
 * 3. Store insights in D1
 */

import { WorkflowEntrypoint, WorkflowStep, WorkflowEvent } from 'cloudflare:workers';
import type { Env, GenerateInsightsInput, ThemeInsight } from '../types';

interface FeedbackRow {
  content: string;
  source: string;
  sentiment_label: string;
  themes: string;
  urgency: number;
}

interface AIInsightsResponse {
  summary: string;
  top_themes: ThemeInsight[];
  alerts: string[];
  positive_highlights: string[];
}

export class GenerateInsightsWorkflow extends WorkflowEntrypoint<Env, GenerateInsightsInput> {
  async run(event: WorkflowEvent<GenerateInsightsInput>, step: WorkflowStep) {
    const { period } = event.payload;

    const periodDays: Record<string, number> = {
      day: 1,
      week: 7,
      month: 30,
      quarter: 90,
    };
    const days = periodDays[period] || 7;
    const cutoffDate = new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString();

    // Step 1: Fetch recent feedback
    const feedbackData = await step.do('fetch-feedback', async () => {
      const result = await this.env.DB.prepare(`
        SELECT content, source, sentiment_label, themes, urgency
        FROM feedback
        WHERE created_at > ?
        ORDER BY created_at DESC
        LIMIT 150
      `).bind(cutoffDate).all<FeedbackRow>();

      return result.results;
    });

    if (!feedbackData || feedbackData.length === 0) {
      return {
        status: 'no_data',
        period,
        message: 'No feedback found for this period',
      };
    }

    // Step 2: Generate AI insights
    const insights = await step.do('generate-insights', async () => {
      // Prepare feedback summary for AI - limit content to avoid token limits
      const feedbackSummary = feedbackData
        .map((f: FeedbackRow) => `[${f.source}][${f.sentiment_label}][urgency:${f.urgency}] ${f.content.substring(0, 200)}`)
        .join('\n');

      const response = await this.env.AI.run('@cf/meta/llama-3-8b-instruct', {
        prompt: `You are a product analytics expert. Analyze this customer feedback from the past ${period} and provide actionable insights.

FEEDBACK DATA (${feedbackData.length} entries):
${feedbackSummary}

Respond with ONLY this JSON structure (no other text, no markdown):
{
  "summary": "<2-3 sentence executive summary of overall feedback trends>",
  "top_themes": [
    {
      "name": "<short theme name, 1-2 words>",
      "frequency": <estimated count of mentions>,
      "sentiment": "<mostly positive|mixed|mostly negative>",
      "root_cause": "<1-2 sentences explaining why this issue exists>",
      "solution": "<specific actionable recommendation>",
      "urgency": <1-5>,
      "business_value": "<1 sentence impact statement if solved>"
    }
  ],
  "alerts": ["<critical issues needing immediate attention>"],
  "positive_highlights": ["<things going well that should be maintained>"]
}

Include 3-5 themes sorted by urgency. Be specific and actionable.`,
        max_tokens: 1500,
        temperature: 0.4,
      });

      try {
        const responseText = (response as { response: string }).response;
        // Clean response: remove markdown code blocks and trim
        let clean = responseText.trim();
        clean = clean.replace(/```json\n?/g, '').replace(/```\n?/g, '');

        // Try to extract JSON if there's extra text
        const jsonMatch = clean.match(/\{[\s\S]*\}/);
        if (jsonMatch) {
          clean = jsonMatch[0];
        }

        const parsed = JSON.parse(clean) as AIInsightsResponse;

        // Validate and provide defaults
        return {
          summary: parsed.summary || 'Unable to generate summary.',
          top_themes: Array.isArray(parsed.top_themes) ? parsed.top_themes : [],
          alerts: Array.isArray(parsed.alerts) ? parsed.alerts : [],
          positive_highlights: Array.isArray(parsed.positive_highlights) ? parsed.positive_highlights : [],
        };
      } catch (e) {
        console.error('Failed to parse AI insights:', e);
        return {
          summary: 'Unable to generate insights. Please try again.',
          top_themes: [],
          alerts: [],
          positive_highlights: [],
        };
      }
    });

    // Step 3: Store insights
    const insightId = `${period}-${new Date().toISOString().split('T')[0]}`;

    await step.do('store-insights', async () => {
      await this.env.DB.prepare(`
        INSERT OR REPLACE INTO insights (id, period, generated_at, summary, top_themes, alerts, positive_highlights, feedback_count)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `).bind(
        insightId,
        period,
        new Date().toISOString(),
        insights.summary,
        JSON.stringify(insights.top_themes),
        JSON.stringify(insights.alerts),
        JSON.stringify(insights.positive_highlights),
        feedbackData.length
      ).run();
    });

    return {
      id: insightId,
      period,
      generated_at: new Date().toISOString(),
      feedback_count: feedbackData.length,
      summary: insights.summary,
      top_themes: insights.top_themes,
      alerts: insights.alerts,
      positive_highlights: insights.positive_highlights,
      status: 'complete',
    };
  }
}
