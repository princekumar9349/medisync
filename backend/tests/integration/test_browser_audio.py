"""Recordings made by web browsers must be accepted."""
import asyncio
import io

from fastapi import HTTPException, UploadFile
from starlette.datastructures import Headers

from security.upload_validator import validate_upload


def _upload(name, content_type):
    return UploadFile(io.BytesIO(b"x" * 100), filename=name, headers=Headers({"content-type": content_type}))


def test_browser_audio_types_are_accepted():
    for name, content_type in [("voice.webm", "audio/webm;codecs=opus"), ("voice.webm", "audio/mp4"),
                               ("voice.m4a", "audio/m4a")]:
        _, data = asyncio.run(validate_upload(_upload(name, content_type)))
        assert data


def test_other_types_are_still_refused():
    for name, content_type in [("a.exe", "audio/webm"), ("a.html", "text/html"), ("a.png", "image/jpeg")]:
        try:
            asyncio.run(validate_upload(_upload(name, content_type)))
        except HTTPException as e:
            assert e.status_code == 400
        else:
            raise AssertionError(f"accepted {name} {content_type}")
