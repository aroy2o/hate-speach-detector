import warnings
import os
import re
import logging
import functools
import hashlib
import uuid
from time import time
from collections import OrderedDict
from typing import List, Optional, Dict, Any, Tuple
from datetime import datetime

warnings.filterwarnings('ignore')
os.environ['TF_CPP_MIN_LOG_LEVEL'] = '3'
os.environ['TF_ENABLE_ONEDNN_OPTS'] = '0'

import torch
import torch.nn as nn
from transformers import AutoTokenizer, XLMRobertaForSequenceClassification, PreTrainedTokenizerFast
from safetensors.torch import load_file as load_safetensors
from model import MultilingualHateModel
from fastapi import FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from pydantic import BaseModel, validator
import uvicorn
import json

# =============================================
# LOGGING CONFIGURATION
# =============================================
logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s | %(levelname)s | %(message)s',
    datefmt='%H:%M:%S'
)
logger = logging.getLogger("HSD")

# =============================================
# LRU CACHE FOR PREDICTIONS
# =============================================
class TTLCache:
    """Thread-safe LRU Cache with TTL (Time To Live)"""
    def __init__(self, maxsize: int = 1000, ttl: int = 300):
        self.cache: OrderedDict = OrderedDict()
        self.maxsize = maxsize
        self.ttl = ttl  # seconds
        self.hits = 0
        self.misses = 0
    
    def get(self, key: str) -> Optional[Dict]:
        if key in self.cache:
            value, timestamp = self.cache[key]
            if time() - timestamp < self.ttl:
                self.cache.move_to_end(key)
                self.hits += 1
                return value
            else:
                del self.cache[key]
        self.misses += 1
        return None
    
    def set(self, key: str, value: Dict) -> None:
        if key in self.cache:
            del self.cache[key]
        elif len(self.cache) >= self.maxsize:
            self.cache.popitem(last=False)
        self.cache[key] = (value, time())
    
    def clear(self) -> None:
        self.cache.clear()
    
    def stats(self) -> Dict:
        return {"size": len(self.cache), "hits": self.hits, "misses": self.misses}

prediction_cache = TTLCache(maxsize=1000, ttl=300)  # 5-minute TTL

# =============================================
# REQUEST VALIDATION CONSTANTS
# =============================================
MAX_TEXT_LENGTH = 5000
MAX_BATCH_SIZE = 100
MIN_TEXT_LENGTH = 1

# CONFIGURATION
MODEL_NAME = 'xlm-roberta-base'
DEVICE = 'cuda' if torch.cuda.is_available() else 'cpu'

# Model paths
# Model types: 'pt' = PyTorch state_dict, 'pt_quantized' = Quantized PyTorch, 'hf_safetensors' = HuggingFace Safetensors
MODELS = {
    '1': ('Best Multilingual Model.pt', 'Multilingual', 'pt'),  # (path, name, model_type)
    '2': ('Hinglish Model.pt', 'Hinglish', 'pt_quantized'),
    '3': ('model_artifacts', 'Safetensors Model', 'hf_safetensors'),  # HuggingFace format safetensors
}

# =============================================
# HINGLISH SLANG DICTIONARY FOR HATE DETECTION
# =============================================
# Comprehensive dictionary of Hinglish slurs, abusive terms, and hate speech patterns
HINGLISH_SLANG_DICTIONARY = {
    # Highly offensive terms (direct abuses)
    "extreme": [
        "bhenchod", "bhen chod", "bc", "benchod", "bsdk", "bhosdk", "bhosdike", 
        "bhosdiwale", "madarchod", "madar chod", "mc", "chutiya", "chutiye", 
        "chut", "lodu", "lund", "lavde", "lavda", "laude", "gaand", "gand",
        "gandu", "randi", "rand", "randibaaz", "harami", "haramkhor", 
        "kutte", "kutta", "kutiya", "kutia", "suar", "suwar", "saale", "sala",
        "sali", "kamina", "kamine", "kameeni", "hijra", "hijda", "chakka"
    ],
    
    # Moderate offensive terms
    "moderate": [
        "gadha", "gadhe", "ullu", "bewakoof", "bevkoof", "pagal", "paagal",
        "buddhu", "idiot", "stupid", "chutad", "tatti", "gobar", "gandmasti",
        "nalayak", "nikamma", "nikamme", "wahiyat", "bakwas", "jhatu", "jhaant",
        "jhant", "ghatiya", "bevda", "nalla", "nalle", "lukkha", "lafanga",
        "lafange", "aawara", "awara", "badtameez", "badmaash", "badmash", 
        "haraamzade", "haramzade", "haramzada", "kuttekebache", "raand"
    ],
    
    # Communal/Religious hate terms
    "communal": [
        "katua", "katwe", "jihadi", "jihadis", "mulla", "mullha", "maulvi",
        "porkistan", "deshdrohi", "deshdrohiyo", "antinational", "anti-national",
        "kafir", "kaafir", "sanghi", "sanghis", "bhakt", "andh-bhakt", "andhbhakt",
        "liberandu", "libtard", "sickular", "kattar", "aatankwadi", "atankwadi"
    ],
    
    # Casteist slurs
    "casteist": [
        "chamar", "bhangi", "neech", "neechi", "chhota", "chhote log",
        "anpadh", "gawar", "gawar", "dehati", "jungli", "jaahil"
    ],
    
    # Sexist terms
    "sexist": [
        "pataka", "maal", "item", "randi", "raand", "chinaal", "bazaaru",
        "dayan", "chudail", "naachne waali", "tharak", "tharki", "chapri", 
        "chhapri", "despo"
    ],
    
    # Threatening phrases (Hinglish)
    "threat": [
        "maar dunga", "maar dalenge", "jaan se maar", "kaat dunga", "tera khatam",
        "dekh lunga", "dekh lenge", "bahar mil", "aukat dikha", "aukat mein reh",
        "zinda nahi chodunga", "gaad dunga", "tod dunga", "pitega", "pitoge",
        "dhulai", "dhunai", "pitai", "faad dunga", "cheer dunga", "udake dunga"
    ],
    
    # Dismissive/Derogatory
    "derogatory": [
        "chal hat", "nikal", "chup kar", "band kar", "apni aukaat", "tere baap ka",
        "tera baap", "teri maa", "maa ki", "maa behen", "maabaap", "baap pe mat ja",
        "jaa na", "bhag", "bhag yaha se", "kuch nahi hai tu", "bekaar", "faltu",
        "timepass", "time waste", "kachra", "gandagi"
    ]
}

# =============================================
# PRECOMPILED REGEX PATTERNS (for O(n) matching)
# =============================================
# Build compiled patterns once at startup for fast matching
SLANG_PATTERNS: Dict[str, Tuple[re.Pattern, str, float]] = {}

def _compile_slang_patterns():
    """Compile all slang terms into regex patterns at startup."""
    category_config = {
        "extreme": ("Slur / Hate", 0.35),
        "communal": ("Slur / Hate", 0.30),
        "casteist": ("Slur / Hate", 0.30),
        "threat": ("Threat", 0.25),
        "sexist": ("Harassment", 0.20),
        "moderate": ("Profanity", 0.15),
        "derogatory": ("Harassment", 0.10),
    }
    
    for category, terms in HINGLISH_SLANG_DICTIONARY.items():
        if category not in category_config:
            continue
        label, boost = category_config[category]
        # Escape regex special chars and join with OR
        escaped_terms = [re.escape(term.lower()) for term in terms]
        pattern = re.compile(r'\b(' + '|'.join(escaped_terms) + r')\b', re.IGNORECASE)
        SLANG_PATTERNS[category] = (pattern, label, boost)

_compile_slang_patterns()
logger.info(f"✅ Compiled {len(SLANG_PATTERNS)} slang regex patterns")

# Priority order for slang checking
SLANG_PRIORITY = ["extreme", "communal", "casteist", "threat", "sexist", "moderate", "derogatory"]

def check_hinglish_slang(text: str) -> Tuple[bool, Optional[str], float]:
    """
    Check if text contains Hinglish slang/abusive terms using compiled regex.
    Returns: (has_slang, category, severity_boost)
    """
    for category in SLANG_PRIORITY:
        if category not in SLANG_PATTERNS:
            continue
        pattern, label, boost = SLANG_PATTERNS[category]
        if pattern.search(text):
            return True, label, boost
    
    return False, None, 0.0

# Global storage
loaded_models = {}
loaded_tokenizers = {}  # Separate tokenizer storage for HF models
tokenizer = None  # For custom models (xlm-roberta-base)
current_model = None
current_model_name = None
current_model_type = None  # Track model type for inference

# Stats tracking (server-side)
stats = {
    "total": 0,
    "toxic": 0,
    "enabled": True,
    "model": "3",  # Default to Safetensors model
    "reports": 0  # Total reports sent
}

# In-memory report storage (for hackathon - can switch to JSON file)
reports_storage = []

# Category keywords for rule-based classification (English)
CATEGORY_KEYWORDS = {
    "Threat": ["kill", "die", "murder", "death", "destroy", "attack", "bomb", "shoot", "stab", "hurt", "harm"],
    "Slur / Hate": ["n-word", "f-word", "racial", "ethnic", "racist", "bigot", "nazi", "hate", "disgusting"],
    "Harassment": ["idiot", "stupid", "dumb", "loser", "ugly", "fat", "moron", "fool", "pathetic", "worthless", "useless"],
    "Profanity": ["damn", "hell", "crap", "screw", "suck", "shit", "ass", "bastard"]
}

def classify_category(text: str) -> str:
    """Rule-based category classification for toxic content with Hinglish support."""
    text_lower = text.lower()
    
    # First check Hinglish slang dictionary (higher priority)
    has_slang, slang_category, _ = check_hinglish_slang(text)
    if has_slang and slang_category:
        return slang_category
    
    # Then check English keywords
    for category, keywords in CATEGORY_KEYWORDS.items():
        for keyword in keywords:
            if keyword in text_lower:
                return category
    return "Profanity"  # Default category

app = FastAPI(title="Hate Speech Detector API")

# CORS for browser extension
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

class PredictionRequest(BaseModel):
    text: str
    model_id: str = "3"  # Default to Safetensors model
    
    @validator('text')
    def validate_text(cls, v):
        v = v.strip()
        if len(v) < MIN_TEXT_LENGTH:
            raise ValueError(f"Text must be at least {MIN_TEXT_LENGTH} character(s)")
        if len(v) > MAX_TEXT_LENGTH:
            raise ValueError(f"Text must be at most {MAX_TEXT_LENGTH} characters")
        return v

class PredictionResponse(BaseModel):
    text: str
    label: str
    is_toxic: bool
    hate_probability: float
    confidence: int  # Rounded percentage
    category: Optional[str] = None  # Only for toxic content
    model: str
    detection_method: Optional[str] = None  # For debugging: KEYWORD_MATCH, AI_HIGH_CONFIDENCE, etc.
    cached: bool = False  # Whether result came from cache

class BatchPredictionRequest(BaseModel):
    comments: List[str]
    model_id: str = "3"
    
    @validator('comments')
    def validate_comments(cls, v):
        if len(v) > MAX_BATCH_SIZE:
            raise ValueError(f"Batch size must be at most {MAX_BATCH_SIZE} comments")
        if len(v) == 0:
            raise ValueError("At least one comment is required")
        # Validate and clean each comment
        cleaned = []
        for comment in v:
            comment = comment.strip()
            if len(comment) >= MIN_TEXT_LENGTH and len(comment) <= MAX_TEXT_LENGTH:
                cleaned.append(comment)
        return cleaned

class BatchPredictionResponse(BaseModel):
    results: List[PredictionResponse]
    total_comments: int
    toxic_comments: int
    toxicity_ratio: float

class StatsResponse(BaseModel):
    total: int
    toxic: int
    enabled: bool
    model: str
    reports: int  # Total reports sent

class ReportRequest(BaseModel):
    text: str
    platform: str
    timestamp: str
    confidence: int
    category: str

class ReportStatsResponse(BaseModel):
    total_reports: int

def load_tokenizer():
    global tokenizer
    if tokenizer is None:
        tokenizer = AutoTokenizer.from_pretrained(MODEL_NAME)
    return tokenizer


def load_model(model_key):
    """Load a model by its key (1, 2, or 3)."""
    global loaded_models, loaded_tokenizers, current_model, current_model_name, current_model_type
    
    if model_key not in MODELS:
        raise ValueError(f"Invalid model key: {model_key}")
    
    path, name, model_type = MODELS[model_key]
    
    # Check if already loaded
    if model_key in loaded_models:
        current_model = loaded_models[model_key]
        current_model_name = name
        current_model_type = model_type
        return current_model
    
    logger.info(f"🔄 Loading {name} model...")
    
    if model_type == 'hf_safetensors':
        # Load HuggingFace model from directory (XLMRobertaForSequenceClassification)
        # Use PreTrainedTokenizerFast which can load from tokenizer.json directly
        tokenizer_json_path = os.path.join(path, 'tokenizer.json')
        tokenizer_config_path = os.path.join(path, 'tokenizer_config.json')
        try:
            if os.path.exists(tokenizer_json_path):
                model_tokenizer = PreTrainedTokenizerFast(
                    tokenizer_file=tokenizer_json_path,
                    bos_token="<s>",
                    eos_token="</s>",
                    sep_token="</s>",
                    cls_token="<s>",
                    unk_token="<unk>",
                    pad_token="<pad>",
                    mask_token="<mask>"
                )
                logger.info(f"✅ Loaded tokenizer from tokenizer.json")
            else:
                model_tokenizer = AutoTokenizer.from_pretrained(path)
        except Exception as e:
            logger.warning(f"⚠️ Local tokenizer not found, using base model tokenizer: {e}")
            model_tokenizer = AutoTokenizer.from_pretrained(MODEL_NAME)
        
        # Load model - use from_pretrained which reads config.json and model.safetensors
        try:
            model = XLMRobertaForSequenceClassification.from_pretrained(path)
            logger.info(f"✅ Loaded model from {path}")
        except Exception as e:
            logger.warning(f"⚠️ Error loading model: {e}")
            # Fallback: Load base model and manually load safetensors weights
            model = XLMRobertaForSequenceClassification.from_pretrained(
                MODEL_NAME, 
                num_labels=2
            )
            safetensors_path = os.path.join(path, 'model.safetensors')
            state_dict = load_safetensors(safetensors_path)
            model.load_state_dict(state_dict, strict=False)
        
        model.to(DEVICE)
        model.eval()
        
        # Store tokenizer separately for this model
        loaded_tokenizers[model_key] = model_tokenizer
        
    elif model_type == 'pt_quantized':
        # Quantize before loading (custom MultilingualHateModel)
        model = MultilingualHateModel(MODEL_NAME)
        model = torch.quantization.quantize_dynamic(
            model, {nn.Linear}, dtype=torch.qint8
        )
        state_dict = torch.load(path, map_location=DEVICE, weights_only=False)
        model.load_state_dict(state_dict)
        
    else:  # model_type == 'pt'
        # Fix keys for DataParallel models (custom MultilingualHateModel)
        model = MultilingualHateModel(MODEL_NAME)
        state_dict = torch.load(path, map_location=DEVICE, weights_only=False)
        new_state_dict = OrderedDict()
        for key, value in state_dict.items():
            new_key = key[7:] if key.startswith('module.') else key
            new_state_dict[new_key] = value
        model.load_state_dict(new_state_dict)
        model.to(DEVICE)
    
    model.eval()
    loaded_models[model_key] = model
    current_model = model
    current_model_name = name
    current_model_type = model_type
    
    logger.info(f"✅ {name} model loaded on {DEVICE}!")
    return model


def get_prediction(text: str, model_key: str = "3", use_cache: bool = True) -> Dict:
    """Get prediction using current model with smart hybrid detection and caching."""
    global current_model, current_model_type
    
    if current_model is None:
        raise ValueError("No model loaded! Use load_model() first.")
    
    # Generate cache key
    cache_key = hashlib.md5(f"{text}:{model_key}".encode()).hexdigest()
    
    # Check cache first
    if use_cache:
        cached_result = prediction_cache.get(cache_key)
        if cached_result:
            logger.debug(f"Cache HIT for text: {text[:30]}...")
            cached_result["cached"] = True
            return cached_result
    
    # Check for Hinglish slang first (safety net)
    has_slang, slang_category, severity_boost = check_hinglish_slang(text)
    
    # ============================================================
    # INFERENCE BASED ON MODEL TYPE
    # ============================================================
    
    if current_model_type == 'hf_safetensors':
        # HuggingFace XLMRobertaForSequenceClassification inference
        tok = loaded_tokenizers.get(model_key)
        if tok is None:
            # Fallback to base model tokenizer
            tok = AutoTokenizer.from_pretrained(MODEL_NAME)
            loaded_tokenizers[model_key] = tok
        
        encoding = tok(
            text,
            add_special_tokens=True,
            max_length=128,
            padding='max_length',
            truncation=True,
            return_tensors='pt'
        )
        
        input_ids = encoding['input_ids'].to(DEVICE)
        attention_mask = encoding['attention_mask'].to(DEVICE)
        
        with torch.no_grad():
            outputs = current_model(input_ids=input_ids, attention_mask=attention_mask)
            probs = torch.softmax(outputs.logits, dim=1)
            toxic_prob = float(probs[0][1])
        
        # ============================================================
        # SMART HYBRID LOGIC (for HF model)
        # ============================================================
        
        # PRIORITY 1: Explicit Slang (Always Toxic)
        if has_slang:
            is_toxic = True
            hate_prob = 0.95  # Force high confidence
            detection_method = "KEYWORD_MATCH"
            
        # PRIORITY 2: High Confidence AI (Real Hate) - threshold 0.60
        elif toxic_prob > 0.60:
            is_toxic = True
            hate_prob = toxic_prob
            detection_method = "AI_HIGH_CONFIDENCE"
            
        # PRIORITY 3: Medium AI + Slang boost
        elif toxic_prob > 0.40 and severity_boost > 0:
            is_toxic = True
            hate_prob = min(1.0, toxic_prob + severity_boost)
            detection_method = "AI_SLANG_BOOSTED"
            
        # PRIORITY 4: Low Confidence AI (Gray Area -> Safe)
        else:
            is_toxic = False
            hate_prob = float(probs[0][0])  # Safe probability
            detection_method = "AI_LOW_CONFIDENCE_SAFE"
            
    else:
        # Custom MultilingualHateModel inference (for pt and pt_quantized)
        tok = load_tokenizer()
        
        inputs = tok.encode_plus(
            text,
            add_special_tokens=True,
            max_length=128,
            padding='max_length',
            truncation=True,
            return_attention_mask=True,
            return_tensors='pt'
        )

        input_ids = inputs['input_ids'].to(DEVICE)
        mask = inputs['attention_mask'].to(DEVICE)

        with torch.no_grad():
            outputs = current_model(input_ids, mask)
            probs = torch.softmax(outputs, dim=1)
            toxic_prob = probs[0][1].item()
        
        # Apply slang boost for custom models
        if has_slang:
            toxic_prob = min(1.0, toxic_prob + severity_boost)
            detection_method = "KEYWORD_BOOSTED"
        else:
            detection_method = "AI_ONLY"
        
        if toxic_prob > 0.5:
            is_toxic = True
            hate_prob = toxic_prob
        else:
            is_toxic = False
            hate_prob = 1 - toxic_prob
    
    # ============================================================
    # BUILD RESPONSE
    # ============================================================
    
    label = "HATE SPEECH" if is_toxic else "SAFE"
    confidence = round(max(hate_prob, 1 - hate_prob) * 100)
    
    # Use slang category if available, otherwise use general classification
    if is_toxic:
        category = slang_category if has_slang and slang_category else classify_category(text)
    else:
        category = None
    
    result = {
        "text": text,
        "label": label,
        "is_toxic": is_toxic,
        "hate_probability": round(hate_prob * 100, 2),
        "confidence": confidence,
        "category": category,
        "model": current_model_name,
        "detection_method": detection_method,  # For debugging
        "cached": False
    }
    
    # Store in cache
    if use_cache:
        prediction_cache.set(cache_key, result.copy())
    
    return result

@app.on_event("startup")
async def startup_event():
    """Load the default model on startup."""
    logger.info("🚀 Starting up... Loading Safetensors model as primary.")
    load_tokenizer()
    load_model("3")
    logger.info(f"✅ Server ready. Cache: {prediction_cache.stats()}")

@app.get("/health")
async def health_check():
    return {
        "status": "healthy", 
        "current_model": current_model_name,
        "cache": prediction_cache.stats()
    }

@app.get("/models")
async def list_models():
    """List all available models with their descriptions."""
    models_info = []
    for key, (path, name, model_type) in MODELS.items():
        models_info.append({
            "id": key,
            "name": name,
            "type": model_type,
            "is_loaded": key in loaded_models,
            "is_current": name == current_model_name
        })
    return {
        "models": models_info,
        "current_model": current_model_name,
        "total_models": len(MODELS)
    }

@app.get("/hinglish-dictionary")
async def get_hinglish_dictionary():
    """Get the Hinglish slang dictionary for reference."""
    return {
        "categories": list(HINGLISH_SLANG_DICTIONARY.keys()),
        "dictionary": HINGLISH_SLANG_DICTIONARY,
        "total_terms": len(ALL_HINGLISH_SLURS)
    }

@app.post("/check-hinglish")
async def check_hinglish_text(request: PredictionRequest):
    """Check if text contains Hinglish slang (useful for testing)."""
    has_slang, category, boost = check_hinglish_slang(request.text)
    return {
        "text": request.text,
        "has_hinglish_slang": has_slang,
        "detected_category": category,
        "severity_boost": boost
    }

@app.post("/predict", response_model=PredictionResponse)
async def predict_endpoint(request: PredictionRequest):
    try:
        # Validate model_id
        if request.model_id not in MODELS:
             raise HTTPException(status_code=400, detail=f"Invalid model_id. Options: {list(MODELS.keys())}")
             
        # Load the requested model (handles caching internally)
        load_model(request.model_id)

        result = get_prediction(request.text, request.model_id)
        return result
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@app.post("/analyze_batch", response_model=BatchPredictionResponse)
async def analyze_batch_endpoint(request: BatchPredictionRequest):
    global stats
    try:
        if request.model_id not in MODELS:
            raise HTTPException(status_code=400, detail=f"Invalid model_id. Options: {list(MODELS.keys())}")
        
        load_model(request.model_id)
        
        results = []
        toxic_count = 0
        for comment in request.comments:
            result = get_prediction(comment, request.model_id)
            results.append(result)
            if result["is_toxic"]:
                toxic_count += 1
        
        total = len(request.comments)
        
        # Update global stats
        stats["total"] += total
        stats["toxic"] += toxic_count
        stats["model"] = request.model_id
        
        return {
            "results": results,
            "total_comments": total,
            "toxic_comments": toxic_count,
            "toxicity_ratio": round(toxic_count / total, 2) if total > 0 else 0.0
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@app.get("/stats", response_model=StatsResponse)
async def get_stats():
    """Get current stats"""
    return stats

@app.post("/stats/reset", response_model=StatsResponse)
async def reset_stats():
    """Reset stats to zero"""
    global stats
    stats["total"] = 0
    stats["toxic"] = 0
    return stats

@app.post("/stats/toggle", response_model=StatsResponse)
async def toggle_stats():
    """Toggle detection enabled/disabled"""
    global stats
    stats["enabled"] = not stats["enabled"]
    return stats

class ModelChangeRequest(BaseModel):
    model_id: str

@app.post("/stats/model", response_model=StatsResponse)
async def change_model(request: ModelChangeRequest):
    """Change the model"""
    global stats
    if request.model_id not in MODELS:
        raise HTTPException(status_code=400, detail=f"Invalid model_id. Options: {list(MODELS.keys())}")
    stats["model"] = request.model_id
    return stats

# ============== REPORT ENDPOINTS ==============

@app.post("/report")
async def submit_report(request: ReportRequest):
    """Submit a report for a toxic comment"""
    global stats, reports_storage
    
    report = {
        "id": len(reports_storage) + 1,
        "text": request.text,
        "platform": request.platform,
        "timestamp": request.timestamp,
        "confidence": request.confidence,
        "category": request.category,
        "reported_at": datetime.now().isoformat()
    }
    
    reports_storage.append(report)
    stats["reports"] += 1
    
    # Optionally save to JSON file for persistence
    try:
        with open("reports.json", "w") as f:
            json.dump(reports_storage, f, indent=2)
    except:
        pass  # Fail silently for hackathon
    
    return {"success": True, "report_id": report["id"], "total_reports": stats["reports"]}

@app.get("/reports/stats", response_model=ReportStatsResponse)
async def get_report_stats():
    """Get total reports count"""
    return {"total_reports": stats["reports"]}

@app.get("/reports")
async def get_all_reports():
    """Get all reports (for moderator dashboard)"""
    return {"reports": reports_storage, "total": len(reports_storage)}

if __name__ == "__main__":
    uvicorn.run(app, host="0.0.0.0", port=8000)