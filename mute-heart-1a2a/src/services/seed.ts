/**
 * Mock Data Seeder for Feedback Aggregator
 *
 * Generates realistic feedback data for testing and demos.
 * Distribution: 40% positive, 25% neutral, 35% negative
 */

import type { Feedback, FeedbackSource, SentimentLabel } from '../types';

// ============================================================================
// Mock Feedback Templates
// ============================================================================

interface FeedbackTemplate {
  source: FeedbackSource;
  content: string;
  sentiment_score: number;
  sentiment_label: SentimentLabel;
  themes: string[];
  urgency: number;
}

// Discord feedback - casual tone, emojis
const discordTemplates: FeedbackTemplate[] = [
  // Positive
  { source: 'discord', content: "loving the new dark mode! 🔥 finally my eyes can rest at night", sentiment_score: 0.85, sentiment_label: 'positive', themes: ['ui', 'feature'], urgency: 1 },
  { source: 'discord', content: "yo the new export feature is exactly what I needed, thanks team! 🙌", sentiment_score: 0.8, sentiment_label: 'positive', themes: ['feature', 'export'], urgency: 1 },
  { source: 'discord', content: "just onboarded 5 new team members - the UX is so intuitive they figured it out immediately 👏", sentiment_score: 0.9, sentiment_label: 'positive', themes: ['ux', 'onboarding'], urgency: 1 },
  { source: 'discord', content: "dashboard loads SO much faster after the last update, good job 🚀", sentiment_score: 0.75, sentiment_label: 'positive', themes: ['performance', 'dashboard'], urgency: 1 },
  // Neutral
  { source: 'discord', content: "anyone know how to set up webhooks? can't find it in settings", sentiment_score: 0.0, sentiment_label: 'neutral', themes: ['webhooks', 'documentation'], urgency: 2 },
  { source: 'discord', content: "is there a way to bulk delete? asking for a friend 😅", sentiment_score: 0.1, sentiment_label: 'neutral', themes: ['feature', 'bulk-operations'], urgency: 2 },
  // Negative
  { source: 'discord', content: "anyone else having issues with the API? keeps timing out for me 😤", sentiment_score: -0.5, sentiment_label: 'negative', themes: ['api', 'performance'], urgency: 3 },
  { source: 'discord', content: "the mobile app crashes every time I try to upload images 😩", sentiment_score: -0.6, sentiment_label: 'negative', themes: ['mobile', 'bug', 'upload'], urgency: 4 },
  { source: 'discord', content: "notifications are so broken rn, missing half my alerts 🤦", sentiment_score: -0.55, sentiment_label: 'negative', themes: ['notifications', 'bug'], urgency: 4 },
];

// GitHub feedback - technical, structured
const githubTemplates: FeedbackTemplate[] = [
  // Positive
  { source: 'github', content: "PR #234 fixed the memory leak issue we've been tracking for months. Great work identifying the root cause in the connection pooling logic.", sentiment_score: 0.7, sentiment_label: 'positive', themes: ['bug-fix', 'performance'], urgency: 1 },
  { source: 'github', content: "The new GraphQL API is well-designed. Type safety and documentation are excellent. This will significantly improve our integration.", sentiment_score: 0.8, sentiment_label: 'positive', themes: ['api', 'documentation'], urgency: 1 },
  // Neutral
  { source: 'github', content: "Feature request: Add webhook support for real-time notifications. Would enable better integration with CI/CD pipelines.", sentiment_score: 0.2, sentiment_label: 'neutral', themes: ['feature', 'webhooks', 'integration'], urgency: 2 },
  { source: 'github', content: "Consider adding rate limit headers to API responses. Would help us implement proper backoff strategies.", sentiment_score: 0.15, sentiment_label: 'neutral', themes: ['api', 'feature'], urgency: 2 },
  { source: 'github', content: "Documentation for the batch endpoint is unclear. Can you provide examples for error handling scenarios?", sentiment_score: -0.1, sentiment_label: 'neutral', themes: ['documentation', 'api'], urgency: 2 },
  // Negative
  { source: 'github', content: "Bug: POST /api/upload returns 500 when file > 10MB. Expected: 413 with size limit error. Reproducible 100% of the time.", sentiment_score: -0.4, sentiment_label: 'negative', themes: ['bug', 'api', 'upload'], urgency: 4 },
  { source: 'github', content: "Breaking change in v2.3.0 not documented. Our production pipeline failed because the response schema changed without notice.", sentiment_score: -0.7, sentiment_label: 'negative', themes: ['bug', 'documentation', 'breaking-change'], urgency: 5 },
  { source: 'github', content: "Security concern: API tokens are being logged in plaintext in debug mode. This should be masked immediately.", sentiment_score: -0.8, sentiment_label: 'negative', themes: ['security', 'bug'], urgency: 5 },
];

// Twitter feedback - brief, emotional
const twitterTemplates: FeedbackTemplate[] = [
  // Positive
  { source: 'twitter', content: "@product your new update is amazing! Finally a tool that just works 🔥🔥🔥", sentiment_score: 0.9, sentiment_label: 'positive', themes: ['general', 'satisfaction'], urgency: 1 },
  { source: 'twitter', content: "Just discovered @product and it's already saved me hours this week. Why didn't I find this sooner?", sentiment_score: 0.85, sentiment_label: 'positive', themes: ['productivity', 'satisfaction'], urgency: 1 },
  { source: 'twitter', content: "Switched from competitor to @product - best decision this quarter. Support team is incredible 👏", sentiment_score: 0.8, sentiment_label: 'positive', themes: ['support', 'satisfaction'], urgency: 1 },
  // Neutral
  { source: 'twitter', content: "@product any plans for a mobile app? Would love to check stats on the go", sentiment_score: 0.2, sentiment_label: 'neutral', themes: ['mobile', 'feature'], urgency: 2 },
  // Negative
  { source: 'twitter', content: "Third outage this month @product. Seriously considering alternatives.", sentiment_score: -0.8, sentiment_label: 'negative', themes: ['reliability', 'churn'], urgency: 5 },
  { source: 'twitter', content: "@product your pricing increase is ridiculous. 40% more for the same features? Not cool.", sentiment_score: -0.7, sentiment_label: 'negative', themes: ['pricing', 'churn'], urgency: 4 },
  { source: 'twitter', content: "Been waiting 2 weeks for @product support to respond. Anyone else experiencing this?", sentiment_score: -0.6, sentiment_label: 'negative', themes: ['support', 'response-time'], urgency: 4 },
];

// Support tickets - detailed, often frustrated
const supportTemplates: FeedbackTemplate[] = [
  // Positive
  { source: 'support', content: "Just wanted to say thanks - Sarah from support resolved my billing issue within an hour. Excellent service!", sentiment_score: 0.85, sentiment_label: 'positive', themes: ['support', 'billing', 'satisfaction'], urgency: 1 },
  { source: 'support', content: "The migration tool worked flawlessly. Moved 50,000 records without a single issue. Very impressed with the tooling.", sentiment_score: 0.75, sentiment_label: 'positive', themes: ['migration', 'feature'], urgency: 1 },
  // Neutral
  { source: 'support', content: "Requesting custom invoice format for compliance. We need vendor ID field added to match our procurement system requirements.", sentiment_score: 0.0, sentiment_label: 'neutral', themes: ['billing', 'compliance', 'feature'], urgency: 2 },
  { source: 'support', content: "Need help understanding usage metrics. Dashboard shows different numbers than API. Which is accurate?", sentiment_score: -0.1, sentiment_label: 'neutral', themes: ['metrics', 'documentation'], urgency: 2 },
  // Negative
  { source: 'support', content: "We've been waiting 5 days for a response on ticket #4521. This is blocking our production deployment and costing us money every day.", sentiment_score: -0.8, sentiment_label: 'negative', themes: ['support', 'response-time', 'urgent'], urgency: 5 },
  { source: 'support', content: "URGENT: Data sync has been failing for 3 hours. We're missing critical customer orders. Need immediate escalation.", sentiment_score: -0.9, sentiment_label: 'negative', themes: ['bug', 'data-sync', 'critical'], urgency: 5 },
  { source: 'support', content: "We were charged twice this month. Submitted refund request 10 days ago with no update. This is unacceptable for an enterprise account.", sentiment_score: -0.75, sentiment_label: 'negative', themes: ['billing', 'support'], urgency: 4 },
  { source: 'support', content: "SSO integration keeps breaking after your updates. We've had to manually reset 200+ user sessions three times this month.", sentiment_score: -0.7, sentiment_label: 'negative', themes: ['sso', 'integration', 'bug'], urgency: 4 },
];

// Email feedback - formal tone
const emailTemplates: FeedbackTemplate[] = [
  // Positive
  { source: 'email', content: "Thank you for implementing our feature request. Our team's productivity has improved significantly since the collaborative editing update went live.", sentiment_score: 0.8, sentiment_label: 'positive', themes: ['feature', 'productivity'], urgency: 1 },
  { source: 'email', content: "I wanted to express our appreciation for the excellent onboarding experience. The documentation and video tutorials made implementation straightforward.", sentiment_score: 0.75, sentiment_label: 'positive', themes: ['onboarding', 'documentation'], urgency: 1 },
  { source: 'email', content: "Our Q4 review shows a 30% reduction in manual work since adopting your platform. The ROI has exceeded our expectations.", sentiment_score: 0.85, sentiment_label: 'positive', themes: ['roi', 'satisfaction'], urgency: 1 },
  // Neutral
  { source: 'email', content: "We're evaluating your enterprise plan for our organization of 500 users. Could you provide custom pricing and a dedicated account manager?", sentiment_score: 0.1, sentiment_label: 'neutral', themes: ['sales', 'enterprise', 'pricing'], urgency: 2 },
  { source: 'email', content: "Following up on our call regarding SOC2 compliance documentation. Please send the security questionnaire responses at your earliest convenience.", sentiment_score: 0.0, sentiment_label: 'neutral', themes: ['compliance', 'security'], urgency: 2 },
  // Negative
  { source: 'email', content: "We regret to inform you that we'll be canceling our subscription at the end of this billing cycle. The recent pricing changes make the platform unsustainable for our budget.", sentiment_score: -0.6, sentiment_label: 'negative', themes: ['churn', 'pricing'], urgency: 4 },
  { source: 'email', content: "Despite multiple escalations, the data export issue remains unresolved after 3 weeks. We need a concrete resolution timeline or we'll need to explore alternatives.", sentiment_score: -0.7, sentiment_label: 'negative', themes: ['bug', 'support', 'churn'], urgency: 5 },
];

// Forum feedback - community discussions
const forumTemplates: FeedbackTemplate[] = [
  // Positive
  { source: 'forum', content: "Just finished the API tutorial series - really well done! The examples are practical and the progression makes sense.", sentiment_score: 0.7, sentiment_label: 'positive', themes: ['documentation', 'tutorial'], urgency: 1 },
  { source: 'forum', content: "Compared 5 different tools for this use case. This one has the best balance of features and usability. Highly recommend.", sentiment_score: 0.75, sentiment_label: 'positive', themes: ['comparison', 'recommendation'], urgency: 1 },
  { source: 'forum', content: "The community here is amazing. Got help with my integration issue within 2 hours. Thanks everyone!", sentiment_score: 0.8, sentiment_label: 'positive', themes: ['community', 'support'], urgency: 1 },
  // Neutral
  { source: 'forum', content: "Has anyone successfully integrated with Salesforce? Looking for best practices and potential gotchas before we start.", sentiment_score: 0.1, sentiment_label: 'neutral', themes: ['integration', 'salesforce'], urgency: 2 },
  { source: 'forum', content: "Suggestion: Add keyboard shortcuts for common actions. Would speed up workflow significantly for power users.", sentiment_score: 0.2, sentiment_label: 'neutral', themes: ['feature', 'ux'], urgency: 2 },
  { source: 'forum', content: "What's everyone's experience with the enterprise tier? Trying to decide if the extra features are worth 3x the cost.", sentiment_score: 0.0, sentiment_label: 'neutral', themes: ['pricing', 'enterprise'], urgency: 2 },
  // Negative
  { source: 'forum', content: "The documentation for the new API is pretty sparse. Had to figure out most of it through trial and error. Please improve this.", sentiment_score: -0.4, sentiment_label: 'negative', themes: ['documentation', 'api'], urgency: 3 },
  { source: 'forum', content: "Is it just me or has performance gotten worse since v3.0? Dashboards that used to load in 2s now take 8-10s.", sentiment_score: -0.5, sentiment_label: 'negative', themes: ['performance', 'regression'], urgency: 3 },
  { source: 'forum', content: "Feature X was removed without any migration path. Now I have to rewrite half my automation. Very frustrating.", sentiment_score: -0.65, sentiment_label: 'negative', themes: ['breaking-change', 'feature'], urgency: 4 },
];

// Combine all templates
const allTemplates: FeedbackTemplate[] = [
  ...discordTemplates,
  ...githubTemplates,
  ...twitterTemplates,
  ...supportTemplates,
  ...emailTemplates,
  ...forumTemplates,
];

// ============================================================================
// Helper Functions
// ============================================================================

/**
 * Generate a random date within a range of days ago
 */
function randomDateInRange(minDaysAgo: number, maxDaysAgo: number): string {
  const now = Date.now();
  const minMs = minDaysAgo * 24 * 60 * 60 * 1000;
  const maxMs = maxDaysAgo * 24 * 60 * 60 * 1000;
  const randomMs = minMs + Math.random() * (maxMs - minMs);
  return new Date(now - randomMs).toISOString();
}

/**
 * Generate a timestamp with the specified distribution:
 * - 30% in past week (0-7 days)
 * - 40% in past month but not past week (7-30 days)
 * - 30% in past 3 months but not past month (30-90 days)
 */
function generateTimestamp(): string {
  const roll = Math.random();
  if (roll < 0.3) {
    // Past week (30%)
    return randomDateInRange(0, 7);
  } else if (roll < 0.7) {
    // Past month, not past week (40%)
    return randomDateInRange(7, 30);
  } else {
    // Past 3 months, not past month (30%)
    return randomDateInRange(30, 90);
  }
}

/**
 * Add slight variations to content (optional enhancement)
 */
function varyContent(content: string): string {
  // Occasionally add minor variations
  const variations = [
    '', // No change most of the time
    '',
    '',
    ' (edited)',
    '...',
    ' — Update: still happening',
  ];

  const suffix = variations[Math.floor(Math.random() * variations.length)];
  return content + suffix;
}

/**
 * Slightly vary the sentiment score (within reasonable bounds)
 */
function varySentiment(score: number): number {
  const variation = (Math.random() - 0.5) * 0.2; // +/- 0.1
  const newScore = score + variation;
  return Math.max(-1, Math.min(1, newScore)); // Clamp to [-1, 1]
}

/**
 * Generate a unique ID for feedback
 */
function generateId(): string {
  return `fb_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;
}

// ============================================================================
// Main Functions
// ============================================================================

/**
 * Generate mock feedback entries
 *
 * @param count - Number of feedback entries to generate
 * @returns Array of complete Feedback objects
 */
export function generateMockFeedback(count: number): Feedback[] {
  const feedback: Feedback[] = [];

  for (let i = 0; i < count; i++) {
    // Select a random template
    const template = allTemplates[Math.floor(Math.random() * allTemplates.length)];

    // Generate timestamp
    const created_at = generateTimestamp();

    // Create feedback entry with variations
    const entry: Feedback = {
      id: generateId(),
      source: template.source,
      content: varyContent(template.content),
      sentiment_score: varySentiment(template.sentiment_score),
      sentiment_label: template.sentiment_label,
      themes: [...template.themes], // Copy themes array
      urgency: template.urgency,
      created_at,
      processed_at: created_at, // Pre-processed for mock data
      metadata: {
        seeded: true,
        template_id: allTemplates.indexOf(template),
      },
    };

    feedback.push(entry);
  }

  // Sort by created_at descending (most recent first)
  feedback.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());

  return feedback;
}

/**
 * Seed the database with mock feedback data
 *
 * @param db - D1 Database instance
 * @param count - Number of feedback entries to seed (default: 200)
 * @param clearExisting - Whether to clear existing data first (default: false)
 * @returns Number of records seeded
 */
export async function seedDatabase(
  db: D1Database,
  count: number = 200,
  clearExisting: boolean = false
): Promise<number> {
  // Optionally clear existing data
  if (clearExisting) {
    await db.prepare('DELETE FROM feedback').run();
  }

  // Generate mock data
  const feedbackData = generateMockFeedback(count);

  // Batch insert for efficiency
  // D1 batch operations are limited, so we chunk into groups of 50
  const BATCH_SIZE = 50;

  for (let i = 0; i < feedbackData.length; i += BATCH_SIZE) {
    const batch = feedbackData.slice(i, i + BATCH_SIZE);

    const statements = batch.map(fb =>
      db.prepare(`
        INSERT INTO feedback (id, source, content, sentiment_score, sentiment_label, themes, urgency, created_at, processed_at, metadata)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).bind(
        fb.id,
        fb.source,
        fb.content,
        fb.sentiment_score,
        fb.sentiment_label,
        JSON.stringify(fb.themes),
        fb.urgency,
        fb.created_at,
        fb.processed_at,
        JSON.stringify(fb.metadata)
      )
    );

    await db.batch(statements);
  }

  return feedbackData.length;
}

/**
 * Get statistics about the templates
 */
export function getTemplateStats() {
  const bySource: Record<string, number> = {};
  const bySentiment: Record<string, number> = {};

  for (const template of allTemplates) {
    bySource[template.source] = (bySource[template.source] || 0) + 1;
    bySentiment[template.sentiment_label] = (bySentiment[template.sentiment_label] || 0) + 1;
  }

  return {
    total: allTemplates.length,
    bySource,
    bySentiment,
  };
}
