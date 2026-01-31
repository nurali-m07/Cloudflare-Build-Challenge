/**
 * Process Feedback Workflow
 *
 * Processes new feedback through AI analysis pipeline:
 * 1. Analyze sentiment (score and label)
 * 2. Extract themes (1-3 topics)
 * 3. Calculate urgency (1-5)
 * 4. Store processed feedback in D1
 */

import { WorkflowEntrypoint, WorkflowStep, WorkflowEvent } from 'cloudflare:workers';
import type { Env, ProcessFeedbackInput } from '../types';

interface SentimentResult {
  score: number;
  label: 'positive' | 'neutral' | 'negative';
}

export class ProcessFeedbackWorkflow extends WorkflowEntrypoint<Env, ProcessFeedbackInput> {
  async run(event: WorkflowEvent<ProcessFeedbackInput>, step: WorkflowStep) {
    const { id, source, content, created_at, metadata = {} } = event.payload;

    // Step 1: Analyze Sentiment
    const sentiment = await step.do('analyze-sentiment', async () => {
      const response = await this.env.AI.run('@cf/meta/llama-3-8b-instruct', {
        prompt: `Analyze the sentiment of this customer feedback.
Return ONLY a JSON object with this exact format:
{"score": <number from -1.0 to 1.0>, "label": "<positive|neutral|negative>"}

Scoring guide:
- score: -1.0 (very negative) to 1.0 (very positive)
- label: "negative" (score < -0.3), "neutral" (-0.3 to 0.3), "positive" (score > 0.3)

Feedback: "${content.substring(0, 500)}"`,
        max_tokens: 50,
        temperature: 0.2,
      });

      try {
        const responseText = (response as { response: string }).response;
        const clean = responseText.replace(/```json\n?|```\n?/g, '').trim();
        const parsed = JSON.parse(clean) as SentimentResult;

        // Validate and clamp values
        const score = Math.max(-1, Math.min(1, parsed.score || 0));
        let label: 'positive' | 'neutral' | 'negative' = 'neutral';
        if (score > 0.3) label = 'positive';
        else if (score < -0.3) label = 'negative';

        return { score, label };
      } catch {
        // Default fallback
        return { score: 0, label: 'neutral' as const };
      }
    });

    // Step 2: Extract Themes
    const themes = await step.do('extract-themes', async () => {
      const response = await this.env.AI.run('@cf/meta/llama-3-8b-instruct', {
        prompt: `Extract 1-3 main themes from this customer feedback.
Return ONLY a JSON array of short theme strings (1-2 words each).
Common themes: performance, api, pricing, documentation, ui, bug, feature, support, reliability, onboarding

Example responses:
["performance", "api"]
["documentation"]
["pricing", "feature", "support"]

Feedback: "${content.substring(0, 500)}"`,
        max_tokens: 50,
        temperature: 0.3,
      });

      try {
        const responseText = (response as { response: string }).response;
        const clean = responseText.replace(/```json\n?|```\n?/g, '').trim();
        const parsed = JSON.parse(clean);

        // Validate it's an array of strings
        if (Array.isArray(parsed) && parsed.length > 0) {
          return parsed.slice(0, 3).map((t: unknown) => String(t).toLowerCase());
        }
        return ['general'];
      } catch {
        return ['general'];
      }
    });

    // Step 3: Calculate Urgency
    const urgency = await step.do('calculate-urgency', async () => {
      const response = await this.env.AI.run('@cf/meta/llama-3-8b-instruct', {
        prompt: `Rate the urgency of this customer feedback from 1 to 5.

Urgency Scale:
1 = Low (general feedback, minor suggestions, positive comments)
2 = Low-Medium (feature requests, minor inconveniences)
3 = Medium (noticeable issues affecting workflow, clear pain points)
4 = High (production issues, significant bugs, frustrated customers)
5 = Critical (production down, security issues, customer threatening to leave/cancel)

Consider these factors:
- Sentiment: Negative sentiment increases urgency
- Churn signals: Mentions of leaving, canceling, alternatives
- Production impact: Mentions of downtime, blocking issues
- Security concerns: Any security-related issues
- Business impact: Revenue, customers affected

Return ONLY a single number from 1 to 5.

Feedback: "${content.substring(0, 500)}"`,
        max_tokens: 5,
        temperature: 0.2,
      });

      try {
        const responseText = (response as { response: string }).response;
        const num = parseInt(responseText.trim());
        return (num >= 1 && num <= 5) ? num : 3;
      } catch {
        return 3;
      }
    });

    // Step 4: Store in Database
    await step.do('store-feedback', async () => {
      await this.env.DB.prepare(`
        INSERT INTO feedback (id, source, content, sentiment_score, sentiment_label, themes, urgency, created_at, processed_at, metadata)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).bind(
        id,
        source,
        content,
        sentiment.score,
        sentiment.label,
        JSON.stringify(themes),
        urgency,
        created_at,
        new Date().toISOString(),
        JSON.stringify(metadata)
      ).run();
    });

    return {
      id,
      sentiment,
      themes,
      urgency,
      status: 'processed',
    };
  }
}
