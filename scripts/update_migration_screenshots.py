"""Refresh the report's screenshot gallery from scripts/compare_frontends.cjs output."""
import argparse
from html import escape
from pathlib import Path
import re

ROOT = Path(__file__).resolve().parents[1]
REPORT = ROOT / "docs/frontend-migration-report.html"
ASSETS = REPORT.parent / "migration-screenshots"
START = "<!-- migration-screenshots:start -->"
END = "<!-- migration-screenshots:end -->"


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("gallery", type=Path)
    parser.add_argument("baseline")
    parser.add_argument("candidate")
    parser.add_argument("cases", nargs="+", metavar="CASE=Caption")
    args = parser.parse_args()
    report = REPORT.read_text(encoding="utf-8")
    if report.count(START) != 1 or report.count(END) != 1:
        parser.error("Expected one screenshot gallery in the HTML report")
    rows = []
    files = {}
    for case in args.cases:
        key, sep, caption = case.partition("=")
        if not re.fullmatch(r"[a-z0-9_-]+", key) or not sep or not caption.strip():
            parser.error("Expected a comparison case ID and a caption")
        figures = []
        for suffix, name, ref in [("before", "Before", args.baseline), ("after", "After", args.candidate)]:
            filename = f"{key}-{suffix}.png"
            image = (args.gallery / filename).read_bytes()
            if not image.startswith(b"\x89PNG\r\n\x1a\n"):
                parser.error(f"Invalid PNG: {filename}")
            files[filename] = image
            url = "migration-screenshots/" + filename
            label = escape(f"{name} · {ref}")
            alt = escape(f"{caption} ({name.lower()})", quote=True)
            figures.append(f'<figure><figcaption>{label}</figcaption><a href="{url}">'
                           f'<img loading="lazy" src="{url}" alt="{alt}"></a></figure>')
        rows.append(f'<details><summary>{escape(caption)}</summary><div class="comparison">'
                    + "".join(figures) + "</div></details>")
    section = ('<section><h2>Before and after screenshots</h2>'
               '<p>Each pair shows the same fixture, language and viewport in the two running builds. '
               'Select an image to see its original resolution.</p>' + "\n".join(rows) + "</section>")
    ASSETS.mkdir(exist_ok=True)
    for filename, image in files.items():
        (ASSETS / filename).write_bytes(image)
    before, rest = report.split(START)
    _, after = rest.split(END)
    REPORT.write_text(before + START + "\n" + section + "\n" + END + after, encoding="utf-8")


if __name__ == "__main__":
    main()
