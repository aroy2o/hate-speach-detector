// Content Script - Optimized for performance
// Features: IntersectionObserver, requestIdleCallback, smart batching, debouncing
import { PlatformConfig, CommentElement, PredictionResult } from '../types';
import { twitter } from './platforms/twitter';
import { instagram } from './platforms/instagram';
import { facebook } from './platforms/facebook';
import { linkedin } from './platforms/linkedin';
import { reddit } from './platforms/reddit';
import { youtube } from './platforms/youtube';
import { quora } from './platforms/quora';
import { highlightComment, markAnalyzing, isAnalyzed } from './highlighter';

// ============================================
// CONFIGURATION - Tuned for performance
// ============================================
const CONFIG = {
  BATCH_SIZE: 30,          // Larger batches = fewer API calls
  DEBOUNCE_MS: 500,        // Faster response, still efficient
  MIN_TEXT_LENGTH: 3,
  MAX_TEXT_LENGTH: 5000,
  API_URL: 'http://localhost:8000',
  INITIAL_SCAN_DELAY: 500, // Faster initial scan
  BATCH_DELAY_MS: 50,      // Smaller delay between batches
  ENABLE_CHECK_INTERVAL: 30000, // Check enable status every 30s
} as const;

// ============================================
// STATE
// ============================================
let pendingComments: CommentElement[] = [];
let isProcessing = false;
let isEnabled = true;
let platform: PlatformConfig | null = null;
let lastEnableCheck = 0;

// ============================================
// PLATFORM DETECTION (Cached at startup)
// ============================================
const PLATFORM_MAP: Record<string, PlatformConfig> = {
  'twitter.com': twitter,
  'x.com': twitter,
  'instagram.com': instagram,
  'facebook.com': facebook,
  'linkedin.com': linkedin,
  'reddit.com': reddit,
  'youtube.com': youtube,
  'quora.com': quora,
};

function detectPlatform(): PlatformConfig | null {
  const hostname = window.location.hostname;
  for (const [domain, config] of Object.entries(PLATFORM_MAP)) {
    if (hostname.includes(domain)) return config;
  }
  return null;
}

// ============================================
// ENABLE CHECK (Debounced)
// ============================================
async function checkEnabled(): Promise<boolean> {
  const now = Date.now();
  if (now - lastEnableCheck < CONFIG.ENABLE_CHECK_INTERVAL) {
    return isEnabled;
  }
  lastEnableCheck = now;
  
  try {
    const response = await fetch(`${CONFIG.API_URL}/stats`);
    if (response.ok) {
      const stats = await response.json();
      isEnabled = stats.enabled;
    }
  } catch {
    // Keep last known state
  }
  return isEnabled;
}

// ============================================
// HASH FUNCTION (Fast, Unicode-safe)
// ============================================
function fastHash(str: string): string {
  let hash = 5381;
  for (let i = 0; i < str.length; i++) {
    hash = ((hash << 5) + hash) ^ str.charCodeAt(i);
  }
  return `hsd-${(hash >>> 0).toString(36)}`;
}

// ============================================
// FIND COMMENTS (Optimized with early exits)
// ============================================
function findComments(): CommentElement[] {
  if (!platform) return [];
  
  const elements = document.querySelectorAll<HTMLElement>(platform.commentSelector);
  const comments: CommentElement[] = [];
  
  for (let i = 0; i < elements.length; i++) {
    const el = elements[i];
    
    // Fast early exits
    if (el.hasAttribute('data-hsd-done') || el.hasAttribute('data-hsd-queued')) continue;
    
    const text = platform.textExtractor(el);
    if (!text || text.length < CONFIG.MIN_TEXT_LENGTH || text.length > CONFIG.MAX_TEXT_LENGTH) continue;
    
    const id = fastHash(text.substring(0, 100));
    el.setAttribute('data-hsd-id', id);
    el.setAttribute('data-hsd-queued', 'true');
    comments.push({ element: el, text, id });
  }
  
  return comments;
}

// ============================================
// EXTENSION VALIDITY CHECK
// ============================================
function isExtensionValid(): boolean {
  try {
    return !!chrome.runtime?.id;
  } catch {
    return false;
  }
}

// ============================================
// PROCESS BATCH (Optimized)
// ============================================
async function processBatch(batch: CommentElement[]): Promise<void> {
  if (batch.length === 0 || !isEnabled) return;
  
  if (!isExtensionValid()) {
    console.log('[HSD] Extension reloaded. Please refresh.');
    return;
  }

  // Mark as analyzing (single DOM write)
  batch.forEach((c) => markAnalyzing(c.element));

  try {
    const response = await chrome.runtime.sendMessage({
      type: 'ANALYZE',
      payload: { comments: batch.map((c) => ({ id: c.id, text: c.text })) }
    });

    if (response?.results?.length) {
      // Batch DOM updates
      requestAnimationFrame(() => {
        batch.forEach((c, i) => {
          const result = response.results[i] as PredictionResult | undefined;
          if (result) {
            highlightComment(c.element, result);
          }
          c.element.removeAttribute('data-hsd-queued');
          c.element.setAttribute('data-hsd-done', 'true');
        });
      });
    }
  } catch (error) {
    console.error('[HSD] Error:', error);
    batch.forEach((c) => {
      c.element.classList.remove('hsd-analyzing');
      c.element.removeAttribute('data-hsd-queued');
    });
  }
}

// ============================================
// PROCESS QUEUE (Using requestIdleCallback)
// ============================================
async function processQueue(): Promise<void> {
  if (isProcessing || pendingComments.length === 0) return;
  
  // Quick enable check
  if (!isEnabled) {
    pendingComments.forEach((c) => c.element.removeAttribute('data-hsd-queued'));
    pendingComments = [];
    return;
  }

  isProcessing = true;
  console.log(`[HSD] Processing ${pendingComments.length} comments`);

  while (pendingComments.length > 0) {
    const batch = pendingComments.splice(0, CONFIG.BATCH_SIZE);
    await processBatch(batch);
    
    if (pendingComments.length > 0) {
      // Use requestIdleCallback for non-blocking processing
      await new Promise<void>((resolve) => {
        if ('requestIdleCallback' in window) {
          requestIdleCallback(() => resolve(), { timeout: 100 });
        } else {
          setTimeout(resolve, CONFIG.BATCH_DELAY_MS);
        }
      });
    }
  }

  isProcessing = false;
}

// ============================================
// DEBOUNCE (Optimized)
// ============================================
function debounce<T extends (...args: unknown[]) => void>(fn: T, delay: number): T {
  let timeoutId: ReturnType<typeof setTimeout> | null = null;
  
  return ((...args: Parameters<T>) => {
    if (timeoutId) clearTimeout(timeoutId);
    timeoutId = setTimeout(() => fn(...args), delay);
  }) as T;
}

// ============================================
// SCAN AND QUEUE
// ============================================
const scanAndQueue = debounce(() => {
  if (!isEnabled) return;
  
  const comments = findComments();
  if (comments.length > 0) {
    console.log(`[HSD] Found ${comments.length} new comments`);
    pendingComments.push(...comments);
    processQueue();
  }
}, CONFIG.DEBOUNCE_MS);

// ============================================
// INTERSECTION OBSERVER (Viewport-based scanning)
// ============================================
let intersectionObserver: IntersectionObserver | null = null;

function setupIntersectionObserver(): void {
  if (!platform) return;
  
  intersectionObserver = new IntersectionObserver(
    (entries) => {
      const hasVisible = entries.some((e) => e.isIntersecting);
      if (hasVisible) {
        scanAndQueue();
      }
    },
    { rootMargin: '200px', threshold: 0 }
  );
  
  // Observe the main content area instead of individual elements
  const mainContent = document.querySelector('main') || document.body;
  intersectionObserver.observe(mainContent);
}

// ============================================
// MUTATION OBSERVER (Optimized)
// ============================================
function setupMutationObserver(): void {
  const observer = new MutationObserver((mutations) => {
    // Only process if there are actual content changes
    let hasNewContent = false;
    for (const mutation of mutations) {
      if (mutation.addedNodes.length > 0) {
        const nodes = Array.from(mutation.addedNodes);
        for (const node of nodes) {
          if (node.nodeType === Node.ELEMENT_NODE) {
            hasNewContent = true;
            break;
          }
        }
      }
      if (hasNewContent) break;
    }
    
    if (hasNewContent) {
      scanAndQueue();
    }
  });

  // Observe with minimal scope
  observer.observe(document.body, {
    childList: true,
    subtree: true,
    characterData: false, // Disabled - reduces noise
    attributes: false     // Disabled - reduces noise
  });
}

// ============================================
// INITIALIZATION
// ============================================
function init(): void {
  platform = detectPlatform();
  if (!platform) {
    console.log('[HSD] Platform not supported');
    return;
  }

  console.log(`[HSD] Detected: ${platform.name}`);

  // Check enabled status
  checkEnabled().then((enabled) => {
    isEnabled = enabled;
    console.log(`[HSD] Enabled: ${enabled}`);
  });

  // Setup observers
  setupIntersectionObserver();
  setupMutationObserver();

  // Initial scan after short delay
  setTimeout(scanAndQueue, CONFIG.INITIAL_SCAN_DELAY);

  // Periodic enable check
  setInterval(checkEnabled, CONFIG.ENABLE_CHECK_INTERVAL);

  console.log('[HSD] Ready - optimized mode');
}

// Start
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', init);
} else {
  init();
}
