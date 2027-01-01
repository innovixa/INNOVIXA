"""Copies the website to an output folder and builds projects.json / apps.json from folders."""
import json
import re
import shutil
import sys
import zipfile
from pathlib import Path
from urllib.parse import quote

ROOT = Path(__file__).resolve().parent.parent
IMAGES = {".png", ".jpg", ".jpeg", ".webp", ".gif", ".svg"}
SKIP = {".git", ".github", "scripts", "backend", "_site", "README.md", "SETUP.md"}


def read_info(folder):
    """info.txt: 'key: value' lines, a blank line, then a free description."""
    info, body = {}, []
    path = folder / "info.txt"
    if path.exists():
        in_body = False
        for line in path.read_text("utf-8-sig", errors="replace").splitlines():
            match = re.match(r"^\s*([A-Za-z_]+)\s*:\s*(.*)$", line)
            if match and not in_body:
                info[match.group(1).lower()] = match.group(2).strip()
            elif line.strip() or in_body:
                in_body = True
                body.append(line)
    if body:
        info["description"] = "\n".join(body).strip()
    return info


def url(path, base):
    return quote(path.relative_to(base).as_posix())


def collect(kind, out):
    items, base = [], out / kind
    if not base.is_dir():
        return items
    for folder in sorted(base.iterdir()):
        if not folder.is_dir() or folder.name.startswith(("_", ".")):
            continue
        info = read_info(folder)
        files = sorted(
            p for p in folder.rglob("*")
            if p.is_file() and p.name != "info.txt" and not any(x.startswith(".") for x in p.relative_to(folder).parts)
        )
        top_images = [p for p in files if p.parent == folder and p.suffix.lower() in IMAGES]
        icon = next((p for p in top_images if p.stem.lower() in ("icon", "photo", "cover")), None)
        icon = icon or (top_images[0] if top_images else None)
        slug = re.sub(r"[^\w-]+", "-", folder.name.lower()).strip("-") or "item"
        item = {
            **info,
            "slug": slug,
            "title": info.get("title") or folder.name.replace("-", " ").replace("_", " "),
            "icon": url(icon, out) if icon else "",
            "files": [
                {"name": p.relative_to(folder).as_posix(), "url": url(p, out), "size": p.stat().st_size}
                for p in files if p != icon
            ],
        }
        if kind == "projects" and item["files"]:
            (out / "downloads").mkdir(exist_ok=True)
            with zipfile.ZipFile(out / "downloads" / f"{slug}.zip", "w", zipfile.ZIP_DEFLATED) as archive:
                for p in files:
                    archive.write(p, p.relative_to(folder))
            item["zip"] = f"downloads/{quote(slug)}.zip"
        items.append(item)
    return items


def main():
    out = (ROOT / (sys.argv[1] if len(sys.argv) > 1 else "_site")).resolve()
    if out == ROOT or out in ROOT.parents:
        raise SystemExit("Output must be its own folder")
    shutil.rmtree(out, ignore_errors=True)
    shutil.copytree(ROOT, out, ignore=lambda d, names: [n for n in names if Path(d) == ROOT and (n in SKIP or n == out.name)])
    for kind in ("projects", "apps"):
        items = collect(kind, out)
        (out / f"{kind}.json").write_text(json.dumps(items, indent=2, ensure_ascii=False), "utf-8")
        print(kind, len(items))


if __name__ == "__main__":
    main()
