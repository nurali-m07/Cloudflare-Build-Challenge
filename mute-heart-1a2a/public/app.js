// API base URL
const API_BASE = '';

// State
let currentPeriod = 'week';
let currentPage = 1;
let sentimentChart = null;
let sourceChart = null;

// Source icons/labels
const sourceConfig = {
  discord: { label: 'Discord', color: '#5865F2' },
  github: { label: 'GitHub', color: '#333' },
  twitter: { label: 'Twitter', color: '#1DA1F2' },
  support: { label: 'Support', color: '#FF6B6B' },
  email: { label: 'Email', color: '#4ECDC4' },
  forum: { label: 'Forum', color: '#95A5A6' }
};

// Initialize dashboard
document.addEventListener('DOMContentLoaded', () => {
  loadDashboard();
  setupEventListeners();
});

function setupEventListeners() {
  document.getElementById('period-select').addEventListener('change', (e) => {
    currentPeriod = e.target.value;
    currentPage = 1; // Reset to first page
    loadDashboard();
  });

  document.getElementById('refresh-btn').addEventListener('click', () => {
    loadDashboard();
  });

  document.getElementById('generate-insights-btn').addEventListener('click', () => {
    generateInsights();
  });

  document.getElementById('source-filter').addEventListener('change', () => {
    currentPage = 1; // Reset to first page
    loadFeedback();
  });

  document.getElementById('sentiment-filter').addEventListener('change', () => {
    currentPage = 1; // Reset to first page
    loadFeedback();
  });

  // Add Feedback Modal
  document.getElementById('add-feedback-btn').addEventListener('click', () => {
    openFeedbackModal();
  });

  document.getElementById('modal-close-btn').addEventListener('click', () => {
    closeFeedbackModal();
  });

  document.getElementById('modal-cancel-btn').addEventListener('click', () => {
    closeFeedbackModal();
  });

  document.getElementById('feedback-modal').addEventListener('click', (e) => {
    if (e.target.id === 'feedback-modal') {
      closeFeedbackModal();
    }
  });

  document.getElementById('feedback-form').addEventListener('submit', (e) => {
    e.preventDefault();
    submitFeedback();
  });
}

async function loadDashboard() {
  try {
    await Promise.all([
      loadStats(),
      loadTrends(),
      loadSources(),
      loadInsights(),
      loadFeedback()
    ]);
  } catch (error) {
    console.error('Error loading dashboard:', error);
    showError('Failed to load dashboard data. Please try again.');
  }
}

async function loadStats() {
  try {
    const res = await fetch(`${API_BASE}/api/stats?period=${currentPeriod}`);
    if (!res.ok) throw new Error('Failed to fetch stats');

    const stats = await res.json();

    document.getElementById('total-feedback').textContent = stats.total_count || 0;
    document.getElementById('avg-sentiment').textContent = (stats.avg_sentiment || 0).toFixed(2);
    document.getElementById('positive-percent').textContent = `${stats.sentiment_distribution?.positive || 0}%`;
    document.getElementById('avg-urgency').textContent = (stats.avg_urgency || 0).toFixed(1);

    const changeEl = document.getElementById('volume-change');
    const change = stats.volume_change_percent || 0;
    if (change !== 0) {
      changeEl.textContent = `${change >= 0 ? '↑' : '↓'} ${Math.abs(change).toFixed(1)}%`;
      changeEl.className = `stat-change ${change >= 0 ? 'positive' : 'negative'}`;
    } else {
      changeEl.textContent = '';
    }
  } catch (error) {
    console.error('Error loading stats:', error);
  }
}

async function loadTrends() {
  try {
    const res = await fetch(`${API_BASE}/api/sentiment/trends?period=${currentPeriod}`);
    if (!res.ok) throw new Error('Failed to fetch trends');

    const trends = await res.json();
    renderSentimentChart(trends);
  } catch (error) {
    console.error('Error loading trends:', error);
  }
}

async function loadSources() {
  try {
    const res = await fetch(`${API_BASE}/api/sources?period=${currentPeriod}`);
    if (!res.ok) throw new Error('Failed to fetch sources');

    const sources = await res.json();
    renderSourceChart(sources);
  } catch (error) {
    console.error('Error loading sources:', error);
  }
}

async function loadInsights() {
  const container = document.getElementById('insights-container');
  container.innerHTML = '<div class="loading">Loading insights...</div>';

  try {
    const res = await fetch(`${API_BASE}/api/insights?period=${currentPeriod}`);
    if (!res.ok) throw new Error('Failed to fetch insights');

    const insights = await res.json();
    renderInsights(insights);
  } catch (error) {
    console.error('Error loading insights:', error);
    container.innerHTML = '<div class="error-message">Failed to load insights. Try generating new insights.</div>';
  }
}

async function loadFeedback() {
  const tbody = document.getElementById('feedback-tbody');
  tbody.innerHTML = '<tr><td colspan="5" class="loading-row">Loading feedback...</td></tr>';

  try {
    const source = document.getElementById('source-filter').value;
    const sentiment = document.getElementById('sentiment-filter').value;

    let url = `${API_BASE}/api/feedback?period=${currentPeriod}&page=${currentPage}&limit=20`;
    if (source) url += `&source=${source}`;
    if (sentiment) url += `&sentiment=${sentiment}`;

    const res = await fetch(url);
    if (!res.ok) throw new Error('Failed to fetch feedback');

    const data = await res.json();
    renderFeedbackTable(data.data || []);
    renderPagination(data.pagination);
  } catch (error) {
    console.error('Error loading feedback:', error);
    tbody.innerHTML = '<tr><td colspan="5" class="error-message">Failed to load feedback. Please try again.</td></tr>';
  }
}

async function generateInsights() {
  const btn = document.getElementById('generate-insights-btn');
  btn.disabled = true;
  btn.textContent = 'Generating...';

  const container = document.getElementById('insights-container');
  container.innerHTML = '<div class="loading">Generating insights with AI...</div>';

  try {
    const res = await fetch(`${API_BASE}/api/insights/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ period: currentPeriod })
    });

    if (!res.ok) throw new Error('Failed to generate insights');

    // Wait a bit for the workflow to complete, then reload
    setTimeout(async () => {
      await loadInsights();
      btn.disabled = false;
      btn.textContent = 'Generate New Insights';
    }, 5000);
  } catch (error) {
    console.error('Error generating insights:', error);
    container.innerHTML = '<div class="error-message">Failed to generate insights. Please try again.</div>';
    btn.disabled = false;
    btn.textContent = 'Generate New Insights';
  }
}

function renderSentimentChart(trends) {
  const ctx = document.getElementById('sentiment-chart');
  if (!ctx) return;

  // Destroy existing chart
  if (sentimentChart) {
    sentimentChart.destroy();
  }

  const data = trends.data || [];

  if (data.length === 0) {
    ctx.parentElement.innerHTML = '<div class="empty-state"><p>No trend data available</p></div>';
    return;
  }

  sentimentChart = new Chart(ctx, {
    type: 'line',
    data: {
      labels: data.map(d => formatChartDate(d.date)),
      datasets: [{
        label: 'Average Sentiment',
        data: data.map(d => d.avg_sentiment),
        borderColor: '#3b82f6',
        backgroundColor: 'rgba(59, 130, 246, 0.1)',
        tension: 0.4,
        fill: true,
        pointRadius: 4,
        pointHoverRadius: 6
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: {
          display: false
        },
        tooltip: {
          mode: 'index',
          intersect: false,
          callbacks: {
            label: function(context) {
              return `Sentiment: ${context.parsed.y.toFixed(2)}`;
            }
          }
        }
      },
      scales: {
        y: {
          min: -1,
          max: 1,
          ticks: {
            callback: function(value) {
              return value.toFixed(1);
            }
          },
          grid: {
            color: 'rgba(0, 0, 0, 0.05)'
          }
        },
        x: {
          grid: {
            display: false
          }
        }
      },
      interaction: {
        mode: 'nearest',
        axis: 'x',
        intersect: false
      }
    }
  });
}

function renderSourceChart(sources) {
  const ctx = document.getElementById('source-chart');
  if (!ctx) return;

  // Destroy existing chart
  if (sourceChart) {
    sourceChart.destroy();
  }

  const data = sources.data || [];

  if (data.length === 0) {
    ctx.parentElement.innerHTML = '<div class="empty-state"><p>No source data available</p></div>';
    return;
  }

  const labels = data.map(s => sourceConfig[s.source]?.label || s.source);
  const counts = data.map(s => s.count);
  const colors = data.map(s => sourceConfig[s.source]?.color || '#95A5A6');

  sourceChart = new Chart(ctx, {
    type: 'doughnut',
    data: {
      labels: labels,
      datasets: [{
        data: counts,
        backgroundColor: colors,
        borderWidth: 2,
        borderColor: '#fff'
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: {
          position: 'bottom',
          labels: {
            padding: 15,
            usePointStyle: true
          }
        },
        tooltip: {
          callbacks: {
            label: function(context) {
              const label = context.label || '';
              const value = context.parsed || 0;
              const total = context.dataset.data.reduce((a, b) => a + b, 0);
              const percentage = ((value / total) * 100).toFixed(1);
              return `${label}: ${value} (${percentage}%)`;
            }
          }
        }
      }
    }
  });
}

function renderInsights(insights) {
  const container = document.getElementById('insights-container');

  if (!insights || (!insights.summary && (!insights.top_themes || insights.top_themes.length === 0))) {
    container.innerHTML = `
      <div class="empty-state">
        <h3>No insights available</h3>
        <p>Generate insights to see AI-powered analysis of your feedback</p>
      </div>
    `;
    return;
  }

  let html = '';

  // Summary
  if (insights.summary) {
    html += `<div class="insights-summary">${insights.summary}</div>`;
  }

  // Timestamp
  if (insights.generated_at) {
    html += `<div class="insights-timestamp">Generated ${formatRelativeTime(insights.generated_at)}</div>`;
  }

  // Alerts
  if (insights.alerts && insights.alerts.length > 0) {
    html += `
      <div class="alerts-section">
        <h4>⚠️ Critical Alerts</h4>
        <ul class="alerts-list">
          ${insights.alerts.map(alert => `<li>${alert}</li>`).join('')}
        </ul>
      </div>
    `;
  }

  // Top Themes
  if (insights.top_themes && insights.top_themes.length > 0) {
    html += '<div class="themes-grid">';
    insights.top_themes.forEach(theme => {
      const sentimentClass = theme.sentiment.toLowerCase().replace('mostly ', '').replace(' ', '-');
      const urgencyClass = theme.urgency <= 2 ? 'low' : theme.urgency === 3 ? 'medium' : 'high';

      html += `
        <div class="theme-card">
          <div class="theme-header">
            <div class="theme-name">${theme.name}</div>
            <div class="theme-frequency">${theme.frequency} mentions</div>
          </div>
          <div class="theme-sentiment ${sentimentClass}">${theme.sentiment}</div>
          <div class="theme-content">
            <p><strong>Root Cause:</strong> ${theme.root_cause}</p>
            <p><strong>Solution:</strong> ${theme.solution}</p>
            <p><strong>Business Value:</strong> ${theme.business_value}</p>
          </div>
          <div class="theme-footer">
            <div class="theme-urgency ${urgencyClass}">Urgency: ${theme.urgency}/5</div>
          </div>
        </div>
      `;
    });
    html += '</div>';
  }

  // Positive Highlights
  if (insights.positive_highlights && insights.positive_highlights.length > 0) {
    html += `
      <div class="highlights-section">
        <h4>✨ Positive Highlights</h4>
        <ul class="highlights-list">
          ${insights.positive_highlights.map(highlight => `<li>${highlight}</li>`).join('')}
        </ul>
      </div>
    `;
  }

  container.innerHTML = html;
}

function renderFeedbackTable(feedbackList) {
  const tbody = document.getElementById('feedback-tbody');

  if (!feedbackList || feedbackList.length === 0) {
    tbody.innerHTML = `
      <tr>
        <td colspan="5" class="empty-state">
          <p>No feedback found</p>
        </td>
      </tr>
    `;
    return;
  }

  tbody.innerHTML = feedbackList.map(feedback => {
    const source = feedback.source || 'unknown';
    const sourceBadge = getSourceBadge(source);
    const sentimentBadge = getSentimentBadge(feedback.sentiment_label);
    const urgencyBadge = getUrgencyBadge(feedback.urgency);
    const truncatedContent = truncateText(feedback.content, 100);
    const date = formatRelativeTime(feedback.created_at);

    return `
      <tr>
        <td>${sourceBadge}</td>
        <td><div class="feedback-content">${truncatedContent}</div></td>
        <td>${sentimentBadge}</td>
        <td>${urgencyBadge}</td>
        <td class="feedback-date">${date}</td>
      </tr>
    `;
  }).join('');
}

function renderPagination(pagination) {
  const container = document.getElementById('pagination');

  if (!pagination || pagination.total_pages <= 1) {
    container.innerHTML = '';
    return;
  }

  const { page, total_pages, total } = pagination;

  let html = '';

  // Previous button
  html += `<button ${page <= 1 ? 'disabled' : ''} onclick="goToPage(${page - 1})">Previous</button>`;

  // Page info
  html += `<span class="pagination-info">Page ${page} of ${total_pages} (${total} total)</span>`;

  // Next button
  html += `<button ${page >= total_pages ? 'disabled' : ''} onclick="goToPage(${page + 1})">Next</button>`;

  container.innerHTML = html;
}

function goToPage(page) {
  currentPage = page;
  loadFeedback();
}

// Helper Functions

function getSourceBadge(source) {
  const config = sourceConfig[source] || { label: source, color: '#95A5A6' };
  return `<span class="source-badge ${source}">${config.label}</span>`;
}

function getSentimentBadge(sentiment) {
  const label = sentiment || 'neutral';
  return `<span class="sentiment-badge ${label}">${label}</span>`;
}

function getUrgencyBadge(urgency) {
  const level = urgency || 3;
  const urgencyClass = level <= 2 ? 'low' : level === 3 ? 'medium' : 'high';
  return `<span class="urgency-badge ${urgencyClass}">${level}</span>`;
}

function truncateText(text, maxLength) {
  if (!text) return '';
  if (text.length <= maxLength) return text;
  return text.substring(0, maxLength) + '...';
}

function formatRelativeTime(dateString) {
  if (!dateString) return 'Unknown';

  const date = new Date(dateString);
  const now = new Date();
  const diffMs = now - date;
  const diffMins = Math.floor(diffMs / 60000);
  const diffHours = Math.floor(diffMs / 3600000);
  const diffDays = Math.floor(diffMs / 86400000);

  if (diffMins < 1) return 'Just now';
  if (diffMins < 60) return `${diffMins} minute${diffMins > 1 ? 's' : ''} ago`;
  if (diffHours < 24) return `${diffHours} hour${diffHours > 1 ? 's' : ''} ago`;
  if (diffDays < 30) return `${diffDays} day${diffDays > 1 ? 's' : ''} ago`;

  return date.toLocaleDateString();
}

function formatChartDate(dateString) {
  if (!dateString) return '';
  const date = new Date(dateString);
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

function showError(message) {
  // You can implement a toast notification or modal here
  console.error(message);
}

// Feedback Modal Functions

function openFeedbackModal() {
  const modal = document.getElementById('feedback-modal');
  const form = document.getElementById('feedback-form');
  const status = document.getElementById('form-status');

  form.reset();
  status.style.display = 'none';
  modal.style.display = 'flex';
}

function closeFeedbackModal() {
  const modal = document.getElementById('feedback-modal');
  modal.style.display = 'none';
}

async function submitFeedback() {
  const source = document.getElementById('feedback-source').value;
  const content = document.getElementById('feedback-content').value;
  const status = document.getElementById('form-status');
  const form = document.getElementById('feedback-form');
  const submitBtn = form.querySelector('button[type="submit"]');

  if (!source || !content.trim()) {
    status.textContent = 'Please fill in all fields.';
    status.className = 'form-status error';
    status.style.display = 'block';
    return;
  }

  submitBtn.disabled = true;
  submitBtn.textContent = 'Submitting...';
  status.textContent = 'Processing feedback with AI...';
  status.className = 'form-status processing';
  status.style.display = 'block';

  try {
    const res = await fetch(`${API_BASE}/api/feedback`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ source, content })
    });

    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.error || 'Failed to submit feedback');
    }

    const result = await res.json();

    status.textContent = `Feedback submitted! Processing in background (ID: ${result.feedback_id?.slice(0, 8)}...)`;
    status.className = 'form-status success';

    // Wait a moment, then close and refresh
    setTimeout(() => {
      closeFeedbackModal();
      loadDashboard();
    }, 1500);

  } catch (error) {
    console.error('Error submitting feedback:', error);
    status.textContent = `Error: ${error.message}`;
    status.className = 'form-status error';
    submitBtn.disabled = false;
    submitBtn.textContent = 'Submit Feedback';
  }
}
