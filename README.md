# 🛡️ Hate Speech Detector

**Real-time AI-powered hate speech detection for social media platforms**

A Chrome browser extension + Python backend that detects toxic content, hate speech, and harassment across 7 major social media platforms using XLM-RoBERTa multilingual transformer model.

![Python](https://img.shields.io/badge/Python-3.8+-3776AB?style=for-the-badge&logo=python&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-5.0+-3178C6?style=for-the-badge&logo=typescript&logoColor=white)
![FastAPI](https://img.shields.io/badge/FastAPI-0.100+-009688?style=for-the-badge&logo=fastapi&logoColor=white)
![PyTorch](https://img.shields.io/badge/PyTorch-2.0+-EE4C2C?style=for-the-badge&logo=pytorch&logoColor=white)
![Chrome](https://img.shields.io/badge/Chrome_Extension-MV3-4285F4?style=for-the-badge&logo=googlechrome&logoColor=white)

---

## 📑 Table of Contents

- [Features](#-features)
- [Supported Platforms](#-supported-platforms)
- [Quick Start](#-quick-start)
- [Architecture](#-architecture)
- [Performance & Robustness](#-performance--robustness)
- [API Reference](#-api-reference)
- [Detection Categories](#-detection-categories)
- [Hinglish Support](#-hinglish-support)
- [Project Structure](#-project-structure)
- [Configuration](#-configuration)
- [Troubleshooting](#-troubleshooting)

---

## ✨ Features

### Core Features

| Feature | Description |
|---------|-------------|
| **Real-time Detection** | Automatically scans posts and comments as you scroll through your feed |
| **Multilingual Support** | Works with English and Hinglish (Hindi-English mixed) content |
| **Confidence Scores** | Shows percentage confidence (e.g., "87%") for each detection |
| **Toxic Categories** | Classifies content into Threat, Harassment, Slur/Hate, or Profanity |
| **One-Click Reporting** | Report toxic content to moderators with a single click |
| **Model Selection** | Switch between Multilingual and Hinglish-optimized models |
| **Enable/Disable Toggle** | Easily turn detection on/off from the popup |

### Performance Features

| Feature | Description |
|---------|-------------|
| **Smart Caching** | LRU cache prevents re-analyzing the same text (1000 entries, 5min TTL) |
| **Exponential Backoff** | Automatic retry with increasing delays on API failures |
| **Circuit Breaker** | Graceful degradation when backend is unavailable |
| **Request Validation** | Input sanitization and length limits for security |

---

## 🌐 Supported Platforms

| Platform | Posts | Comments | What's Detected |
|----------|:-----:|:--------:|-----------------|
| **Twitter / X** | Yes | Yes | Tweets, replies, quote tweets, bios |
| **LinkedIn** | Yes | Yes | Posts, articles, comments, job posts |
| **Facebook** | Yes | Yes | Posts, comments, stories, group content |
| **Instagram** | Yes | Yes | Captions, comments, bio, story mentions |
| **Reddit** | Yes | Yes | Posts, comments (new and old Reddit) |
| **YouTube** | Yes | Yes | Video descriptions, comments |
| **Quora** | Yes | Yes | Questions, answers, comments |

---

## 🚀 Quick Start

### Prerequisites

- Python 3.8+
- Node.js 16+
- Chrome browser

### Step 1: Start the Backend

```bash
# Navigate to backend directory
cd backend

# Create virtual environment
python -m venv .venv

# Activate virtual environment
source .venv/bin/activate  # Linux/Mac
# OR
.venv\Scripts\activate     # Windows

# Install dependencies
pip install -r requirements.txt

# Start the server
python interface.py
```

The server will start at `http://localhost:8000`

You should see:
```
INFO:     Started server process
INFO:     Uvicorn running on http://0.0.0.0:8000
✅ Safetensors Model loaded on cpu!
```

### Step 2: Build the Extension

```bash
# Navigate to extension directory
cd extension

# Install dependencies
npm install

# Build the extension
npm run build
```

### Step 3: Load in Chrome

1. Open Chrome and go to `chrome://extensions`
2. Enable **Developer mode** (toggle in top-right)
3. Click **Load unpacked**
4. Select the `extension/dist` folder
5. The extension icon should appear in your toolbar

### Step 4: Test It!

1. Go to any supported platform (Twitter, LinkedIn, etc.)
2. Scroll through posts/comments
3. Toxic content will be highlighted with a warning badge showing confidence percentage
4. Click the extension icon to see stats

---

## 🏗️ Architecture

```
┌─────────────────────────────────────────────────────────────────┐
│                       CHROME EXTENSION                           │
├─────────────────────────────────────────────────────────────────┤
│                                                                  │
│   ┌──────────────┐   ┌─────────────────┐   ┌────────────────┐  │
│   │    Popup     │   │   Background    │   │ Content Script │  │
│   │              │   │    Service      │   │                │  │
│   │  - Stats     │◄─►│  - LRU Cache    │◄─►│  - DOM Watch   │  │
│   │  - Toggle    │   │  - Retry Logic  │   │  - Highlight   │  │
│   │  - Model     │   │  - Circuit Brk  │   │  - Report Btn  │  │
│   └──────────────┘   └─────────────────┘   └────────────────┘  │
│                              │                                   │
└──────────────────────────────┼───────────────────────────────────┘
                               │ HTTP (localhost:8000)
                               ▼
┌─────────────────────────────────────────────────────────────────┐
│                      FASTAPI BACKEND                             │
├─────────────────────────────────────────────────────────────────┤
│                                                                  │
│   ┌──────────────┐   ┌─────────────────┐   ┌────────────────┐  │
│   │  TTL Cache   │   │  XLM-RoBERTa    │   │   Hinglish     │  │
│   │              │   │     Model       │   │   Dictionary   │  │
│   │  1000 items  │   │                 │   │                │  │
│   │  5min TTL    │   │  Multilingual   │   │  150+ terms    │  │
│   │  Hit/Miss    │   │  Transformer    │   │  Compiled RE   │  │
│   └──────────────┘   └─────────────────┘   └────────────────┘  │
│                                                                  │
│   Endpoints: /analyze_batch  /predict  /health  /stats  /report │
└─────────────────────────────────────────────────────────────────┘
```

---

## ⚡ Performance & Robustness

### Backend Optimizations

| Feature | Implementation | Benefit |
|---------|----------------|---------|
| **LRU Cache with TTL** | 1000 entries, 5-minute expiry | Avoids re-running AI model for repeated text |
| **Compiled Regex** | 7 precompiled Hinglish patterns | O(n) matching instead of O(n×m) |
| **Request Validation** | Pydantic validators | Text: 1-5000 chars, Batch: max 100 |
| **Structured Logging** | Python `logging` module | Better debugging and monitoring |

### Extension Optimizations

| Feature | Implementation | Benefit |
|---------|----------------|---------|
| **LRU Cache** | 500 entries, 5-minute TTL | Reduces API calls for repeated comments |
| **Exponential Backoff** | 3 retries (1s, 2s, 4s delays) | Handles temporary network issues |
| **Circuit Breaker** | Opens after 5 failures, 30s cooldown | Prevents hammering a dead backend |
| **Smart Polling** | 5s interval, pauses when hidden | Reduces CPU/network usage |

### Check System Health

```bash
curl http://localhost:8000/health
```

**Response:**
```json
{
  "status": "healthy",
  "current_model": "Safetensors Model",
  "cache": {
    "size": 127,
    "hits": 45,
    "misses": 82
  }
}
```

- **size**: Number of cached predictions
- **hits**: Requests served from cache (fast)
- **misses**: Requests requiring AI inference (slow)

---

## 📡 API Reference

### Core Endpoints

| Method | Endpoint | Description |
|--------|----------|-------------|
| `GET` | `/health` | Health check with cache statistics |
| `GET` | `/stats` | Get detection statistics (total, toxic, enabled) |
| `POST` | `/predict` | Analyze a single text |
| `POST` | `/analyze_batch` | Analyze multiple texts at once |
| `GET` | `/models` | List available models |

### Stats & Control Endpoints

| Method | Endpoint | Description |
|--------|----------|-------------|
| `POST` | `/stats/toggle` | Enable/disable detection |
| `POST` | `/stats/reset` | Reset statistics to zero |
| `POST` | `/stats/model` | Change active model |

### Report Endpoints

| Method | Endpoint | Description |
|--------|----------|-------------|
| `POST` | `/report` | Submit a toxic content report |
| `GET` | `/reports/stats` | Get total reports count |
| `GET` | `/reports` | Get all reports (moderator view) |

### Example: Analyze Batch

**Request:**
```bash
curl -X POST http://localhost:8000/analyze_batch \
  -H "Content-Type: application/json" \
  -d '{
    "comments": ["Hello, how are you?", "You are an idiot"],
    "model_id": "3"
  }'
```

**Response:**
```json
{
  "results": [
    {
      "text": "Hello, how are you?",
      "label": "SAFE",
      "is_toxic": false,
      "hate_probability": 8.5,
      "confidence": 92,
      "category": null,
      "model": "Safetensors Model",
      "detection_method": "AI_LOW_CONFIDENCE_SAFE",
      "cached": false
    },
    {
      "text": "You are an idiot",
      "label": "HATE SPEECH",
      "is_toxic": true,
      "hate_probability": 87.3,
      "confidence": 87,
      "category": "Harassment",
      "model": "Safetensors Model",
      "detection_method": "AI_HIGH_CONFIDENCE",
      "cached": false
    }
  ],
  "total_comments": 2,
  "toxic_comments": 1,
  "toxicity_ratio": 0.5
}
```

### API Documentation

FastAPI auto-generates interactive documentation:
- **Swagger UI**: http://localhost:8000/docs
- **ReDoc**: http://localhost:8000/redoc

---

## 🎯 Detection Categories

The system classifies toxic content into four categories:

| Category | Description | Example Keywords/Phrases |
|----------|-------------|--------------------------|
| **Threat** | Violence, death threats, harm | "kill", "die", "murder", "attack", "bomb" |
| **Slur / Hate** | Racial, ethnic, religious hatred | Racial slurs, casteist terms, communal hate |
| **Harassment** | Personal attacks, bullying | "idiot", "stupid", "loser", "worthless" |
| **Profanity** | General profane language | Common swear words, vulgar terms |

---

## 🇮🇳 Hinglish Support

The system includes a comprehensive **Hinglish (Hindi-English) dictionary** with 150+ terms across 7 categories:

| Category | Count | Severity | Examples |
|----------|-------|----------|----------|
| **Extreme** | 40+ | Highest | Direct abusive slurs |
| **Communal** | 25+ | High | Religious/political hate terms |
| **Casteist** | 12+ | High | Caste-based discrimination |
| **Threat** | 20+ | High | Threatening phrases in Hindi |
| **Sexist** | 15+ | Medium | Gender-based harassment |
| **Moderate** | 35+ | Medium | General insults |
| **Derogatory** | 20+ | Low | Dismissive phrases |

### How It Works

1. **Keyword Match** (Priority 1): Direct slur detection → Immediately flagged as toxic (95% confidence)
2. **AI + Keyword Boost** (Priority 2): AI detection + slang boost → Higher confidence
3. **AI Only** (Priority 3): Pure AI model inference → Based on model confidence

The `detection_method` field in API responses shows which method was used:
- `KEYWORD_MATCH` - Direct slur detected
- `AI_HIGH_CONFIDENCE` - AI detected with >60% confidence
- `AI_SLANG_BOOSTED` - AI + slang patterns combined
- `AI_LOW_CONFIDENCE_SAFE` - AI below threshold, marked safe

---

## 📁 Project Structure

```
hate_speach_detector/
│
├── backend/
│   ├── interface.py           # FastAPI server with all endpoints
│   ├── model.py               # XLM-RoBERTa model wrapper class
│   ├── requirements.txt       # Python dependencies
│   ├── model_artifacts/       # Safetensors model files
│   │   ├── config.json
│   │   ├── model.safetensors
│   │   └── tokenizer.json
│   ├── Best Multilingual Model.pt    # PyTorch model (optional)
│   ├── Hinglish Model.pt             # Quantized model (optional)
│   └── reports.json           # Stored reports (auto-created)
│
├── extension/
│   ├── src/
│   │   ├── background/
│   │   │   └── index.ts       # Background service worker
│   │   │                      # - LRU cache (500 entries)
│   │   │                      # - Exponential backoff retry
│   │   │                      # - Circuit breaker
│   │   │
│   │   ├── content/
│   │   │   ├── index.ts       # Main content script
│   │   │   │                  # - Platform detection
│   │   │   │                  # - DOM mutation observer
│   │   │   │                  # - Batch processing
│   │   │   │
│   │   │   ├── highlighter.ts # Visual highlighting
│   │   │   │                  # - Warning badges
│   │   │   │                  # - Report button
│   │   │   │                  # - Tooltip with details
│   │   │   │
│   │   │   └── platforms/     # Platform-specific selectors
│   │   │       ├── twitter.ts
│   │   │       ├── linkedin.ts
│   │   │       ├── facebook.ts
│   │   │       ├── instagram.ts
│   │   │       ├── reddit.ts
│   │   │       ├── youtube.ts
│   │   │       └── quora.ts
│   │   │
│   │   ├── popup/
│   │   │   ├── popup.ts       # Popup logic
│   │   │   └── popup.html     # (in public/)
│   │   │
│   │   └── types/
│   │       └── index.ts       # TypeScript interfaces
│   │
│   ├── public/
│   │   ├── manifest.json      # Chrome extension manifest (MV3)
│   │   ├── popup.html         # Popup UI
│   │   ├── styles.css         # Injected CSS styles
│   │   └── icons/             # Extension icons
│   │
│   ├── dist/                  # Built extension (load this in Chrome)
│   ├── webpack.config.js      # Webpack configuration
│   ├── tsconfig.json          # TypeScript configuration
│   └── package.json           # Node.js dependencies
│
└── README.md                  # This file
```

---

## 🔧 Configuration

### Changing the Backend URL

If you're running the backend on a different server or port:

**1. Extension Background Script:**
```typescript
// extension/src/background/index.ts (line 4)
const API_URL = 'http://your-server:8000';
```

**2. Extension Popup:**
```typescript
// extension/src/popup/popup.ts (line 3)
const API_URL = 'http://your-server:8000';
```

**3. Rebuild the extension:**
```bash
cd extension && npm run build
```

### Adding a New Platform

1. **Create platform config** in `extension/src/content/platforms/`:

```typescript
// extension/src/content/platforms/newplatform.ts
import { PlatformConfig } from '../../types';

export const newplatform: PlatformConfig = {
  name: 'newplatform',
  commentSelector: '.comment-class, .post-class, [data-testid="content"]',
  textExtractor: (el: HTMLElement) => {
    const text = el.textContent?.trim() || '';
    // Filter out UI elements, buttons, etc.
    if (text.length < 5) return null;
    if (text.match(/^(Like|Share|Reply)$/i)) return null;
    return text;
  }
};
```

2. **Import in content script:**
```typescript
// extension/src/content/index.ts
import { newplatform } from './platforms/newplatform';

// Add to detectPlatform():
if (hostname.includes('newplatform.com')) return newplatform;
```

3. **Add URL to manifest:**
```json
// extension/public/manifest.json
"content_scripts": [{
  "matches": [
    "*://*.newplatform.com/*"
  ]
}]
```

4. **Rebuild:** `npm run build`

---

## 🐛 Troubleshooting

### Common Issues

| Issue | Cause | Solution |
|-------|-------|----------|
| Popup shows all zeros | Backend not running | Start: `python interface.py` |
| No badges on page | Extension not detecting platform | Check console for `[HSD]` logs |
| "Extension context invalidated" | Extension was reloaded | Refresh the webpage |
| Cache shows 0 hits | All content is new | Hits occur when same text is re-analyzed |
| Model loading slow | First run downloads model | Wait ~30s, subsequent runs are faster |
| Port 8000 in use | Another service using port | Kill process or change port in interface.py |

### Debugging Steps

1. **Check backend is running:**
   ```bash
   curl http://localhost:8000/health
   ```

2. **Check extension console logs:**
   - Right-click extension icon → "Inspect popup"
   - Look for `[Popup]`, `[BG]`, `[HSD]` prefixed logs

3. **Check content script logs:**
   - Open DevTools on the webpage (F12)
   - Look for `[HSD]` messages in Console

4. **Test API directly:**
   ```bash
   curl -X POST http://localhost:8000/predict \
     -H "Content-Type: application/json" \
     -d '{"text": "test message"}'
   ```

---

## 📊 Models

The system supports multiple models:

| ID | Name | Type | Best For |
|----|------|------|----------|
| 1 | Multilingual | PyTorch (.pt) | General English content |
| 2 | Hinglish | Quantized PyTorch | Hindi-English mixed content |
| 3 | Safetensors | HuggingFace format | Default, fastest loading |

Switch models via API:
```bash
curl -X POST http://localhost:8000/stats/model \
  -H "Content-Type: application/json" \
  -d '{"model_id": "3"}'
```

---

## 📜 License

MIT License - Free to use, modify, and distribute.

---

## 🙏 Built With

- **Model**: [XLM-RoBERTa](https://huggingface.co/xlm-roberta-base) - Multilingual transformer
- **Backend**: [FastAPI](https://fastapi.tiangolo.com/) - Modern Python web framework
- **ML**: [PyTorch](https://pytorch.org/) + [Transformers](https://huggingface.co/transformers)
- **Extension**: TypeScript + Webpack + Chrome Manifest V3
- **Caching**: Custom LRU implementation with TTL

---

**Made with ❤️ for a safer internet**
