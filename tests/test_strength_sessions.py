"""Strength-session guide: the JSON the coach edits + the picture route.

The image route reads files from disk by a name taken from the URL, so
the name check is the part that must not regress: only plain image
filenames inside `exercise-images/` may be served.
"""

import json
import os

import pytest

from backend import api_server
from backend.data_processor import DataProcessor


@pytest.fixture
def dp(tmp_path):
    proc = DataProcessor(data_dir=str(tmp_path))
    os.makedirs(proc.paths["exercise_images"], exist_ok=True)
    return proc


def _write(dp, payload):
    with open(dp.paths["strength_sessions"], "w") as f:
        json.dump(payload, f, ensure_ascii=False)


def _image(dp, name, body=b"\xff\xd8\xff\xe0jpeg"):
    path = os.path.join(dp.paths["exercise_images"], name)
    with open(path, "wb") as f:
        f.write(body)
    return path


def test_missing_file_gives_empty_guide(dp):
    assert dp.list_strength_sessions() == {"updated": None, "note": None, "sessions": []}


def test_malformed_file_gives_empty_guide(dp):
    with open(dp.paths["strength_sessions"], "w") as f:
        f.write("[1, 2")
    assert dp.list_strength_sessions()["sessions"] == []
    _write(dp, ["not", "a", "dict"])
    assert dp.list_strength_sessions()["sessions"] == []


def test_shape_and_only_existing_images(dp):
    _image(dp, "squat-1.jpg")
    _write(dp, {
        "updated": "2026-12-02",
        "sessions": [{
            "key": "A", "title": "力量 A", "focus": "重量", "duration_min": 40,
            "exercises": [
                {"key": "squat", "name": "深蹲", "dose": "3×6", "cues": ["蹲到底", ""],
                 "images": ["squat-1.jpg", "squat-2.jpg", "../secret.jpg"]},
                {"dose": "no name → skipped"},
            ],
        }, {"title": "no key → skipped"}],
    })
    out = dp.list_strength_sessions()
    assert out["updated"] == "2026-12-02"
    (sess,) = out["sessions"]
    assert (sess["key"], sess["duration_min"], sess["duration_unit"], sess["duration_display"]) == ("A", 40, "min", "40 min")
    assert sess["exercise_count"] == 1
    (ex,) = sess["exercises"]
    assert ex["cues"] == ["蹲到底"]
    assert ex["image_note"] is None
    # squat-2.jpg is not on disk, ../secret.jpg is not a plain filename
    assert ex["images"] == [{"file": "squat-1.jpg", "url": "/api/exercise-images/squat-1.jpg"}]


@pytest.mark.parametrize("name", [
    "../planned_workouts.json", "..%2Fx.jpg", "/etc/passwd", ".hidden.jpg",
    "a/b.jpg", "notes.txt", "x.jpg.exe", "", "nope.jpg",
])
def test_image_path_rejects_anything_but_plain_existing_images(dp, name):
    assert dp.exercise_image_path(name) is None


def test_image_path_rejects_symlink_escaping_the_folder(dp, tmp_path):
    outside = tmp_path / "outside.jpg"
    outside.write_bytes(b"x")
    os.symlink(outside, os.path.join(dp.paths["exercise_images"], "link.jpg"))
    assert dp.exercise_image_path("link.jpg") is None


def test_image_path_accepts_plain_image(dp):
    path = _image(dp, "pogo-1.svg", b"<svg/>")
    assert dp.exercise_image_path("pogo-1.svg") == os.path.realpath(path)


def test_uppercase_extension_is_listed_and_served(client, dp, monkeypatch):
    """Codex P2 on #128: `squat.JPG` used to be dropped silently."""
    _image(dp, "IMG_1234.JPG")
    assert dp.exercise_image_path("IMG_1234.JPG")
    _write(dp, {"sessions": [{"key": "A", "exercises": [{"name": "深蹲", "images": ["IMG_1234.JPG"]}]}]})
    assert dp.list_strength_sessions()["sessions"][0]["exercises"][0]["images"][0]["file"] == "IMG_1234.JPG"
    monkeypatch.setattr(api_server, "processor", dp)
    r = client.get("/api/exercise-images/IMG_1234.JPG")
    assert r.status_code == 200 and r.headers["content-type"] == "image/jpeg"


def test_endpoints(client, dp, monkeypatch):
    _image(dp, "squat-1.jpg")
    _image(dp, "pogo-1.svg", b"<svg xmlns='http://www.w3.org/2000/svg'/>")
    _write(dp, {"sessions": [{"key": "A", "exercises": [{"name": "深蹲", "images": ["squat-1.jpg"]}]}]})
    monkeypatch.setattr(api_server, "processor", dp)

    body = client.get("/api/strength-sessions").json()
    assert body["sessions"][0]["exercises"][0]["images"][0]["url"] == "/api/exercise-images/squat-1.jpg"

    r = client.get("/api/exercise-images/squat-1.jpg")
    assert r.status_code == 200 and r.headers["content-type"] == "image/jpeg"
    assert r.headers["x-content-type-options"] == "nosniff"

    r = client.get("/api/exercise-images/pogo-1.svg")
    assert r.status_code == 200 and r.headers["content-type"].startswith("image/svg+xml")
    assert "default-src 'none'" in r.headers["content-security-policy"]

    assert client.get("/api/exercise-images/missing.jpg").status_code == 404
    assert client.get("/api/exercise-images/..%2F..%2Fmanual_inputs%2Fstrength_sessions.json").status_code == 404
