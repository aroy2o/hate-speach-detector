// Background Service Worker - Handles API calls and REPORT messages
// Optimized with: LRU cache with TTL, exponential backoff, circuit breaker
import { BatchResponse, Message, AnalyzePayload, ReportPayload } from '../types';

const API_URL = 'http://localhost:8000';

// =============================================
// LRU CACHE WITH TTL (Bounded)
// =============================================
interface CacheEntry {
  value: BatchResponse['results'][0];
  timestamp: number;
}

class LRUCache {
  private cache = new Map<string, CacheEntry>();
  private readonly maxSize: number;
  private readonly ttlMs: number;
  
  constructor(maxSize = 500, ttlSeconds = 300) {
    this.maxSize = maxSize;
    this.ttlMs = ttlSeconds * 1000;
  }
  
  get(key: string): BatchResponse['results'][0] | null {
    const entry = this.cache.get(key);
    if (!entry) return null;
    
    // Check TTL
    if (Date.now() - entry.timestamp > this.ttlMs) {
      this.cache.delete(key);
      return null;
    }
    
    // Move to end (most recently used)
    this.cache.delete(key);
    this.cache.set(key, entry);
    return entry.value;
  }
  
  set(key: string, value: BatchResponse['results'][0]): void {
    // Delete if exists (will re-add at end)
    if (this.cache.has(key)) {
      this.cache.delete(key);
    }
    // Evict oldest if at capacity
    else if (this.cache.size >= this.maxSize) {
      const oldestKey = this.cache.keys().next().value;
      if (oldestKey) this.cache.delete(oldestKey);
    }
    
    this.cache.set(key, { value, timestamp: Date.now() });
  }
  
  clear(): void {
    this.cache.clear();
  }
  
  get size(): number {
    return this.cache.size;
  }
}

const cache = new LRUCache(500, 300); // 500 entries, 5 min TTL

// =============================================
// CIRCUIT BREAKER
// =============================================
let consecutiveFailures = 0;
let circuitOpenUntil = 0;
const MAX_FAILURES = 5;
const CIRCUIT_COOLDOWN_MS = 30000; // 30 seconds

function isCircuitOpen(): boolean {
  if (Date.now() < circuitOpenUntil) {
    return true;
  }
  return false;
}

function recordSuccess(): void {
  consecutiveFailures = 0;
}

function recordFailure(): void {
  consecutiveFailures++;
  if (consecutiveFailures >= MAX_FAILURES) {
    circuitOpenUntil = Date.now() + CIRCUIT_COOLDOWN_MS;
    console.warn(`[BG] Circuit breaker OPEN - ${MAX_FAILURES} failures, cooling down for 30s`);
  }
}

// =============================================
// RETRY WITH EXPONENTIAL BACKOFF
// =============================================
async function fetchWithRetry(
  url: string,
  options: RequestInit,
  maxRetries = 3
): Promise<Response> {
  let lastError: Error | null = null;
  
  for (let attempt = 0; attempt < maxRetries; attempt++) {
    try {
      const response = await fetch(url, options);
      if (!response.ok && response.status >= 500) {
        throw new Error(`Server error: ${response.status}`);
      }
      recordSuccess();
      return response;
    } catch (error) {
      lastError = error as Error;
      if (attempt < maxRetries - 1) {
        const delay = Math.pow(2, attempt) * 1000; // 1s, 2s, 4s
        console.log(`[BG] Retry ${attempt + 1}/${maxRetries} after ${delay}ms`);
        await new Promise(r => setTimeout(r, delay));
      }
    }
  }
  
  recordFailure();
  throw lastError;
}

// Current model selection (default to Safetensors model)
let currentModelId = '3';

// Get current model from backend stats
async function syncModelFromBackend(): Promise<void> {
  if (isCircuitOpen()) return;
  
  try {
    const response = await fetch(`${API_URL}/stats`);
    if (response.ok) {
      const stats = await response.json();
      currentModelId = stats.model || '3';
      recordSuccess();
    }
  } catch {
    recordFailure();
  }
}

// Sync model on startup
syncModelFromBackend();

// Analyze comments via backend API
async function analyzeComments(
  comments: { id: string; text: string }[],
  modelId?: string
): Promise<BatchResponse['results']> {
  if (comments.length === 0) return [];
  
  // Check circuit breaker
  if (isCircuitOpen()) {
    console.warn('[BG] Circuit open - returning empty results');
    return [];
  }
  
  const useModelId = modelId || currentModelId;
  const results: BatchResponse['results'] = new Array(comments.length);
  const toAnalyze: { text: string; index: number }[] = [];

  // Check cache first
  comments.forEach((c, i) => {
    const cached = cache.get(c.text);
    if (cached) {
      results[i] = { ...cached, cached: true };
    } else {
      toAnalyze.push({ text: c.text, index: i });
    }
  });

  if (toAnalyze.length === 0) {
    console.log(`[BG] All ${comments.length} comments served from cache`);
    return results;
  }

  try {
    console.log(`[BG] API call for ${toAnalyze.length} comments (${comments.length - toAnalyze.length} cached)`);
    const response = await fetchWithRetry(`${API_URL}/analyze_batch`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        comments: toAnalyze.map((c) => c.text),
        model_id: useModelId
      })
    });

    if (!response.ok) throw new Error(`API ${response.status}`);

    const data: BatchResponse = await response.json();

    // Cache results
    toAnalyze.forEach((c, i) => {
      if (data.results[i]) {
        cache.set(c.text, data.results[i]);
        results[c.index] = data.results[i];
      }
    });

    return results;
  } catch (error) {
    console.error('[BG] API error:', error);
    throw error;
  }
}

// Submit report to backend
async function submitReport(payload: ReportPayload): Promise<boolean> {
  if (isCircuitOpen()) return false;
  
  try {
    console.log('[BG] Submitting report:', payload);
    const response = await fetchWithRetry(`${API_URL}/report`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    return response.ok;
  } catch (error) {
    console.error('[BG] Report error:', error);
    return false;
  }
}

// Message handler
chrome.runtime.onMessage.addListener((message: Message, _sender, sendResponse) => {
  console.log('[BG] Message:', message.type);

  if (message.type === 'ANALYZE') {
    const payload = message.payload as AnalyzePayload;
    analyzeComments(payload.comments)
      .then((results) => sendResponse({ results }))
      .catch((err) => sendResponse({ error: err.message }));
    return true;
  }

  if (message.type === 'SET_MODEL') {
    const modelId = message.payload as string;
    currentModelId = modelId;
    console.log('[BG] Model updated to:', currentModelId);
    // Clear cache when model changes for fresh analysis
    cache.clear();
    sendResponse({ success: true, model: currentModelId });
    return true;
  }

  if (message.type === 'REPORT') {
    const payload = message.payload as ReportPayload;
    submitReport(payload)
      .then((success) => sendResponse({ success }))
      .catch(() => sendResponse({ success: false }));
    return true;
  }

  return false;
});

console.log('[BG] Ready with LRU cache (500 entries), retry (3x), circuit breaker');

