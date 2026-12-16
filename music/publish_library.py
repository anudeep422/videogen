"""Put a finished track into VideoGen's music library (docs/library), newest first,
keeping the newest MAX_TRACKS. Run by the "Create music" workflow after make_music.py.

    python music/publish_library.py dist docs/library
"""
from __future__ import annotations

import json
import shutil
import subprocess
import sys
import time
from pathlib import Path

MAX_TRACKS = 30


def main(dist: str, library: str) -> None:
    dist, lib = Path(dist), Path(library)
    info = json.loads((dist / "info.json").read_text())
    tid = time.strftime("%Y%m%d-%H%M%S", time.gmtime())
    folder = lib / tid
    folder.mkdir(parents=True, exist_ok=True)
    mp3 = next(dist.glob("*.mp3"))
    # a smaller copy for the app (160 kbit/s is plenty for video soundtracks)
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", str(mp3), "-codec:a", "libmp3lame", "-b:a", "160k",
                    str(folder / "music.mp3")], check=True)
    entry = {"id": tid, "title": info["title"], "style": info["style"], "seconds": info["seconds"], "seed": info["seed"],
             "playlist": info.get("playlist", False), "options": info.get("options", {}),
             "created": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()), "mp3": f"{tid}/music.mp3"}
    mids = list(dist.glob("*.mid"))
    if mids:
        shutil.copy(mids[0], folder / "music.mid")
        entry["mid"] = f"{tid}/music.mid"
    cover = dist / "cover.jpg"
    if cover.exists():
        from PIL import Image
        Image.open(cover).convert("RGB").resize((640, 360)).save(folder / "cover.jpg", quality=82)
        entry["cover"] = f"{tid}/cover.jpg"
    if (dist / "notes.md").exists():
        notes = (dist / "notes.md").read_text()
        if "```" in notes:
            entry["chapters"] = notes.split("```")[1].strip()
    index_file = lib / "index.json"
    tracks = json.loads(index_file.read_text()).get("tracks", []) if index_file.exists() else []
    tracks = [entry] + [t for t in tracks if t.get("id") != tid]
    for old in tracks[MAX_TRACKS:]:                         # keep the app light: drop the oldest
        shutil.rmtree(lib / old["id"], ignore_errors=True)
    tracks = tracks[:MAX_TRACKS]
    index_file.write_text(json.dumps({"updated": entry["created"], "tracks": tracks}, ensure_ascii=False, indent=1))
    print(json.dumps(entry, ensure_ascii=False, indent=1))


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])
