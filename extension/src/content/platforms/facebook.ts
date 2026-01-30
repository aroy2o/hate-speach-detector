// Facebook Platform Configuration - UNIVERSAL: Posts, Comments, Stories, Marketplace, Groups, Messages
import { PlatformConfig } from '../../types';

export const facebook: PlatformConfig = {
  name: 'facebook',
  commentSelector: [
    // === FEED POSTS ===
    'div[data-ad-comet-preview="message"]',
    'div[data-ad-preview="message"]',
    'div[dir="auto"]',
    'span[dir="auto"]',
    '.userContent',
    
    // === COMMENTS ===
    '.x1lliihq.x6ikm8r.x10wlt62.x1n2onr6 span',
    'div[role="article"] span',
    '[role="main"] div[dir="auto"] span',
    
    // === STORIES ===
    '[data-testid="story-content"] span',
    '.story-text-overlay',
    
    // === REELS ===
    '[data-testid="reel-caption"]',
    
    // === GROUPS ===
    '[role="article"] .x1iorvi4 span',
    '.group-post-content',
    
    // === MARKETPLACE ===
    '[data-testid="marketplace-listing-title"]',
    '.marketplace-listing-description',
    
    // === PAGES ===
    '.page-info-description',
    '.about-section span',
    
    // === EVENTS ===
    '[data-testid="event-title"]',
    '.event-description',
    
    // === MESSENGER/DMs ===
    '[data-testid="message-container"] span',
    '.message span[dir="auto"]',
    
    // === PROFILE/BIO ===
    '.intro-item span',
    '[data-testid="profile-intro-card"] span',
    
    // === WATCH/VIDEOS ===
    '[data-testid="video-description"]',
    '.watch-video-title'
  ].join(', '),
  
  textExtractor: (el: HTMLElement): string | null => {
    const text = el.textContent?.trim() || '';
    if (text.length < 10) return null;
    
    // Skip UI elements
    if (text.match(/^(Like|Comment|Share|Reply|See more|View|Repost|Send|Write a comment|ago|hr|min|sec|Follow|Message|Add Friend)$/i)) return null;
    if (text.match(/^[0-9]+$/)) return null;
    if (text.match(/^[0-9]+\s*(likes?|comments?|shares?|views?|reactions?)$/i)) return null;
    if (text.match(/^(Sponsored|Suggested|Promoted)$/i)) return null;
    
    return text;
  }
};
