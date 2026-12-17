"""Package an extension folder into an .xpi file.

Usage:
    python tools/pack.py tools/diagnostic dist/mayfly-diagnostic.xpi

Only regular files inside the folder are added; hidden files are skipped.
"""

import sys
import zipfile
from pathlib import Path


def pack(src: Path, out: Path) -> list[str]:
    if not (src / "manifest.json").is_file():
        raise SystemExit(f"{src} has no manifest.json")
    out.parent.mkdir(parents=True, exist_ok=True)
    names = []
    with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED) as z:
        for path in sorted(src.rglob("*")):
            rel = path.relative_to(src)
            if path.is_file() and not any(part.startswith(".") for part in rel.parts):
                z.write(path, rel.as_posix())
                names.append(rel.as_posix())
    return names


if __name__ == "__main__":
    if len(sys.argv) != 3:
        raise SystemExit(__doc__)
    files = pack(Path(sys.argv[1]), Path(sys.argv[2]))
    print(f"{sys.argv[2]}: {len(files)} files")
    for name in files:
        print("  " + name)
