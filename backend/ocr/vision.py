import logging
from typing import List, Optional

from chatbot.llm_client import call_gemini_scan
from ocr.prompt import GEMINI_OCR_SYSTEM_PROMPT

logger = logging.getLogger("Medisync.OCR.Vision")


def extract_prescription(images_bytes: List[bytes], mime_type: str = "image/jpeg") -> Optional[dict]:
    """Read one or more prescription photos. Returns None when no model could."""
    try:
        return call_gemini_scan(GEMINI_OCR_SYSTEM_PROMPT, images_bytes, mime_type)
    except Exception as e:
        logger.error(f"Prescription scan failed: {type(e).__name__}")
        return None
