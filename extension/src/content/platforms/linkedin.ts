// LinkedIn Platform Configuration - UNIVERSAL: Posts, Comments, Articles, Messages, Bios
import { PlatformConfig } from '../../types';

export const linkedin: PlatformConfig = {
  name: 'linkedin',
  commentSelector: [
    // === FEED POSTS ===
    '.feed-shared-update-v2__description',
    '.feed-shared-text',
    '.feed-shared-inline-show-more-text',
    '.update-components-text',
    '.break-words',
    
    // === COMMENTS ===
    '.comments-comment-item__main-content',
    '.comments-comment-texteditor span[dir="ltr"]',
    
    // === ARTICLES ===
    '.article-content',
    'article p',
    '.reader-content p',
    
    // === PROFILE/BIO ===
    '.pv-about__summary-text',
    '.pv-shared-text-with-see-more span',
    '[data-generated-suggestion-target]',
    
    // === JOB POSTS ===
    '.job-details-jobs-unified-top-card__job-title',
    '.jobs-description__content',
    '.jobs-unified-top-card__job-insight',
    
    // === MESSAGES ===
    '.msg-s-event-listitem__body',
    '.msg-s-message-list__event',
    
    // === COMPANY PAGES ===
    '.org-top-card-summary__tagline',
    '.org-about-us-organization-description__text',
    
    // === GROUPS ===
    '.groups-entity__content-text',
    
    // === REACTIONS/HEADLINES ===
    '.feed-shared-actor__description',
    '.feed-shared-actor__sub-description'
  ].join(', '),
  
  textExtractor: (el: HTMLElement): string | null => {
    const text = el.textContent?.trim() || '';
    if (text.length < 5) return null;
    
    // Skip UI elements
    if (el.closest('button') || el.closest('a[href]')) return null;
    if (el.classList.contains('visually-hidden')) return null;
    
    // Skip common phrases
    if (text.match(/^(Like|Comment|Repost|Send|Share|Follow|Connect|Message|View|See more|Show less)$/i)) return null;
    if (text.match(/^[0-9,]+\s*(likes?|comments?|reposts?|views?|reactions?|connections?)$/i)) return null;
    if (text.match(/^\d+[hdwmy]\s*(ago)?$/i)) return null; // Time ago
    
    return text;
  }
};
