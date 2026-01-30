// Instagram Platform Configuration - UNIVERSAL: Posts, Reels, Stories, Comments, Bios, DMs
import { PlatformConfig } from '../../types';

export const instagram: PlatformConfig = {
  name: 'instagram',
  commentSelector: [
    // === POST CAPTIONS ===
    'h1._ap3a._aaco',
    'span._ap3a._aaco._aacu._aacx._aad7._aade',
    'article span[dir="auto"]',
    
    // === COMMENTS ===
    'ul._a9ym li span',
    'ul._a9z6 span[dir="auto"]',
    'div._a9zs span',
    'ul[class*="x78zum5"] span',
    
    // === REELS ===
    'section main span[dir="auto"]',
    '[data-testid="reel-caption"]',
    
    // === STORIES (Text overlays) ===
    '.story-text',
    '[role="presentation"] span',
    
    // === USER BIO ===
    'header section span',
    '.-vDIg span',
    '[data-testid="user-bio"]',
    
    // === DMs ===
    '[role="row"] span[dir="auto"]',
    '.message-content span',
    
    // === EXPLORE/SEARCH ===
    '[role="dialog"] span[dir="auto"]',
    
    // === HIGHLIGHTS ===
    '.highlight-caption span'
  ].join(', '),
  
  textExtractor: (el: HTMLElement): string | null => {
    const text = el.textContent?.trim() || '';
    if (text.length < 5) return null;
    
    // Skip usernames
    if (text.length < 20 && !text.includes(' ')) return null;
    
    // Skip UI elements
    if (text.match(/^(like|reply|see translation|view all|more|less|follow|following|followers|posts|reels|tagged|liked by)$/i)) return null;
    if (text.match(/^[0-9,]+\s*(likes?|views?|comments?|followers?|following|posts?)$/i)) return null;
    if (text.match(/^(Verified|Sponsored|Ad)$/i)) return null;
    
    return text;
  }
};
