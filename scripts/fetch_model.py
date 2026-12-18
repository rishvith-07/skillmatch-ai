"""Install the optional, pinned MiniLM export. Run from any directory."""

import argparse
import hashlib
import os
import time
from http.client import IncompleteRead
from pathlib import Path
from tempfile import NamedTemporaryFile
from urllib.error import URLError
from urllib.request import urlopen

ROOT = Path(__file__).resolve().parents[1]
REVISION = "1110a243fdf4706b3f48f1d95db1a4f5529b4d41"
URL = f"https://huggingface.co/sentence-transformers/all-MiniLM-L6-v2/resolve/{REVISION}"
FILES = {
    "model.onnx": (
        "onnx/model_quint8_avx2.onnx",
        "b941bf19f1f1283680f449fa6a7336bb5600bdcd5f84d10ddc5cd72218a0fd21",
    ),
    "tokenizer.json": (
        "tokenizer.json",
        "be50c3628f2bf5bb5e3a7f17b1f74611b2561a3a27eeab05e5aa30f411572037",
    ),
}


def digest(path: Path) -> str:
    with path.open("rb") as stream:
        return hashlib.file_digest(stream, "sha256").hexdigest()


def fetch(directory: Path) -> None:
    directory.mkdir(parents=True, exist_ok=True)
    for name, (source, checksum) in FILES.items():
        dest = directory / name
        if dest.is_file() and digest(dest) == checksum:
            print(f"Verified {name}")
            continue
        with NamedTemporaryFile(dir=directory, delete=False) as stream:
            temp = Path(stream.name)
        try:
            for attempt in range(3):
                try:
                    with (
                        urlopen(f"{URL}/{source}", timeout=60) as response,
                        temp.open("wb") as output,
                    ):
                        while block := response.read(1024 * 256):
                            output.write(block)
                    break
                except (URLError, TimeoutError, IncompleteRead, ConnectionError) as exc:
                    if attempt == 2:
                        raise SystemExit(
                            f"Could not download {name} ({type(exc).__name__}). Retry when online."
                        ) from None
                    time.sleep(2**attempt)
            if digest(temp) != checksum:
                raise ValueError(f"Unexpected SHA256 for {name}. Download discarded.")
            temp.replace(dest)
            print(f"Installed {name}")
        finally:
            temp.unlink(missing_ok=True)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--configured", action="store_true", help="Honor the local development .env"
    )
    if parser.parse_args().configured:
        from dotenv import load_dotenv

        load_dotenv(ROOT / ".env")
        if os.environ.get("SEMANTIC_ENABLED", "true").lower() in ("false", "off", "0", "no"):
            raise SystemExit(0)
    fetch(Path(os.environ.get("MODEL_DIR", ROOT / "models-cache")))
