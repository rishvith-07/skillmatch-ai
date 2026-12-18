"""CPU-only Sentence Transformer inference with masked mean pooling."""

import logging
from functools import lru_cache
from pathlib import Path
from threading import Lock

import numpy as np
from app.core.config import Settings

MODEL_NAME = "all-MiniLM-L6-v2 · INT8"
WINDOW = 224
OVERLAP = 32
MAX_CHUNKS = 64


def windows(tokens: list[int]) -> list[list[int]]:
    if not tokens:
        return []
    starts = [0]
    while starts[-1] + WINDOW < len(tokens):
        starts.append(starts[-1] + WINDOW - OVERLAP)
    if len(starts) > MAX_CHUNKS:
        starts = [starts[i] for i in np.linspace(0, len(starts) - 1, MAX_CHUNKS, dtype=int)]
    return [tokens[i : i + WINDOW] for i in starts]


def masked_mean(hidden: np.ndarray, mask: np.ndarray) -> np.ndarray:
    weights = mask[:, :, None].astype(np.float32)
    means = (hidden * weights).sum(axis=1) / weights.sum(axis=1).clip(min=1)
    return means / np.linalg.norm(means, axis=1, keepdims=True).clip(min=1e-12)


def aggregate(resume: np.ndarray, job: np.ndarray) -> float | None:
    if not len(resume) or not len(job):
        return None
    # Each job window gets its closest resume window. Every job window has equal weight.
    return float((job @ resume.T).max(axis=1).mean().clip(0, 1))


class Encoder:
    def __init__(self, directory: Path, threads: int):
        import onnxruntime as ort
        from tokenizers import Tokenizer

        self.tokenizer = Tokenizer.from_file(str(directory / "tokenizer.json"))
        self.tokenizer.no_padding()
        self.tokenizer.no_truncation()
        self.start = self.tokenizer.token_to_id("[CLS]")
        self.end = self.tokenizer.token_to_id("[SEP]")
        options = ort.SessionOptions()
        options.intra_op_num_threads = threads
        options.inter_op_num_threads = 1
        options.log_severity_level = 3
        self.session = ort.InferenceSession(
            str(directory / "model.onnx"), sess_options=options, providers=["CPUExecutionProvider"]
        )
        self.lock = Lock()

    def embed(self, text: str) -> np.ndarray:
        tokens = self.tokenizer.encode(text, add_special_tokens=False).ids
        chunks = windows(tokens)
        vectors = []
        for i in range(0, len(chunks), 8):
            batch = chunks[i : i + 8]
            width = max(map(len, batch)) + 2
            ids = np.zeros((len(batch), width), dtype=np.int64)
            mask = np.zeros_like(ids)
            for k, chunk in enumerate(batch):
                ids[k, : len(chunk) + 2] = [self.start, *chunk, self.end]
                mask[k, : len(chunk) + 2] = 1
            feed = {"input_ids": ids, "attention_mask": mask, "token_type_ids": np.zeros_like(ids)}
            with self.lock:
                hidden = self.session.run(None, feed)[0]
            vectors.append(masked_mean(hidden, mask))
        return np.concatenate(vectors) if vectors else np.empty((0, 384), dtype=np.float32)


@lru_cache(maxsize=2)
def load(directory: Path, threads: int) -> Encoder | None:
    if not all((directory / file).is_file() for file in ("model.onnx", "tokenizer.json")):
        return None
    try:
        return Encoder(directory, threads)
    except Exception as exc:
        logging.getLogger(__name__).warning("Semantic model unavailable (%s)", type(exc).__name__)
        return None


_load_lock = Lock()


def encoder(settings: Settings) -> Encoder | None:
    if not settings.semantic_enabled:
        return None
    with _load_lock:
        return load(settings.model_dir, settings.cpu_threads)


def semantic_scores(resume: str, jobs: list[str], settings: Settings) -> list[float | None]:
    model = encoder(settings)
    if model:
        try:
            resume_vectors = model.embed(resume)
            return [aggregate(resume_vectors, model.embed(job)) for job in jobs]
        except Exception as exc:
            logging.getLogger(__name__).warning(
                "Semantic inference failed (%s)", type(exc).__name__
            )
    return [None] * len(jobs)
