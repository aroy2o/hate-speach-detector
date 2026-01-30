// Shared Types

export interface PredictionResult {
  text: string;
  label: 'HATE SPEECH' | 'SAFE';
  is_toxic: boolean;
  hate_probability: number;
  confidence: number;  // Rounded percentage
  category?: string;   // Only for toxic content
  model: string;
  detection_method?: string;  // For debugging: KEYWORD_MATCH, AI_HIGH_CONFIDENCE, etc.
  cached?: boolean;  // Whether result came from cache
}

export interface BatchResponse {
  results: PredictionResult[];
  total_comments: number;
  toxic_comments: number;
  toxicity_ratio: number;
}

export interface CommentElement {
  element: HTMLElement;
  text: string;
  id: string;
}

export interface PlatformConfig {
  name: string;
  commentSelector: string;
  textExtractor: (el: HTMLElement) => string | null;
}

export interface Message {
  type: 'ANALYZE' | 'GET_STATS' | 'TOGGLE' | 'SET_MODEL' | 'RESET_STATS' | 'REPORT';
  payload?: unknown;
}

export interface AnalyzePayload {
  comments: { id: string; text: string }[];
}

export interface ReportPayload {
  text: string;
  platform: string;
  timestamp: string;
  confidence: number;
  category: string;
}

export interface StatsPayload {
  total: number;
  toxic: number;
  enabled: boolean;
  model: string;
  reports: number;
}
