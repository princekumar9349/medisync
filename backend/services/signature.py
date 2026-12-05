"""Validate and normalise a photo of a doctor's signature."""
import base64
import binascii
import io

from fastapi import HTTPException
from PIL import Image, UnidentifiedImageError

PREFIXES = ("data:image/png;base64,", "data:image/jpeg;base64,")
MAX_BYTES = 2 * 1024 * 1024
MAX_SIDE_IN = 6000
MAX_SIZE_OUT = (600, 240)


def _reject(message: str):
    raise HTTPException(status_code=400, detail=message)


def normalise(data_url: str) -> str:
    """Return a small, metadata-free PNG data URL, or raise 400."""
    if not data_url.startswith(PREFIXES):
        _reject("Upload the signature as a PNG or JPEG image.")
    try:
        raw = base64.b64decode(data_url.split(",", 1)[1], validate=True)
    except (binascii.Error, ValueError):
        _reject("The signature image is damaged.")
    if len(raw) > MAX_BYTES:
        _reject("The signature image is too large. Crop it closer and try again.")
    try:
        image = Image.open(io.BytesIO(raw))
        if max(image.size) > MAX_SIDE_IN:
            _reject("The signature image is too large. Crop it closer and try again.")
        image = image.convert("RGB")
    except (UnidentifiedImageError, OSError, Image.DecompressionBombError):
        _reject("That file is not a readable image.")
    image.thumbnail(MAX_SIZE_OUT)
    out = io.BytesIO()
    image.save(out, format="PNG", optimize=True)  # re-encoding drops EXIF and location data
    return "data:image/png;base64," + base64.b64encode(out.getvalue()).decode("ascii")
