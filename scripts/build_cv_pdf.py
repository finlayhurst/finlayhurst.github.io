#!/usr/bin/env python3
"""Generate assets/pdf/Finlay_Hurst_CV.pdf from cv/index.html and strip PDF metadata."""

from pathlib import Path
import re
import subprocess
import sys
import tempfile

ROOT = Path(__file__).resolve().parent.parent
CV_HTML = ROOT / "cv" / "index.html"
CV_PDF = ROOT / "assets" / "pdf" / "Finlay_Hurst_CV.pdf"
CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"


def strip_pdf_info(pdf_path: Path) -> None:
    """Blank standard PDF Info strings in-place, preserving exact byte offsets."""
    data = pdf_path.read_bytes()
    for key in (
        b"/Creator",
        b"/Producer",
        b"/Author",
        b"/Title",
        b"/Subject",
        b"/Keywords",
        b"/CreationDate",
        b"/ModDate",
        b"/PTEX.Fullbanner",
    ):
        pattern = re.compile(re.escape(key) + rb"(\s*)\((?:\\.|[^\\)])*\)")

        def _blank(match: re.Match[bytes]) -> bytes:
            full = match.group(0)
            ws = match.group(1)
            prefix = key + ws + b"("
            pad_len = len(full) - len(prefix) - 1
            return prefix + (b" " * max(pad_len, 0)) + b")"

        data = pattern.sub(_blank, data)
    pdf_path.write_bytes(data)


def main() -> int:
    CV_PDF.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(prefix="chrome-cv-") as tmpdir:
        cmd = [
            CHROME,
            "--headless=new",
            "--disable-gpu",
            f"--user-data-dir={tmpdir}",
            "--no-pdf-header-footer",
            f"--print-to-pdf={CV_PDF}",
            CV_HTML.as_uri(),
        ]
        subprocess.run(cmd, check=True)
    strip_pdf_info(CV_PDF)
    print(f"Generated {CV_PDF} ({CV_PDF.stat().st_size:,} bytes)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
