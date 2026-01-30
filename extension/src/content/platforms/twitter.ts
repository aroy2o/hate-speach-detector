// Twitter/X Platform Configuration - UNIVERSAL: Tweets, Replies, Bios, DMs
import { PlatformConfig } from '../../types';

export const twitter: PlatformConfig = {
  name: 'twitter',
  // Renamed from commentSelector to contentSelector conceptually
  commentSelector: [
    // === TWEETS (Posts) ===
    '[data-testid="tweetText"]',
    
    // === REPLIES ===
    '[data-testid="reply"] [data-testid="tweetText"]',
    
    // === QUOTE TWEETS ===
    '[data-testid="tweet"] article [lang]',
    
    // === USER BIO ===
    '[data-testid="UserDescription"]',
    
    // === USER NAME (can contain slurs) ===
    '[data-testid="UserName"] span span',
    
    // === TRENDING/EXPLORE TEXT ===
    '[data-testid="trend"] span',
    
    // === LISTS DESCRIPTIONS ===
    '[data-testid="listDescription"]',
    
    // === SPACES/COMMUNITIES ===
    '[data-testid="SpaceTitle"]',
    '[data-testid="communityDescription"]',
    
    // === DM MESSAGES ===
    '[data-testid="messageEntry"] span',
    '[data-testid="DmMessage"] span'
  ].join(', '),
  
  textExtractor: (el: HTMLElement): string | null => {
    const text = el.textContent?.trim() || '';
    if (text.length < 3) return null;
    
    // Skip common UI elements
    if (text.match(/^(Follow|Following|Followers|Retweet|Like|Reply|Share|More|Verified|Promoted)$/i)) return null;
    if (text.match(/^[0-9,]+$/)) return null; // Pure numbers
    if (text.match(/^@\w+$/)) return null; // Just mentions
    
    return text;
  }
};
