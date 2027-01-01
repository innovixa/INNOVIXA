"""Writes videos.json with every upload marked as "video" or "short". No API key needed."""
import json
import re
import time
import urllib.error
import urllib.request
import xml.etree.ElementTree as ET
from pathlib import Path

CHANNEL_URL = "https://www.youtube.com/@INNOVIXA"
OUTPUT = Path("videos.json")
NS = {"a": "http://www.w3.org/2005/Atom", "yt": "http://www.youtube.com/xml/schemas/2015"}


def fetch(url, attempts=4):
    request = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
    for attempt in range(attempts):
        try:
            with urllib.request.urlopen(request, timeout=30) as response:
                return response.read()
        except urllib.error.HTTPError as error:
            if error.code not in (404, 429, 500, 502, 503, 504) or attempt == attempts - 1:
                raise
        except (urllib.error.URLError, TimeoutError):
            if attempt == attempts - 1:
                raise
        time.sleep(3 * 2 ** attempt)


def entries(query):
    root = ET.fromstring(fetch("https://www.youtube.com/feeds/videos.xml?" + query))
    for entry in root.findall("a:entry", NS):
        vid = entry.findtext("yt:videoId", namespaces=NS)
        if vid:
            yield {
                "id": vid,
                "title": entry.findtext("a:title", "INNOVIXA video", NS),
                "published": entry.findtext("a:published", "", NS)[:10],
            }


def is_short(vid):
    """A Short stays on /shorts/ID. A normal video is redirected to /watch."""
    request = urllib.request.Request(
        f"https://www.youtube.com/shorts/{vid}",
        headers={"User-Agent": "Mozilla/5.0", "Cookie": "SOCS=CAI"},
    )
    try:
        with urllib.request.urlopen(request, timeout=30) as response:
            final = response.geturl()
    except (urllib.error.URLError, TimeoutError):
        return None
    if "/shorts/" in final:
        return True
    if "/watch" in final:
        return False
    return None  # consent or error page: unknown


def main():
    saved = json.loads(OUTPUT.read_text("utf-8")) if OUTPUT.exists() else []
    known = {v["id"]: v for v in saved}

    match = re.search(r'"externalId"\s*:\s*"(UC[\w-]+)"', fetch(CHANNEL_URL).decode("utf-8", "ignore"))
    if not match:
        raise SystemExit("Could not find the channel ID")
    channel = match.group(1)

    found = {}
    # YouTube's own playlists: UULF = long videos, UUSH = Shorts.
    for prefix, kind in (("UULF", "video"), ("UUSH", "short")):
        try:
            for item in entries("playlist_id=" + prefix + channel[2:]):
                found[item["id"]] = {**item, "type": kind}
        except Exception as error:
            print(f"{kind} playlist unavailable: {error}")

    # Fallback for anything the playlists did not cover.
    try:
        for item in entries("channel_id=" + channel):
            if item["id"] in found:
                continue
            kind = known.get(item["id"], {}).get("type")
            if not kind:
                short = is_short(item["id"])
                kind = None if short is None else ("short" if short else "video")
            found[item["id"]] = {**item, **({"type": kind} if kind else {})}
    except Exception as error:
        print(f"Channel feed unavailable: {error}")

    if not found:
        raise SystemExit("Nothing fetched; keeping the existing list")

    # Keep older uploads: the feeds only return the latest 15.
    for vid, item in found.items():
        known[vid] = {**known.get(vid, {}), **item}
    videos = sorted(known.values(), key=lambda v: v.get("published", ""), reverse=True)
    videos = [{k: v[k] for k in ("id", "title", "published", "type") if k in v} for v in videos]
    OUTPUT.write_text(json.dumps(videos, indent=2, ensure_ascii=False) + "\n", "utf-8")
    print("Saved", len(videos), "videos")


if __name__ == "__main__":
    main()
