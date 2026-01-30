// Highlighter module - Minimal, clean UI for toxic comments
import { PredictionResult } from '../types';

function getPlatformName(): string {
  const hostname = window.location.hostname;
  if (hostname.includes('twitter.com') || hostname.includes('x.com')) return 'twitter';
  if (hostname.includes('linkedin.com')) return 'linkedin';
  if (hostname.includes('instagram.com')) return 'instagram';
  if (hostname.includes('facebook.com')) return 'facebook';
  return 'unknown';
}

export function highlightComment(
  element: HTMLElement,
  result: PredictionResult
): void {
  // Clean up any existing HSD elements
  element.classList.remove('hsd-toxic', 'hsd-safe', 'hsd-analyzing');
  const existingBadge = element.querySelector('.hsd-badge-container');
  if (existingBadge) existingBadge.remove();

  if (result.is_toxic) {
    element.classList.add('hsd-toxic');
    element.setAttribute('data-hsd-toxic', 'true');

    // Create minimal badge (small, positioned at top-right)
    const badge = document.createElement('div');
    badge.className = 'hsd-badge-container';
    
    // Format detection method as human-readable reason
    const reasonMap: Record<string, string> = {
      'KEYWORD_MATCH': 'Matched known slurs',
      'AI_HIGH_CONFIDENCE': 'AI detected with high confidence',
      'AI_SLANG_BOOSTED': 'AI + slang patterns detected',
      'AI_LOW_CONFIDENCE_SAFE': 'AI borderline - marked safe',
      'KEYWORD_BOOSTED': 'Keywords boosted AI score',
      'AI_ONLY': 'AI detection only'
    };
    const reason = result.detection_method ? (reasonMap[result.detection_method] || result.detection_method) : '';
    const tooltipParts = [`Confidence: ${result.confidence}%`, result.category || 'Toxic'];
    if (reason) tooltipParts.push(`Reason: ${reason}`);
    
    badge.innerHTML = `
      <span class="hsd-toxic-badge" title="${tooltipParts.join(' | ')}">
        ⚠️ ${result.confidence}%
      </span>
      <button class="hsd-report-btn" title="Report this comment">📢</button>
    `;
    
    // Make element relative for badge positioning
    const computedStyle = window.getComputedStyle(element);
    if (computedStyle.position === 'static') {
      element.style.position = 'relative';
    }
    
    element.appendChild(badge);

    // Report button handler
    const reportBtn = badge.querySelector('.hsd-report-btn') as HTMLButtonElement;
    if (reportBtn) {
      reportBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        e.preventDefault();
        
        chrome.runtime.sendMessage({
          type: 'REPORT',
          payload: {
            text: result.text.substring(0, 500),
            platform: getPlatformName(),
            timestamp: new Date().toISOString(),
            confidence: result.confidence,
            category: result.category || 'Unknown'
          }
        }).then(() => {
          reportBtn.textContent = '✅';
          reportBtn.disabled = true;
          reportBtn.title = 'Reported';
        }).catch(() => {
          reportBtn.textContent = '❌';
        });
      });
    }

  } else {
    element.classList.add('hsd-safe');
    element.setAttribute('data-hsd-toxic', 'false');
  }
}

export function markAnalyzing(element: HTMLElement): void {
  element.classList.add('hsd-analyzing');
}

export function hideComment(element: HTMLElement): void {
  element.classList.add('hsd-hidden');
}

export function showComment(element: HTMLElement): void {
  element.classList.remove('hsd-hidden');
}

export function isAnalyzed(element: HTMLElement): boolean {
  return element.hasAttribute('data-hsd-toxic');
}
