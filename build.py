"""Assemble the public Pages site without including character or rules data."""

import json
import os
from argparse import ArgumentParser
from pathlib import Path
from shutil import copyfile
from urllib.parse import urlsplit

SOURCE = Path(__file__).resolve().parent / "src"


def build(output, api_url, google_client_id):
    page = (SOURCE / "index.html").read_text(encoding="utf-8")
    for name in ("character", "spells"):
        fragment = (SOURCE / f"{name}.html").read_text(encoding="utf-8")
        page = page.replace(f"<!-- {name.upper()} -->", fragment, 1)
    config = json.dumps({"apiBase": api_url.rstrip("/"), "googleClientId": google_client_id})
    page = page.replace("<!-- CONFIG -->", config.replace("<", r"\u003c"), 1)
    output.mkdir(parents=True, exist_ok=True)
    (output / "index.html").write_text(page, encoding="utf-8")
    for source in SOURCE.iterdir():
        if source.suffix in {".js", ".css"}:
            copyfile(source, output / source.name)


if __name__ == "__main__":
    parser = ArgumentParser(description=__doc__)
    parser.add_argument("--output", type=Path, default=Path("dist"))
    args = parser.parse_args()
    api_url = os.environ.get("DND_API_URL", "")
    google_client_id = os.environ.get("GOOGLE_CLIENT_ID", "")
    url = urlsplit(api_url)
    if url.scheme != "https" or not url.hostname or url.username or url.password or url.query or url.fragment:
        parser.error("set DND_API_URL to the HTTPS API address")
    if not google_client_id.endswith(".apps.googleusercontent.com"):
        parser.error("set GOOGLE_CLIENT_ID to the Google OAuth web client ID")
    build(args.output, api_url, google_client_id)
