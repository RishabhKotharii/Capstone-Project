"""Make paper images quick for pdfLaTeX (and the free Overleaf compile limit).

pdfLaTeX copies a plain 8-bit RGB PNG into the PDF almost instantly, but it has to decode
every pixel of a PNG with transparency, 16-bit colour or interlacing, which is slow for
large screenshots. This script removes transparency (on a white background), converts to
8-bit RGB, shrinks anything wider than 1600 px and saves a plain PNG with the same name.

Usage (from this folder):
    python3 prepare_images.py my-images overleaf-images
Then upload everything in overleaf-images/ to Overleaf.
"""
import sys
from pathlib import Path

from PIL import Image

MAX_WIDTH = 1600


def prepare(src: Path, dst: Path) -> None:
    im = Image.open(src)
    if im.mode in ("RGBA", "LA", "P"):
        im = im.convert("RGBA")
        flat = Image.new("RGB", im.size, "white")
        flat.paste(im, mask=im.getchannel("A"))
        im = flat
    else:
        im = im.convert("RGB")
    if im.width > MAX_WIDTH:
        im = im.resize((MAX_WIDTH, round(im.height * MAX_WIDTH / im.width)), Image.LANCZOS)
    out = dst / (src.stem + ".png")
    im.save(out, "PNG", optimize=True)
    print(f"{src.name}: {src.stat().st_size // 1024} KB -> {out.name}: {out.stat().st_size // 1024} KB, {im.width}x{im.height}")


def main() -> None:
    if len(sys.argv) != 3:
        sys.exit("usage: python3 prepare_images.py <input folder> <output folder>")
    src_dir, dst_dir = Path(sys.argv[1]), Path(sys.argv[2])
    dst_dir.mkdir(parents=True, exist_ok=True)
    files = [p for p in sorted(src_dir.iterdir()) if p.suffix.lower() in (".png", ".jpg", ".jpeg")]
    if not files:
        sys.exit(f"no .png or .jpg files in {src_dir}")
    for p in files:
        prepare(p, dst_dir)


if __name__ == "__main__":
    main()
