// Popup Script - Fetches stats from backend API including reports count
// Optimized: 5s polling interval, pauses when popup hidden
const API_URL = 'http://localhost:8000';

interface Stats {
  total: number;
  toxic: number;
  enabled: boolean;
  model: string;
  reports: number;
}

// DOM elements
const totalEl = document.getElementById('total')!;
const toxicEl = document.getElementById('toxic')!;
const safeEl = document.getElementById('safe')!;
const reportsEl = document.getElementById('reports');
const toggleEl = document.getElementById('toggle')!;
const modelEl = document.getElementById('model') as HTMLSelectElement;

// Polling interval reference
let pollInterval: ReturnType<typeof setInterval> | null = null;
const POLL_INTERVAL_MS = 5000; // 5 seconds (was 1s)

// Update UI
function updateUI(stats: Stats): void {
  console.log('[Popup] Stats:', stats);
  totalEl.textContent = String(stats.total);
  toxicEl.textContent = String(stats.toxic);
  safeEl.textContent = String(stats.total - stats.toxic);
  if (reportsEl) reportsEl.textContent = String(stats.reports || 0);
  toggleEl.classList.toggle('active', stats.enabled);
  if (modelEl) modelEl.value = stats.model;
}

// Fetch stats from backend
async function loadStats(): Promise<void> {
  try {
    const response = await fetch(`${API_URL}/stats`);
    if (response.ok) {
      const stats: Stats = await response.json();
      updateUI(stats);
    }
  } catch (e) {
    console.error('[Popup] Error fetching stats:', e);
  }
}

// Toggle handler - enable/disable detection
toggleEl.addEventListener('click', async () => {
  try {
    const response = await fetch(`${API_URL}/stats/toggle`, { method: 'POST' });
    if (response.ok) {
      const stats: Stats = await response.json();
      updateUI(stats);
    }
  } catch (e) {
    console.error('[Popup] Error toggling:', e);
  }
});

// Model change handler
modelEl?.addEventListener('change', async () => {
  try {
    // Update backend stats
    const response = await fetch(`${API_URL}/stats/model`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ model_id: modelEl.value })
    });
    if (response.ok) {
      const stats: Stats = await response.json();
      updateUI(stats);
      console.log('[Popup] Model changed to:', modelEl.value);
      
      // Also notify background script to update its model cache
      chrome.runtime.sendMessage({
        type: 'SET_MODEL',
        payload: modelEl.value
      });
    }
  } catch (e) {
    console.error('[Popup] Error changing model:', e);
  }
});

// Reset handler
document.getElementById('reset')?.addEventListener('click', async () => {
  try {
    const response = await fetch(`${API_URL}/stats/reset`, { method: 'POST' });
    if (response.ok) {
      const stats: Stats = await response.json();
      updateUI(stats);
    }
  } catch (e) {
    console.error('[Popup] Error resetting:', e);
  }
});

// Start/stop polling based on visibility
function startPolling(): void {
  if (pollInterval) return;
  loadStats(); // Immediate load
  pollInterval = setInterval(loadStats, POLL_INTERVAL_MS);
}

function stopPolling(): void {
  if (pollInterval) {
    clearInterval(pollInterval);
    pollInterval = null;
  }
}

// Handle visibility changes (pause when tab/popup hidden)
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    stopPolling();
  } else {
    startPolling();
  }
});

// Initial load and start polling
startPolling();

console.log('[Popup] Ready (5s polling, pauses when hidden)');
