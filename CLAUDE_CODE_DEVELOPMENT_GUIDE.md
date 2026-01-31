# Feedback Aggregator - Development Documentation

## Project Overview

Build a **Product Feedback Aggregator** web application that helps Product Managers make sense of scattered customer feedback by aggregating, analyzing, and deriving actionable insights from multiple sources.

**Target Platform:** Cloudflare Workers with D1, Workers AI, and Workflows

**Primary User:** Product Managers who receive feedback from Discord, GitHub, Twitter/X, Support Tickets, Email, and Community Forums

---

## Table of Contents

1. [Features Specification](#features-specification)
2. [Cloudflare Products & Configuration](#cloudflare-products--configuration)
3. [Data Models](#data-models)
4. [API Endpoints](#api-endpoints)
5. [Workflows Implementation](#workflows-implementation)
6. [Frontend Dashboard](#frontend-dashboard)
7. [Development Plan](#development-plan)
8. [Mock Data Strategy](#mock-data-strategy)

---

## Features Specification

### Feature 1: Feedback Aggregation Dashboard

**Purpose:** Centralize feedback from multiple platforms into a single view

**Functional Requirements:**
- Display total feedback count across all platforms
- Show feedback breakdown by source (pie/donut chart)
- List recent feedback entries with source icon, content preview, sentiment indicator, and timestamp
- Filter feedback by: source platform, sentiment (positive/neutral/negative), date range
- Search feedback by keyword
- Paginate results (20 items per page)

**Data Required:**
- Feedback entries with: id, source, content, sentiment_score, sentiment_label, created_at, themes, urgency

**UI Components:**
- Summary stats cards (total count, average sentiment, etc.)
- Source distribution chart
- Filterable/searchable feedback table
- Time period selector (week/month/3 months)

---

### Feature 2: Statistical Summary Insights

**Purpose:** Provide quick metrics overview for PM decision-making

**Functional Requirements:**
- Total feedback count for selected period
- Sentiment distribution percentages (% positive, % neutral, % negative)
- Average sentiment score (-1.0 to 1.0)
- Most active feedback source
- Average urgency score (1-5)
- Week-over-week or period-over-period change indicators (↑↓)
- Feedback volume trend (is it increasing or decreasing?)

**Metrics to Calculate:**
```
total_count = COUNT(*) WHERE created_at > period_start
avg_sentiment = AVG(sentiment_score) WHERE created_at > period_start
sentiment_distribution = GROUP BY sentiment_label, COUNT(*)
most_active_source = GROUP BY source, ORDER BY COUNT(*) DESC LIMIT 1
avg_urgency = AVG(urgency) WHERE created_at > period_start
volume_change = (current_period_count - previous_period_count) / previous_period_count * 100
```

**Display Format:**
- Large number cards with labels
- Percentage change badges (green for improvement, red for decline)
- Sparkline or mini-chart for volume trend

---

### Feature 3: Sentiment Analysis & Trends

**Purpose:** Track how customer sentiment changes over time and across platforms

**Functional Requirements:**
- Line chart showing sentiment trend over time (daily granularity)
- Three time period views: past week, past month, past 3 months
- Per-platform sentiment comparison (grouped bar chart or multi-line chart)
- Sentiment shift alerts when significant changes occur
- Overall sentiment gauge/indicator

**Sentiment Scoring:**
- Score range: -1.0 (very negative) to +1.0 (very positive)
- Labels: "negative" (< -0.3), "neutral" (-0.3 to 0.3), "positive" (> 0.3)
- Computed by Workers AI on feedback ingestion

**Trend Data Structure:**
```javascript
{
  period: "week" | "month" | "quarter",
  data: [
    { date: "2024-01-15", avg_sentiment: 0.45, count: 23 },
    { date: "2024-01-16", avg_sentiment: 0.32, count: 18 },
    // ...
  ],
  by_source: {
    discord: [{ date: "...", avg_sentiment: 0.5 }, ...],
    github: [{ date: "...", avg_sentiment: -0.2 }, ...],
    // ...
  }
}
```

**Alerts Logic:**
- Alert when weekly sentiment drops by more than 20%
- Alert when a single platform sentiment diverges significantly from average

---

### Feature 4: AI-Powered Theme Insights

**Purpose:** Use LLM to identify patterns, root causes, and actionable recommendations

**Functional Requirements:**
- Identify top 3-5 recurring themes from recent feedback
- For each theme provide:
  - Theme name/title
  - Frequency (how many feedback items mention this)
  - Overall sentiment for this theme
  - Root cause analysis (why is this happening?)
  - Recommended solution (what should product team do?)
  - Urgency score (1-5 based on frequency + sentiment + business impact)
  - Business value statement (impact if solved)
- Executive summary (2-3 sentences)
- Positive highlights (what's going well)
- Critical alerts (issues needing immediate attention)

**AI Prompt Template:**
```
You are a product analytics expert. Analyze this customer feedback and provide actionable insights.

FEEDBACK DATA:
[List of feedback entries with source and sentiment]

Analyze and respond in this exact JSON format:
{
  "summary": "<2-3 sentence executive summary>",
  "top_themes": [
    {
      "name": "<theme name>",
      "frequency": <number of mentions>,
      "sentiment": "<mostly positive|mixed|mostly negative>",
      "root_cause": "<1-2 sentences explaining why this is happening>",
      "solution": "<specific recommended action>",
      "urgency": <1-5>,
      "business_value": "<impact statement if solved>"
    }
  ],
  "alerts": ["<critical issues needing immediate attention>"],
  "positive_highlights": ["<things customers appreciate>"]
}
```

**Caching Strategy:**
- Cache insights by period (day/week/month)
- Invalidate when new feedback is processed
- Show "generated at" timestamp
- Allow manual refresh

---

## Cloudflare Products & Configuration

### Product 1: Workers (Required)

**Purpose:** Host the web application, serve API endpoints, serve static frontend

**Configuration in wrangler.jsonc:**
```toml
name = "feedback-aggregator"
main = "src/index.ts"
compatibility_date = "2024-01-01"
compatibility_flags = ["nodejs_compat"]

[assets]
directory = "./public"
```

**Key Implementation Notes:**
- Use Hono.js for routing (lightweight, Workers-optimized)
- Serve static HTML/CSS/JS from /public directory
- All API routes under /api/*
- Handle CORS for local development

---

### Product 2: D1 Database

**Purpose:** Store feedback entries and computed insights

**Configuration in wrangler.toml:**
```toml
[[d1_databases]]
binding = "DB"
database_name = "build-challenge"  -- Database is already created and added to bindings
database_id = "<your-database-id>"
```

**Creating the database:**
```bash
npx wrangler d1 create feedback-db
# Copy the database_id to wrangler.toml
```

**Schema (schema.sql):**
```sql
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
```

**Applying schema:**
```bash
npx wrangler d1 execute feedback-db --local --file=./schema.sql
npx wrangler d1 execute feedback-db --remote --file=./schema.sql
```

**Key D1 Usage Patterns:**
```typescript
// Prepared statements (always use for user input)
const stmt = env.DB.prepare(
  'SELECT * FROM feedback WHERE source = ? AND created_at > ?'
).bind(source, startDate);
const results = await stmt.all();

// Batch operations
const batch = [
  env.DB.prepare('INSERT INTO feedback VALUES (?, ?, ?)').bind(...),
  env.DB.prepare('INSERT INTO feedback VALUES (?, ?, ?)').bind(...),
];
await env.DB.batch(batch);

// Aggregations
const stats = await env.DB.prepare(`
  SELECT 
    COUNT(*) as total,
    AVG(sentiment_score) as avg_sentiment,
    source
  FROM feedback 
  WHERE created_at > ?
  GROUP BY source
`).bind(startDate).all();
```

---

### Product 3: Workers AI

**Purpose:** Analyze sentiment and generate theme insights

**Configuration in wrangler.toml:**
```toml
[ai]
binding = "AI"
```

**Available Models:**
- `@cf/meta/llama-3-8b-instruct` - Best for analysis and insights (use this)
- `@cf/meta/llama-2-7b-chat-fp16` - Alternative option

**Usage Patterns:**

```typescript
// Basic completion
const response = await env.AI.run('@cf/meta/llama-3-8b-instruct', {
  prompt: 'Your prompt here',
  max_tokens: 500,
  temperature: 0.3  // Lower = more consistent
});
// response.response contains the text output

// For JSON responses, parse carefully
const aiResponse = await env.AI.run('@cf/meta/llama-3-8b-instruct', {
  prompt: `Return ONLY valid JSON, no other text:\n${prompt}`,
  max_tokens: 1000
});

// Clean and parse response
let jsonStr = aiResponse.response.trim();
// Remove markdown code blocks if present
jsonStr = jsonStr.replace(/```json\n?/g, '').replace(/```\n?/g, '');
const parsed = JSON.parse(jsonStr);
```

**Prompt Engineering Tips:**
- Be explicit about output format (especially for JSON)
- Include "Return ONLY JSON" to prevent preamble text
- Provide examples in the prompt for consistent structure
- Keep prompts focused on one task at a time
- Use temperature 0.2-0.4 for analysis tasks

---

### Product 4: Workflows

**Purpose:** Orchestrate multi-step feedback processing with automatic retries

**Configuration in wrangler.toml:**
```toml
[[workflows]]
name = "process-feedback-workflow"
binding = "PROCESS_FEEDBACK_WORKFLOW"
class_name = "ProcessFeedbackWorkflow"

[[workflows]]
name = "generate-insights-workflow"
binding = "GENERATE_INSIGHTS_WORKFLOW"
class_name = "GenerateInsightsWorkflow"
```

**Workflow Class Structure:**
```typescript
import { WorkflowEntrypoint, WorkflowStep, WorkflowEvent } from 'cloudflare:workers';

interface Env {
  DB: D1Database;
  AI: Ai;
  PROCESS_FEEDBACK_WORKFLOW: Workflow;
  GENERATE_INSIGHTS_WORKFLOW: Workflow;
}

export class ProcessFeedbackWorkflow extends WorkflowEntrypoint<Env, FeedbackInput> {
  async run(event: WorkflowEvent<FeedbackInput>, step: WorkflowStep) {
    // Step 1
    const result1 = await step.do('step-name', async () => {
      // This code has automatic retry on failure
      return someResult;
    });
    
    // Step 2 uses result from Step 1
    const result2 = await step.do('another-step', async () => {
      return processResult(result1);
    });
    
    return finalResult;
  }
}
```

**Triggering Workflows:**
```typescript
// Create a new workflow instance
const instance = await env.PROCESS_FEEDBACK_WORKFLOW.create({
  params: { /* input data */ }
});

// Get instance status
const status = await instance.status();
// Returns: { status: 'running' | 'complete' | 'error', output?: any }

// Get instance by ID later
const existingInstance = await env.PROCESS_FEEDBACK_WORKFLOW.get(instanceId);
```

---

## Data Models

### TypeScript Interfaces

```typescript
// Feedback entry
interface Feedback {
  id: string;
  source: 'discord' | 'github' | 'twitter' | 'support' | 'email' | 'forum';
  content: string;
  sentiment_score: number;      // -1.0 to 1.0
  sentiment_label: 'positive' | 'neutral' | 'negative';
  themes: string[];             // JSON array stored as TEXT
  urgency: number;              // 1-5
  created_at: string;           // ISO timestamp
  processed_at: string | null;  // ISO timestamp
  metadata: Record<string, any>; // JSON object stored as TEXT
}

// Computed insights
interface Insights {
  id: string;                   // e.g., "week-2024-01-15"
  period: 'day' | 'week' | 'month' | 'quarter';
  generated_at: string;
  summary: string;
  top_themes: ThemeInsight[];
  alerts: string[];
  positive_highlights: string[];
  feedback_count: number;
}

interface ThemeInsight {
  name: string;
  frequency: number;
  sentiment: 'mostly positive' | 'mixed' | 'mostly negative';
  root_cause: string;
  solution: string;
  urgency: number;
  business_value: string;
}

// API response types
interface StatsResponse {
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

interface TrendResponse {
  period: string;
  data: Array<{
    date: string;
    avg_sentiment: number;
    count: number;
  }>;
  by_source: Record<string, Array<{
    date: string;
    avg_sentiment: number;
    count: number;
  }>>;
}
```

---

## API Endpoints

### GET /api/feedback

List feedback with filtering and pagination.

**Query Parameters:**
- `source` (optional): Filter by source platform
- `sentiment` (optional): Filter by sentiment label
- `period` (optional): 'week' | 'month' | 'quarter' (default: 'week')
- `page` (optional): Page number (default: 1)
- `limit` (optional): Items per page (default: 20, max: 100)
- `search` (optional): Keyword search in content

**Response:**
```json
{
  "data": [
    {
      "id": "fb_123",
      "source": "discord",
      "content": "Love the new feature!",
      "sentiment_score": 0.8,
      "sentiment_label": "positive",
      "themes": ["feature", "ux"],
      "urgency": 2,
      "created_at": "2024-01-15T10:30:00Z"
    }
  ],
  "pagination": {
    "page": 1,
    "limit": 20,
    "total": 247,
    "total_pages": 13
  }
}
```

---

### POST /api/feedback

Add new feedback (triggers processing workflow).

**Request Body:**
```json
{
  "source": "discord",
  "content": "The API keeps timing out when I try to upload large files",
  "metadata": {
    "author": "user123",
    "channel": "#support"
  }
}
```

**Response:**
```json
{
  "status": "processing",
  "feedback_id": "fb_456",
  "workflow_id": "wf_789"
}
```

---

### GET /api/stats

Get aggregated statistics.

**Query Parameters:**
- `period` (optional): 'week' | 'month' | 'quarter' (default: 'week')

**Response:**
```json
{
  "total_count": 247,
  "avg_sentiment": 0.23,
  "sentiment_distribution": {
    "positive": 45,
    "neutral": 32,
    "negative": 23
  },
  "most_active_source": "discord",
  "avg_urgency": 2.8,
  "volume_change_percent": 12.5,
  "period": "week"
}
```

---

### GET /api/sentiment/trends

Get sentiment trends over time.

**Query Parameters:**
- `period`: 'week' | 'month' | 'quarter'

**Response:**
```json
{
  "period": "week",
  "data": [
    { "date": "2024-01-09", "avg_sentiment": 0.35, "count": 28 },
    { "date": "2024-01-10", "avg_sentiment": 0.42, "count": 31 }
  ],
  "by_source": {
    "discord": [
      { "date": "2024-01-09", "avg_sentiment": 0.5, "count": 12 }
    ],
    "github": [
      { "date": "2024-01-09", "avg_sentiment": -0.1, "count": 8 }
    ]
  }
}
```

---

### GET /api/insights

Get AI-generated theme insights.

**Query Parameters:**
- `period`: 'week' | 'month' | 'quarter'
- `refresh` (optional): 'true' to force regeneration

**Response:**
```json
{
  "id": "week-2024-01-15",
  "period": "week",
  "generated_at": "2024-01-15T08:00:00Z",
  "summary": "Customer sentiment improved this week, driven by positive response to the new dashboard. API performance remains the top concern.",
  "top_themes": [
    {
      "name": "API Performance",
      "frequency": 34,
      "sentiment": "mostly negative",
      "root_cause": "Large payload handling causes timeouts",
      "solution": "Implement chunked uploads and add progress indicators",
      "urgency": 4,
      "business_value": "Could reduce support tickets by 30%"
    }
  ],
  "alerts": ["Multiple reports of production outages from enterprise customers"],
  "positive_highlights": ["New dashboard receiving positive feedback", "Onboarding flow improvements appreciated"]
}
```

---

### POST /api/insights/generate

Trigger insight generation workflow.

**Request Body:**
```json
{
  "period": "week"
}
```

**Response:**
```json
{
  "status": "generating",
  "workflow_id": "wf_abc123"
}
```

---

### GET /api/workflow/:id

Check workflow status.

**Response:**
```json
{
  "id": "wf_abc123",
  "status": "complete",
  "output": { /* workflow result */ }
}
```

---

### POST /api/seed

Seed database with mock data (for demo purposes).

**Request Body:**
```json
{
  "count": 200,
  "clear_existing": true
}
```

**Response:**
```json
{
  "status": "success",
  "seeded_count": 200
}
```

---

## Workflows Implementation

### Workflow 1: ProcessFeedbackWorkflow

Processes new feedback through AI analysis pipeline.

**Input:**
```typescript
interface ProcessFeedbackInput {
  id: string;
  source: string;
  content: string;
  created_at: string;
  metadata?: Record<string, any>;
}
```

**Steps:**

1. **analyze-sentiment**: Call Workers AI to determine sentiment score and label
2. **extract-themes**: Call Workers AI to identify 1-3 themes
3. **calculate-urgency**: Call Workers AI to rate urgency 1-5
4. **store-feedback**: Insert complete feedback record into D1

**Implementation:**
```typescript
export class ProcessFeedbackWorkflow extends WorkflowEntrypoint<Env, ProcessFeedbackInput> {
  async run(event: WorkflowEvent<ProcessFeedbackInput>, step: WorkflowStep) {
    const { id, source, content, created_at, metadata = {} } = event.payload;

    // Step 1: Sentiment Analysis
    const sentiment = await step.do('analyze-sentiment', async () => {
      const response = await this.env.AI.run('@cf/meta/llama-3-8b-instruct', {
        prompt: `Analyze the sentiment of this customer feedback.
Return ONLY a JSON object with this exact format:
{"score": <number from -1.0 to 1.0>, "label": "<positive|neutral|negative>"}

Feedback: "${content.substring(0, 500)}"`,
        max_tokens: 50,
        temperature: 0.2
      });
      
      try {
        const clean = response.response.replace(/```json\n?|```\n?/g, '').trim();
        return JSON.parse(clean);
      } catch {
        // Default fallback
        return { score: 0, label: 'neutral' };
      }
    });

    // Step 2: Theme Extraction
    const themes = await step.do('extract-themes', async () => {
      const response = await this.env.AI.run('@cf/meta/llama-3-8b-instruct', {
        prompt: `Extract 1-3 main themes from this customer feedback.
Return ONLY a JSON array of short theme strings.
Example: ["performance", "pricing", "documentation"]

Feedback: "${content.substring(0, 500)}"`,
        max_tokens: 50,
        temperature: 0.3
      });
      
      try {
        const clean = response.response.replace(/```json\n?|```\n?/g, '').trim();
        return JSON.parse(clean);
      } catch {
        return ['general'];
      }
    });

    // Step 3: Urgency Calculation
    const urgency = await step.do('calculate-urgency', async () => {
      const response = await this.env.AI.run('@cf/meta/llama-3-8b-instruct', {
        prompt: `Rate the urgency of this customer feedback from 1 to 5.
1 = Low (general feedback, suggestions)
3 = Medium (noticeable issues, feature requests)
5 = Critical (production down, security issue, customer threatening to leave)

Consider: sentiment, mentions of leaving/churn, production impact, security.

Return ONLY a single number from 1 to 5.

Feedback: "${content.substring(0, 500)}"`,
        max_tokens: 5,
        temperature: 0.2
      });
      
      const num = parseInt(response.response.trim());
      return (num >= 1 && num <= 5) ? num : 3;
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
      status: 'processed'
    };
  }
}
```

---

### Workflow 2: GenerateInsightsWorkflow

Generates comprehensive AI insights from recent feedback.

**Input:**
```typescript
interface GenerateInsightsInput {
  period: 'day' | 'week' | 'month' | 'quarter';
}
```

**Steps:**

1. **fetch-feedback**: Query D1 for recent feedback
2. **generate-insights**: Call Workers AI with aggregated feedback
3. **store-insights**: Save insights to D1

**Implementation:**
```typescript
export class GenerateInsightsWorkflow extends WorkflowEntrypoint<Env, GenerateInsightsInput> {
  async run(event: WorkflowEvent<GenerateInsightsInput>, step: WorkflowStep) {
    const { period } = event.payload;
    
    const periodDays: Record<string, number> = {
      day: 1,
      week: 7,
      month: 30,
      quarter: 90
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
      `).bind(cutoffDate).all();
      
      return result.results;
    });

    if (!feedbackData || feedbackData.length === 0) {
      return {
        status: 'no_data',
        period,
        message: 'No feedback found for this period'
      };
    }

    // Step 2: Generate AI insights
    const insights = await step.do('generate-insights', async () => {
      const feedbackSummary = feedbackData.map((f: any) => 
        `[${f.source}][${f.sentiment_label}][urgency:${f.urgency}] ${f.content.substring(0, 200)}`
      ).join('\n');

      const response = await this.env.AI.run('@cf/meta/llama-3-8b-instruct', {
        prompt: `You are a product analytics expert. Analyze this customer feedback from the past ${period} and provide actionable insights.

FEEDBACK DATA (${feedbackData.length} entries):
${feedbackSummary}

Respond with ONLY this JSON structure (no other text):
{
  "summary": "<2-3 sentence executive summary of overall feedback trends>",
  "top_themes": [
    {
      "name": "<short theme name>",
      "frequency": <estimated count>,
      "sentiment": "<mostly positive|mixed|mostly negative>",
      "root_cause": "<1-2 sentences explaining why this issue exists>",
      "solution": "<specific actionable recommendation>",
      "urgency": <1-5>,
      "business_value": "<1 sentence impact statement>"
    }
  ],
  "alerts": ["<critical issues needing immediate attention>"],
  "positive_highlights": ["<things going well>"]
}

Include 3-5 themes. Be specific and actionable.`,
        max_tokens: 1500,
        temperature: 0.4
      });

      try {
        const clean = response.response.replace(/```json\n?|```\n?/g, '').trim();
        return JSON.parse(clean);
      } catch (e) {
        return {
          summary: 'Unable to generate insights. Please try again.',
          top_themes: [],
          alerts: [],
          positive_highlights: []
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
        JSON.stringify(insights.alerts || []),
        JSON.stringify(insights.positive_highlights || []),
        feedbackData.length
      ).run();
    });

    return {
      id: insightId,
      period,
      generated_at: new Date().toISOString(),
      feedback_count: feedbackData.length,
      ...insights
    };
  }
}
```

---

## Frontend Dashboard

### Technology Stack

- **HTML5** with semantic markup
- **Vanilla JavaScript** (no framework needed for simplicity)
- **CSS3** with CSS variables for theming
- **Chart.js** via CDN for visualizations

### File Structure

```
public/
├── index.html          # Main dashboard page
├── styles.css          # All styles
└── app.js              # JavaScript application logic
```

### Dashboard Layout (HTML Structure)

```html
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Feedback Aggregator</title>
  <link rel="stylesheet" href="/styles.css">
  <script src="https://cdn.jsdelivr.net/npm/chart.js"></script>
</head>
<body>
  <div class="dashboard">
    <!-- Header -->
    <header class="header">
      <h1>📊 Feedback Aggregator</h1>
      <div class="controls">
        <select id="period-select">
          <option value="week">Past Week</option>
          <option value="month">Past Month</option>
          <option value="quarter">Past 3 Months</option>
        </select>
        <button id="refresh-btn">🔄 Refresh</button>
      </div>
    </header>

    <!-- Stats Cards Row -->
    <section class="stats-grid">
      <div class="stat-card">
        <span class="stat-value" id="total-feedback">--</span>
        <span class="stat-label">Total Feedback</span>
        <span class="stat-change" id="volume-change"></span>
      </div>
      <div class="stat-card">
        <span class="stat-value" id="avg-sentiment">--</span>
        <span class="stat-label">Avg Sentiment</span>
      </div>
      <div class="stat-card">
        <span class="stat-value" id="positive-percent">--</span>
        <span class="stat-label">Positive</span>
      </div>
      <div class="stat-card">
        <span class="stat-value" id="avg-urgency">--</span>
        <span class="stat-label">Avg Urgency</span>
      </div>
    </section>

    <!-- Charts Row -->
    <section class="charts-grid">
      <div class="chart-card">
        <h3>Sentiment Trend</h3>
        <canvas id="sentiment-chart"></canvas>
      </div>
      <div class="chart-card">
        <h3>Feedback by Source</h3>
        <canvas id="source-chart"></canvas>
      </div>
    </section>

    <!-- AI Insights Section -->
    <section class="insights-section">
      <div class="section-header">
        <h2>🤖 AI Insights</h2>
        <button id="generate-insights-btn">Generate New Insights</button>
      </div>
      <div id="insights-container">
        <p class="loading">Loading insights...</p>
      </div>
    </section>

    <!-- Recent Feedback Table -->
    <section class="feedback-section">
      <div class="section-header">
        <h2>Recent Feedback</h2>
        <div class="filters">
          <select id="source-filter">
            <option value="">All Sources</option>
            <option value="discord">Discord</option>
            <option value="github">GitHub</option>
            <option value="twitter">Twitter</option>
            <option value="support">Support</option>
            <option value="email">Email</option>
            <option value="forum">Forum</option>
          </select>
          <select id="sentiment-filter">
            <option value="">All Sentiment</option>
            <option value="positive">Positive</option>
            <option value="neutral">Neutral</option>
            <option value="negative">Negative</option>
          </select>
        </div>
      </div>
      <div id="feedback-table-container">
        <table class="feedback-table">
          <thead>
            <tr>
              <th>Source</th>
              <th>Feedback</th>
              <th>Sentiment</th>
              <th>Urgency</th>
              <th>Date</th>
            </tr>
          </thead>
          <tbody id="feedback-tbody">
          </tbody>
        </table>
      </div>
      <div class="pagination" id="pagination"></div>
    </section>
  </div>

  <script src="/app.js"></script>
</body>
</html>
```

### Key JavaScript Functions (app.js)

```javascript
// API base URL
const API_BASE = '';

// State
let currentPeriod = 'week';
let currentPage = 1;
let sentimentChart = null;
let sourceChart = null;

// Initialize dashboard
document.addEventListener('DOMContentLoaded', () => {
  loadDashboard();
  setupEventListeners();
});

function setupEventListeners() {
  document.getElementById('period-select').addEventListener('change', (e) => {
    currentPeriod = e.target.value;
    loadDashboard();
  });
  
  document.getElementById('refresh-btn').addEventListener('click', loadDashboard);
  document.getElementById('generate-insights-btn').addEventListener('click', generateInsights);
  document.getElementById('source-filter').addEventListener('change', () => loadFeedback());
  document.getElementById('sentiment-filter').addEventListener('change', () => loadFeedback());
}

async function loadDashboard() {
  await Promise.all([
    loadStats(),
    loadTrends(),
    loadInsights(),
    loadFeedback()
  ]);
}

async function loadStats() {
  const res = await fetch(`${API_BASE}/api/stats?period=${currentPeriod}`);
  const stats = await res.json();
  
  document.getElementById('total-feedback').textContent = stats.total_count;
  document.getElementById('avg-sentiment').textContent = stats.avg_sentiment.toFixed(2);
  document.getElementById('positive-percent').textContent = `${stats.sentiment_distribution.positive}%`;
  document.getElementById('avg-urgency').textContent = stats.avg_urgency.toFixed(1);
  
  const changeEl = document.getElementById('volume-change');
  const change = stats.volume_change_percent;
  changeEl.textContent = `${change >= 0 ? '↑' : '↓'} ${Math.abs(change).toFixed(1)}%`;
  changeEl.className = `stat-change ${change >= 0 ? 'positive' : 'negative'}`;
}

async function loadTrends() {
  const res = await fetch(`${API_BASE}/api/sentiment/trends?period=${currentPeriod}`);
  const trends = await res.json();
  
  renderSentimentChart(trends);
  renderSourceChart(trends);
}

async function loadInsights() {
  const container = document.getElementById('insights-container');
  container.innerHTML = '<p class="loading">Loading insights...</p>';
  
  const res = await fetch(`${API_BASE}/api/insights?period=${currentPeriod}`);
  const insights = await res.json();
  
  renderInsights(insights);
}

async function loadFeedback() {
  const source = document.getElementById('source-filter').value;
  const sentiment = document.getElementById('sentiment-filter').value;
  
  let url = `${API_BASE}/api/feedback?period=${currentPeriod}&page=${currentPage}`;
  if (source) url += `&source=${source}`;
  if (sentiment) url += `&sentiment=${sentiment}`;
  
  const res = await fetch(url);
  const data = await res.json();
  
  renderFeedbackTable(data.data);
  renderPagination(data.pagination);
}

async function generateInsights() {
  const btn = document.getElementById('generate-insights-btn');
  btn.disabled = true;
  btn.textContent = 'Generating...';
  
  await fetch(`${API_BASE}/api/insights/generate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ period: currentPeriod })
  });
  
  // Poll for completion or just reload after delay
  setTimeout(async () => {
    await loadInsights();
    btn.disabled = false;
    btn.textContent = 'Generate New Insights';
  }, 5000);
}

// Chart rendering functions...
function renderSentimentChart(trends) {
  const ctx = document.getElementById('sentiment-chart').getContext('2d');
  
  if (sentimentChart) sentimentChart.destroy();
  
  sentimentChart = new Chart(ctx, {
    type: 'line',
    data: {
      labels: trends.data.map(d => d.date),
      datasets: [{
        label: 'Average Sentiment',
        data: trends.data.map(d => d.avg_sentiment),
        borderColor: '#3b82f6',
        tension: 0.3,
        fill: false
      }]
    },
    options: {
      responsive: true,
      scales: {
        y: { min: -1, max: 1 }
      }
    }
  });
}

// Additional rendering functions for source chart, insights, feedback table, pagination...
```

---

## Development Plan

### Prerequisites Completed
- [x] Cloudflare Worker project created
- [x] D1 database binding configured

### Step 1: Database Setup (15 minutes)

**Tasks:**
1. Create schema.sql file with tables and indexes
2. Apply schema to local D1: `npx wrangler d1 execute feedback-db --local --file=./schema.sql`
3. Apply schema to remote D1: `npx wrangler d1 execute feedback-db --remote --file=./schema.sql`
4. Verify tables created: `npx wrangler d1 execute feedback-db --local --command="SELECT name FROM sqlite_master WHERE type='table'"`

**Files to create:**
- `schema.sql`

---

### Step 2: Project Structure & Dependencies (10 minutes)

**Tasks:**
1. Install Hono for routing: `npm install hono`
2. Create folder structure:
   ```
   src/
   ├── index.ts           # Main entry point
   ├── routes/
   │   └── api.ts         # API route handlers
   ├── services/
   │   ├── feedback.ts    # Feedback database operations
   │   ├── stats.ts       # Statistics calculations
   │   └── insights.ts    # Insights operations
   ├── workflows/
   │   ├── process-feedback.ts
   │   └── generate-insights.ts
   └── types.ts           # TypeScript interfaces
   public/
   ├── index.html
   ├── styles.css
   └── app.js
   ```

3. Update wrangler.toml with all bindings

**Files to create:**
- `src/types.ts`
- Update `wrangler.toml`

---

### Step 3: Configure Cloudflare Bindings (10 minutes)

**Tasks:**
1. Add Workers AI binding to wrangler.toml
2. Add Workflows bindings to wrangler.toml
3. Define TypeScript Env interface

**wrangler.toml additions:**
```toml
[ai]
binding = "AI"

[[workflows]]
name = "process-feedback-workflow"
binding = "PROCESS_FEEDBACK_WORKFLOW"
class_name = "ProcessFeedbackWorkflow"

[[workflows]]
name = "generate-insights-workflow"
binding = "GENERATE_INSIGHTS_WORKFLOW"
class_name = "GenerateInsightsWorkflow"
```

---

### Step 4: Implement Core Services (30 minutes)

**Tasks:**
1. Create `src/services/feedback.ts`:
   - `listFeedback(db, filters)` - Query with filtering/pagination
   - `getFeedbackById(db, id)` - Single feedback lookup
   - `insertFeedback(db, feedback)` - Direct insert (for seeding)

2. Create `src/services/stats.ts`:
   - `getStats(db, period)` - Aggregated statistics
   - `getSentimentTrends(db, period)` - Time-series data
   - `getSourceDistribution(db, period)` - Per-source breakdown

3. Create `src/services/insights.ts`:
   - `getLatestInsights(db, period)` - Fetch cached insights
   - `saveInsights(db, insights)` - Store insights

**Key implementation patterns:**
```typescript
// Example: stats.ts
export async function getStats(db: D1Database, period: string) {
  const days = { week: 7, month: 30, quarter: 90 }[period] || 7;
  const cutoff = new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString();
  
  const [totals, distribution, topSource] = await Promise.all([
    db.prepare(`
      SELECT COUNT(*) as total, AVG(sentiment_score) as avg_sentiment, AVG(urgency) as avg_urgency
      FROM feedback WHERE created_at > ?
    `).bind(cutoff).first(),
    
    db.prepare(`
      SELECT sentiment_label, COUNT(*) as count
      FROM feedback WHERE created_at > ?
      GROUP BY sentiment_label
    `).bind(cutoff).all(),
    
    db.prepare(`
      SELECT source, COUNT(*) as count
      FROM feedback WHERE created_at > ?
      GROUP BY source ORDER BY count DESC LIMIT 1
    `).bind(cutoff).first()
  ]);
  
  // Calculate distribution percentages...
  return { total_count, avg_sentiment, sentiment_distribution, most_active_source, avg_urgency };
}
```

---

### Step 5: Implement Workflows (30 minutes)

**Tasks:**
1. Create `src/workflows/process-feedback.ts`:
   - Implement ProcessFeedbackWorkflow class
   - 4 steps: sentiment, themes, urgency, store

2. Create `src/workflows/generate-insights.ts`:
   - Implement GenerateInsightsWorkflow class
   - 3 steps: fetch, analyze, store

3. Export workflow classes from `src/index.ts`

**Critical: Export workflows correctly:**
```typescript
// src/index.ts
export { ProcessFeedbackWorkflow } from './workflows/process-feedback';
export { GenerateInsightsWorkflow } from './workflows/generate-insights';

export default {
  async fetch(request: Request, env: Env) {
    // ... route handling
  }
};
```

---

### Step 6: Implement API Routes (30 minutes)

**Tasks:**
1. Create `src/routes/api.ts` with Hono router
2. Implement all endpoints:
   - GET /api/feedback
   - POST /api/feedback
   - GET /api/stats
   - GET /api/sentiment/trends
   - GET /api/insights
   - POST /api/insights/generate
   - POST /api/seed

3. Wire routes in `src/index.ts`

**Example route implementation:**
```typescript
// src/routes/api.ts
import { Hono } from 'hono';
import { getStats } from '../services/stats';
import { listFeedback } from '../services/feedback';

const api = new Hono<{ Bindings: Env }>();

api.get('/stats', async (c) => {
  const period = c.req.query('period') || 'week';
  const stats = await getStats(c.env.DB, period);
  return c.json(stats);
});

api.get('/feedback', async (c) => {
  const filters = {
    source: c.req.query('source'),
    sentiment: c.req.query('sentiment'),
    period: c.req.query('period') || 'week',
    page: parseInt(c.req.query('page') || '1'),
    limit: parseInt(c.req.query('limit') || '20')
  };
  const result = await listFeedback(c.env.DB, filters);
  return c.json(result);
});

api.post('/feedback', async (c) => {
  const body = await c.req.json();
  const id = crypto.randomUUID();
  
  const instance = await c.env.PROCESS_FEEDBACK_WORKFLOW.create({
    params: {
      id,
      source: body.source,
      content: body.content,
      created_at: new Date().toISOString(),
      metadata: body.metadata || {}
    }
  });
  
  return c.json({ status: 'processing', feedback_id: id, workflow_id: instance.id });
});

export default api;
```

---

### Step 7: Create Mock Data Seeder (15 minutes)

**Tasks:**
1. Create seed endpoint that generates realistic mock data
2. Include variety: different sources, sentiments, timestamps spread over 3 months
3. Process through workflow OR insert directly with pre-computed values

**Mock data examples:**
```typescript
const mockFeedbackTemplates = [
  // Discord - casual
  { source: 'discord', content: "loving the new dark mode! 🔥", sentiment_score: 0.8, sentiment_label: 'positive', themes: ['ui', 'feature'], urgency: 1 },
  { source: 'discord', content: "anyone else having issues with the API? keeps timing out", sentiment_score: -0.4, sentiment_label: 'negative', themes: ['api', 'performance'], urgency: 3 },
  
  // GitHub - technical
  { source: 'github', content: "Bug: POST /api/upload returns 500 when file > 10MB. Expected: 413 with size limit error", sentiment_score: -0.3, sentiment_label: 'negative', themes: ['api', 'bug'], urgency: 4 },
  { source: 'github', content: "Feature request: Add webhook support for real-time notifications", sentiment_score: 0.2, sentiment_label: 'neutral', themes: ['feature', 'api'], urgency: 2 },
  
  // Twitter - brief
  { source: 'twitter', content: "@product your new update is 🔥🔥🔥", sentiment_score: 0.9, sentiment_label: 'positive', themes: ['general'], urgency: 1 },
  { source: 'twitter', content: "Third outage this month @product. Seriously considering alternatives.", sentiment_score: -0.8, sentiment_label: 'negative', themes: ['reliability', 'churn'], urgency: 5 },
  
  // Support - detailed
  { source: 'support', content: "We've been waiting 5 days for a response on ticket #4521. This is blocking our production deployment.", sentiment_score: -0.7, sentiment_label: 'negative', themes: ['support', 'urgent'], urgency: 5 },
  
  // Email - formal
  { source: 'email', content: "Thank you for implementing our feature request. Our team's productivity has improved significantly since the update.", sentiment_score: 0.7, sentiment_label: 'positive', themes: ['feature', 'satisfaction'], urgency: 1 },
  
  // Forum - mixed
  { source: 'forum', content: "The documentation for the new API is pretty sparse. Had to figure out most of it through trial and error.", sentiment_score: -0.3, sentiment_label: 'negative', themes: ['documentation', 'api'], urgency: 3 },
];
```

---

### Step 8: Build Frontend Dashboard (30 minutes)

**Tasks:**
1. Create `public/index.html` with complete structure
2. Create `public/styles.css` with responsive design
3. Create `public/app.js` with all functionality:
   - API fetching functions
   - Chart.js visualizations
   - Dynamic content rendering
   - Event handlers

**CSS considerations:**
- Use CSS Grid for layout
- CSS variables for colors/theming
- Mobile-responsive breakpoints
- Loading states and animations

---

### Step 9: Local Testing (15 minutes)

**Tasks:**
1. Run local development: `npx wrangler dev`
2. Seed test data: POST to /api/seed
3. Test all endpoints manually
4. Verify charts render correctly
5. Test workflow execution
6. Fix any bugs

**Testing checklist:**
- [ ] Stats endpoint returns correct calculations
- [ ] Trends endpoint returns time-series data
- [ ] Feedback list with filters works
- [ ] Adding feedback triggers workflow
- [ ] Insights generation completes
- [ ] Charts display properly
- [ ] Mobile view works

---

### Step 10: Deploy & Final Testing (10 minutes)

**Tasks:**
1. Apply schema to remote D1 (if not done)
2. Deploy: `npx wrangler deploy`
3. Seed production data: POST to /api/seed
4. Verify all features work in production
5. Note the deployed URL for submission

**Deployment commands:**
```bash
# Deploy
npx wrangler deploy

# Check logs
npx wrangler tail

# Execute D1 commands on remote
npx wrangler d1 execute feedback-db --remote --command="SELECT COUNT(*) FROM feedback"
```

---

## Mock Data Strategy

### Distribution Goals

Generate **200 feedback entries** with this distribution:

**By Source:**
- Discord: 30% (60 entries)
- GitHub: 20% (40 entries)
- Twitter: 15% (30 entries)
- Support: 15% (30 entries)
- Email: 10% (20 entries)
- Forum: 10% (20 entries)

**By Sentiment:**
- Positive: 40%
- Neutral: 25%
- Negative: 35%

**By Time:**
- Past week: 30%
- Past month (excluding week): 40%
- Past 3 months (excluding month): 30%

### Generating Random Timestamps

```typescript
function randomDate(daysAgo: number): string {
  const now = Date.now();
  const past = now - (Math.random() * daysAgo * 24 * 60 * 60 * 1000);
  return new Date(past).toISOString();
}

// Usage for seeding
const timestamp = 
  Math.random() < 0.3 ? randomDate(7) :      // 30% past week
  Math.random() < 0.6 ? randomDate(30) :     // 40% past month
  randomDate(90);                             // 30% past 3 months
```

---

## Quick Reference Commands

```bash
# Development
npx wrangler dev                              # Start local server
npx wrangler d1 execute feedback-db --local   # Query local D1

# Database
npx wrangler d1 create feedback-db            # Create D1 database
npx wrangler d1 execute feedback-db --local --file=./schema.sql
npx wrangler d1 execute feedback-db --remote --file=./schema.sql

# Deployment
npx wrangler deploy                           # Deploy to production
npx wrangler tail                             # View production logs

# Debugging
npx wrangler d1 execute feedback-db --local --command="SELECT * FROM feedback LIMIT 5"
npx wrangler d1 execute feedback-db --remote --command="SELECT COUNT(*) FROM feedback"
```

---

## Troubleshooting Common Issues

### "Workflow class not found"
- Ensure workflow classes are exported from `src/index.ts`
- Class name in wrangler.toml must match exactly

### "D1 database not found"
- Run `npx wrangler d1 create feedback-db` if not created
- Copy database_id to wrangler.toml
- Use `--local` flag for development

### "AI binding not available"
- Ensure `[ai]` section is in wrangler.toml
- Workers AI requires paid plan or free tier quota

### "CORS errors in browser"
- Add CORS headers to API responses
- Or use Hono's cors middleware: `npm install hono` includes it

### "Charts not rendering"
- Verify Chart.js CDN is loaded
- Check canvas element exists before creating chart
- Destroy old chart before creating new one

---

## Success Criteria

Before submission, verify:

1. ✅ App is deployed to `*.workers.dev` URL
2. ✅ Dashboard loads and displays stats
3. ✅ Sentiment trend chart shows data
4. ✅ Source distribution chart works
5. ✅ AI insights section shows themes with root cause/solutions
6. ✅ Feedback table lists entries with filters
7. ✅ Can add new feedback (triggers workflow)
8. ✅ Can generate new insights
9. ✅ Time period selector changes all data views