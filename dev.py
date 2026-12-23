"""Serve the D&D frontend locally with the same sign-in as GitHub Pages."""

import os
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from tempfile import TemporaryDirectory

from build import build

with TemporaryDirectory(prefix="dnd-site-") as directory:
    build(Path(directory), os.environ.get("DND_API_URL", ""), os.environ.get("GOOGLE_CLIENT_ID", ""))
    handler = partial(SimpleHTTPRequestHandler, directory=directory)
    with ThreadingHTTPServer(("127.0.0.1", 8000), handler) as server:
        print("D&D: http://127.0.0.1:8000/", flush=True)
        server.serve_forever()
