// Reddit Platform Configuration - UNIVERSAL: Posts, Comments, Titles, Flairs, Chats, Wiki
import { PlatformConfig } from '../../types';

export const reddit: PlatformConfig = {
  name: 'reddit',
  commentSelector: [
    // === POST TITLES ===
    'h1[data-testid="comment-subreddit-link"]',
    '[data-adclicklocation="title"]',
    'a[data-click-id="body"] h3',
    'shreddit-post h1',
    '[slot="title"]',
    
    // === POST CONTENT ===
    '[data-testid="comment"] [data-testid="comment-text-content"]',
    'div[data-click-id="text"]',
    '.RichTextJSON-root',
    'div[data-click-id="body"] p',
    '.md p',
    '.usertext-body p',
    
    // === COMMENTS ===
    '[id^="t1_"] .md p',
    '[slot="comment"] p',
    'shreddit-comment p',
    
    // === NEW NEW REDDIT (Shreddit) ===
    'shreddit-post p',
    'shreddit-post [slot="text-body"]',
    
    // === USER FLAIRS (Can contain slurs) ===
    '.flair-text',
    '[slot="author-flair"]',
    
    // === SUBREDDIT DESCRIPTIONS ===
    '.md-container p',
    '[data-testid="subreddit-sidebar-description"]',
    
    // === CHAT MESSAGES ===
    '.chat-message-body',
    '[data-testid="chat-message"]',
    
    // === WIKI PAGES ===
    '.wiki-content p',
    '.wiki-content li',
    
    // === MODQUEUE/REPORTS ===
    '.modqueue-item-title',
    
    // === CROSSPOST ===
    '[data-testid="crosspost-link"]'
  ].join(', '),
  
  textExtractor: (el: HTMLElement): string | null => {
    const text = el.textContent?.trim() || '';
    if (text.length < 5) return null;
    
    // Skip UI elements
    if (text.match(/^(reply|share|save|report|hide|award|more|upvote|downvote|vote|join|leave|crosspost)$/i)) return null;
    if (text.match(/^[0-9,]+\s*(points?|comments?|awards?|upvotes?|karma)$/i)) return null;
    if (text.match(/^(Posted|Submitted|Commented)\s+by/i)) return null;
    if (text.match(/^\d+\s*(hr|min|sec|day|week|month|year)s?\s+ago$/i)) return null;
    
    return text;
  }
};
