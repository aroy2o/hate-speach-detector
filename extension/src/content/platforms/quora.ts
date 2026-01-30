// Quora Platform Configuration - UNIVERSAL: Questions, Answers, Comments, Spaces, Profiles
import { PlatformConfig } from '../../types';

export const quora: PlatformConfig = {
  name: 'quora',
  commentSelector: [
    // === QUESTIONS ===
    '.q-text.qu-display--block.qu-wordBreak--break-word',
    '[class*="q-box"] .q-text',
    '.Question__title',
    
    // === ANSWERS ===
    '.q-box.qu-px--medium span[class*="q-text"]',
    '.Answer__content',
    '.AnswerText',
    
    // === COMMENTS ===
    '.Comment__text',
    '.comment_text',
    
    // === SPACES ===
    '.SpaceDescription',
    '.space-content span',
    
    // === PROFILES/BIOS ===
    '.profile-description',
    '.user-bio span',
    '[class*="ProfileCredential"]',
    
    // === POSTS IN SPACES ===
    '.SpacePost__content',
    '.post-content span'
  ].join(', '),
  
  textExtractor: (el: HTMLElement): string | null => {
    const text = el.textContent?.trim() || '';
    if (text.length < 10) return null;
    
    // Skip UI elements
    if (text.match(/^(Answer|Follow|Upvote|Downvote|Share|Comment|More|Related|View|Ask)$/i)) return null;
    if (text.match(/^[0-9,]+\s*(answers?|views?|upvotes?|followers?|shares?)$/i)) return null;
    if (text.match(/^(Sponsored|Ad|Promoted)$/i)) return null;
    
    return text;
  }
};
