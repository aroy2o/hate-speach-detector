// YouTube Platform Configuration - UNIVERSAL: Videos, Shorts, Comments, Community, Live, Playlists
import { PlatformConfig } from '../../types';

export const youtube: PlatformConfig = {
  name: 'youtube',
  commentSelector: [
    // === VIDEO DESCRIPTIONS ===
    '#description-inline-expander',
    '#description .content',
    'ytd-text-inline-expander#description-inline-expander',
    
    // === VIDEO TITLES ===
    'h1.ytd-watch-metadata yt-formatted-string',
    '#title h1 yt-formatted-string',
    
    // === COMMENTS ===
    '#content-text',
    'ytd-comment-renderer #content-text',
    'ytd-comment-view-model #content-text',
    
    // === REPLIES ===
    'ytd-comment-replies-renderer #content-text',
    
    // === COMMUNITY POSTS ===
    'ytd-backstage-post-renderer #content-text',
    'ytd-backstage-post-thread-renderer #content-text',
    
    // === SHORTS ===
    'ytd-reel-video-renderer .reel-description',
    'ytm-comment-renderer .comment-text',
    '#shorts-player .shorts-title',
    
    // === LIVE CHAT ===
    'yt-live-chat-text-message-renderer #message',
    '#message.yt-live-chat-text-message-renderer',
    
    // === PLAYLISTS ===
    'ytd-playlist-header-renderer #title',
    '.playlist-description',
    
    // === CHANNEL INFO ===
    '#channel-header-container #channel-tagline',
    '#description-container.ytd-channel-about-metadata-renderer',
    
    // === SEARCH RESULTS ===
    'ytd-video-renderer #video-title',
    'ytd-video-renderer #description-text'
  ].join(', '),
  
  textExtractor: (el: HTMLElement): string | null => {
    const text = el.textContent?.trim() || '';
    if (text.length < 5) return null;
    
    // Skip UI elements
    if (text.match(/^(Subscribe|Subscribed|Like|Dislike|Share|Save|Report|Download|Clip|Thanks)$/i)) return null;
    if (text.match(/^[0-9,]+\s*(views?|subscribers?|likes?|comments?)$/i)) return null;
    if (text.match(/^(Premiere|Live|Streaming|Shorts)$/i)) return null;
    
    return text;
  }
};
