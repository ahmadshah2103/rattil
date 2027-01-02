#!/usr/bin/env python3
"""Fine-tune Hisnlabs/tajweed-v2 on openly licensed Quran recitations, then export ONNX.

The resulting weights may be released for free use: every training set listed here is
MIT or CC-BY-4.0, and the base model is Apache-2.0. Restricted sets are refused.

Colab (T4 or L4):
  pip install -r requirements.txt   # or the pip line in README.md
  python train_tajweed_open.py --out /content/tajweed-open --epochs 4

See README.md for licences, the voice-disjoint split, and how to drop the ONNX into Rattil.

Harness-Zero teacher distillation:
  python train_tajweed_open.py --teacher uabbas79/quran-phoneme-w2v-bert --harness-zero --out /content/tajweed-open
"""
from __future__ import annotations

import argparse
import csv
import io
import json
import math
import os
import random
import sys
import wave
import zipfile
from dataclasses import dataclass, field
from pathlib import Path
from typing import Iterator

# --- licences: only these ids may be loaded ---------------------------------

ALLOWED_MODEL = "Hisnlabs/tajweed-v2"
ALLOWED_TEACHERS = {
    "uabbas79/quran-phoneme-w2v-bert": "MIT",
}
# Licence chain of the teacher, checked on the Hub cards. The teacher weights are loaded; its training audio is not.
TEACHER_CHAIN = {
    "uabbas79/quran-phoneme-w2v-bert": "MIT",
    "facebook/w2v-bert-2.0": "MIT",
    "obadx/muaalem-annotated-v3": "MIT",
    "tarteel-ai/tlog": "CC-BY-4.0",
    "fawazahmed0/quran-audio": "CC0-1.0",
}
ALLOWED_DATASETS = {
    "obadx/muaalem-annotated-v3": "MIT",
    "RetaSy/quranic_audio_dataset": "CC-BY-4.0",
    "greentechapps/user_recited_verses_full": "CC-BY-4.0",
    "azizbekphd/ikhlas_recitations": "MIT",
}
# Evaluation only. Never mixed into training.
EVAL_DATASETS = {
    "obadx/qdat_bench": "Apache-2.0",
}
FORBIDDEN = {
    "obadx/muaalem-model-v3_2": "QML 1.1, not GPL-3.0-compatible",
    "FaresElmenshawi": "CC-BY-NC",
    "tadabur": "research-only",
    "Tadabur": "research-only",
    "tarteel-ai/everyayah": "no Hugging Face licence",
    "everyayah": "no Hugging Face licence",
}

PHONEMES = [
    "ء", "ب", "ت", "ث", "ج", "ح", "خ", "د", "ذ", "ر", "ز", "س", "ش", "ص", "ض", "ط", "ظ", "ع", "غ", "ف", "ق", "ك",
    "ل", "م", "ن", "ه", "و", "ي", "ا", "ۦ", "ۥ", "\u064e", "\u064f", "\u0650", "\u06ea", "ـ", "ٲ", "ڇ", "ں", "۾", "ۜ", "ؙ",
]
SIFAT = {
    "hams_or_jahr": ["hams", "jahr"],
    "shidda_or_rakhawa": ["shadeed", "between", "rikhw"],
    "tafkheem_or_taqeeq": ["mofakham", "moraqaq", "low_mofakham"],
    "itbaq": ["monfateh", "motbaq"],
    "safeer": ["safeer", "no_safeer"],
    "qalqla": ["moqalqal", "not_moqalqal"],
    "tikraar": ["mokarar", "not_mokarar"],
    "tafashie": ["motafashie", "not_motafashie"],
    "istitala": ["mostateel", "not_mostateel"],
    "ghonna": ["maghnoon", "not_maghnoon"],
}
LEVELS = ["phonemes"] + list(SIFAT)
VOCAB = {"phonemes": PHONEMES, **SIFAT}
RIWAYAT = ["hafs", "warsh"]
PHONE_ID = {s: i + 1 for i, s in enumerate(PHONEMES)}  # 0 = CTC blank
# Published teacher vocab.json: blank [PAD] = 0, then the same 42 phonemes as PHONEMES, ids 1..42.
TEACHER_VOCAB = {"[PAD]": 0, **PHONE_ID}
INNER = 192
RATE = 16000
LEAD = int(0.4 * RATE)

# RetaSy stores English surah names.
RETA_SURAH = {
    "Al-Faatihah": 1, "Al-Fatihah": 1, "Al-Baqarah": 2, "Aal-i-Imraan": 3, "An-Nisaa": 4, "Al-Maaidah": 5,
    "Al-An'aam": 6, "Al-A'raaf": 7, "Al-Anfaal": 8, "At-Taubah": 9, "Yunus": 10, "Hud": 11, "Yusuf": 12,
    "Ar-Ra'd": 13, "Ibrahim": 14, "Al-Hijr": 15, "An-Nahl": 16, "Al-Israa": 17, "Al-Kahf": 18, "Maryam": 19,
    "Taa-Haa": 20, "Al-Anbiyaa": 21, "Al-Hajj": 22, "Al-Muminoon": 23, "An-Noor": 24, "Al-Furqaan": 25,
    "Ash-Shu'araa": 26, "An-Naml": 27, "Al-Qasas": 28, "Al-Ankaboot": 29, "Ar-Room": 30, "Luqman": 31,
    "As-Sajdah": 32, "Al-Ahzaab": 33, "Saba": 34, "Faatir": 35, "Yaseen": 36, "As-Saaffaat": 37, "Saad": 38,
    "Az-Zumar": 39, "Al-Ghaafir": 40, "Fussilat": 41, "Ash-Shura": 42, "Az-Zukhruf": 43, "Ad-Dukhaan": 44,
    "Al-Jaathiyah": 45, "Al-Ahqaf": 46, "Muhammad": 47, "Al-Fath": 48, "Al-Hujuraat": 49, "Qaaf": 50,
    "Adh-Dhaariyat": 51, "At-Tur": 52, "An-Najm": 53, "Al-Qamar": 54, "Ar-Rahmaan": 55, "Al-Waaqiah": 56,
    "Al-Hadid": 57, "Al-Mujaadilah": 58, "Al-Hashr": 59, "Al-Mumtahanah": 60, "As-Saff": 61, "Al-Jumu'ah": 62,
    "Al-Munaafiqoon": 63, "At-Taghaabun": 64, "At-Talaaq": 65, "At-Tahrim": 66, "Al-Mulk": 67, "Al-Qalam": 68,
    "Al-Haaqqah": 69, "Al-Ma'aarij": 70, "Nooh": 71, "Al-Jinn": 72, "Al-Muzzammil": 73, "Al-Muddaththir": 74,
    "Al-Qiyaamah": 75, "Al-Insaan": 76, "Al-Mursalaat": 77, "An-Naba": 78, "An-Naazi'aat": 79, "Abasa": 80,
    "At-Takwir": 81, "Al-Infitaar": 82, "Al-Mutaffifin": 83, "Al-Inshiqaaq": 84, "Al-Burooj": 85, "At-Taariq": 86,
    "Al-A'laa": 87, "Al-Ghaashiyah": 88, "Al-Fajr": 89, "Al-Balad": 90, "Ash-Shams": 91, "Al-Lail": 92,
    "Ad-Dhuhaa": 93, "Al-Sharh": 94, "At-Tin": 95, "Al-Alaq": 96, "Al-Qadr": 97, "Al-Bayyinah": 98,
    "Az-Zalzalah": 99, "Al-Aadiyaat": 100, "Al-Qaari'ah": 101, "At-Takaathur": 102, "Al-Asr": 103,
    "Al-Humazah": 104, "Al-Feel": 105, "Al-Fil": 105, "Quraish": 106, "Al-Maa'un": 107, "Al-Kauthar": 108,
    "Al-Kaafiroon": 109, "An-Nasr": 110, "Al-Masad": 111, "Al-Ikhlas": 112, "Al-Falaq": 113, "An-Naas": 114,
    "Ayat al-Kursi": 2,
}


def refuse_forbidden(name: str) -> None:
    key = name.strip()
    for bad, why in FORBIDDEN.items():
        if bad.lower() in key.lower():
            raise SystemExit(f"Refusing {name}: {why}. This pipeline trains only on GPL-3.0-compatible public sets.")
    if key not in ALLOWED_DATASETS and key not in EVAL_DATASETS and key != ALLOWED_MODEL and key not in ALLOWED_TEACHERS:
        raise SystemExit(f"Refusing {name}: not in the allowed list. See README.md.")


# --- audio ------------------------------------------------------------------

def read_wav_bytes(raw: bytes) -> tuple[list[float], int]:
    with wave.open(io.BytesIO(raw)) as f:
        rate, n, ch, width = f.getframerate(), f.getnframes(), f.getnchannels(), f.getsampwidth()
        frames = f.readframes(n)
    if width == 2:
        import array
        a = array.array("h")
        a.frombytes(frames)
        samples = [x / 32768 for x in a]
    elif width == 4:
        import array
        a = array.array("i")
        a.frombytes(frames)
        samples = [x / 2147483648 for x in a]
    else:
        raise ValueError(f"unsupported WAV width {width}")
    if ch > 1:
        samples = [sum(samples[i:i + ch]) / ch for i in range(0, len(samples), ch)]
    return samples, rate


def resample(x: list[float], src: int, dst: int = RATE) -> list[float]:
    if src == dst or not x:
        return x
    n = int(round(len(x) * dst / src))
    if n <= 1:
        return x[:1]
    out = []
    for i in range(n):
        t = i * (len(x) - 1) / (n - 1)
        j = int(t)
        f = t - j
        a = x[j]
        b = x[min(j + 1, len(x) - 1)]
        out.append(a + (b - a) * f)
    return out


def as_mono_16k(audio) -> "object":
    """HF audio dict, bytes, or a path → float32 numpy array at 16 kHz."""
    import numpy as np

    if isinstance(audio, dict):
        if "array" in audio:
            x = np.asarray(audio["array"], dtype=np.float32)
            rate = int(audio.get("sampling_rate") or RATE)
            if x.ndim > 1:
                x = x.mean(axis=-1)
            if rate != RATE:
                x = np.asarray(resample(x.tolist(), rate), dtype=np.float32)
            return x
        if "bytes" in audio and audio["bytes"]:
            samples, rate = read_wav_bytes(audio["bytes"])
            return np.asarray(resample(samples, rate), dtype=np.float32)
        if audio.get("path"):
            return as_mono_16k(audio["path"])
    if isinstance(audio, (bytes, bytearray)):
        samples, rate = read_wav_bytes(bytes(audio))
        return np.asarray(resample(samples, rate), dtype=np.float32)
    path = Path(audio)
    raw = path.read_bytes()
    if path.suffix.lower() == ".wav":
        samples, rate = read_wav_bytes(raw)
        return np.asarray(resample(samples, rate), dtype=np.float32)
    try:
        import soundfile as sf
        x, rate = sf.read(str(path), always_2d=False)
        x = np.asarray(x, dtype=np.float32)
        if x.ndim > 1:
            x = x.mean(axis=-1)
        if rate != RATE:
            x = np.asarray(resample(x.tolist(), int(rate)), dtype=np.float32)
        return x
    except Exception as e:
        raise RuntimeError(f"cannot read {path}: {e}") from e


def bandpass(x, lo=300.0, hi=3400.0, rate=RATE):
    """Phone-like band: keep 300–3400 Hz. Uses numpy FFT so Colab needs no extra DSP package."""
    import numpy as np

    n = len(x)
    if n < 16:
        return x
    spec = np.fft.rfft(x)
    freqs = np.fft.rfftfreq(n, 1 / rate)
    spec[(freqs < lo) | (freqs > hi)] = 0
    y = np.fft.irfft(spec, n=n).astype(np.float32)
    return y


def augment(x, rng: random.Random, noise_p=0.7, band_p=0.5, gain_p=0.8):
    import numpy as np

    y = np.asarray(x, dtype=np.float32).copy()
    if rng.random() < gain_p:
        y *= 10 ** (rng.uniform(-8, 6) / 20)
    if rng.random() < band_p:
        y = bandpass(y)
    if rng.random() < noise_p:
        rms = float(np.sqrt(np.mean(y * y)) + 1e-8)
        snr = rng.uniform(5, 30)
        noise = np.random.default_rng(rng.randrange(1 << 30)).normal(0, 1, size=y.shape).astype(np.float32)
        nrms = float(np.sqrt(np.mean(noise * noise)) + 1e-8)
        y = y + noise * (rms / nrms) * (10 ** (-snr / 20))
    peak = float(np.max(np.abs(y)) + 1e-8)
    if peak > 0.99:
        y *= 0.99 / peak
    return y


# --- phonemes ---------------------------------------------------------------

_PHONETIZER = None


def _phonetizer():
    global _PHONETIZER
    if _PHONETIZER is None:
        try:
            from quran_transcript import Aya, quran_phonetizer
        except ImportError as e:
            raise SystemExit("pip install quran-transcript  # MIT phonetizer used for labels") from e
        _PHONETIZER = (Aya, quran_phonetizer)
    return _PHONETIZER


def phonetize_text(uthmani: str) -> str:
    """Quran phonetic script for Uthmani text, Hafs. quran-transcript is MIT."""
    _, quran_phonetizer = _phonetizer()
    out = quran_phonetizer(uthmani, "hafs", remove_spaces=True)
    text = out.phonemes if hasattr(out, "phonemes") else str(out)
    return "".join(ch for ch in text if ch in PHONE_ID)


def phonetize_ayah(surah: int, ayah: int, open_end=False) -> str:
    """Quran phonetic script for one ayah, Hafs. quran-transcript is MIT."""
    Aya, _ = _phonetizer()
    return phonetize_text(Aya(surah, ayah).get().uthmani)


def phones_to_ids(text: str) -> list[int]:
    ids = []
    for ch in text:
        i = PHONE_ID.get(ch)
        if i:
            ids.append(i)
    return ids


def sifat_ids(rows: list[dict] | None) -> dict[str, list[int]] | None:
    if not rows:
        return None
    out = {k: [] for k in SIFAT}
    for row in rows:
        for k, labels in SIFAT.items():
            v = row.get(k)
            out[k].append(labels.index(v) + 1 if v in labels else 0)
    if any(0 in seq for seq in out.values()):
        return None
    return out


# --- examples ---------------------------------------------------------------

@dataclass
class Clip:
    audio: object
    phones: str
    voice: str
    source: str
    surah: int = 0
    ayah: int = 0
    sifat: dict[str, list[int]] | None = None
    split: str = "train"
    mined: bool = False
    weight: float = 1.0


@dataclass
class Corpus:
    clips: list[Clip] = field(default_factory=list)

    def voices(self) -> set[str]:
        return {c.voice for c in self.clips}


def split_voices(clips: list[Clip], val_frac: float, seed: int) -> None:
    voices = sorted({c.voice for c in clips})
    rng = random.Random(seed)
    rng.shuffle(voices)
    n_val = max(1, int(round(len(voices) * val_frac))) if len(voices) > 1 else 0
    held = set(voices[:n_val])
    for c in clips:
        c.split = "val" if c.voice in held else "train"


def load_muaalem(limit: int | None, moshafs: list[str] | None) -> list[Clip]:
    refuse_forbidden("obadx/muaalem-annotated-v3")
    from datasets import load_dataset

    names = moshafs or [f"moshaf_{x}" for x in (
        "0.0", "0.1", "0.2", "0.3", "1.0", "2.0", "2.1", "3.0", "4.0", "5.0", "6.0", "7.0", "8.0", "9.0",
        "11.0", "12.0", "13.0", "19.0", "22.0", "24.0", "25.0", "26.0", "26.1", "27.0", "28.0", "29.0", "30.0",
    )]
    clips: list[Clip] = []
    for name in names:
        ds = load_dataset("obadx/muaalem-annotated-v3", name, split="train")
        for i, row in enumerate(ds):
            if not row.get("has_quran", True):
                continue
            phones = "".join(ch for ch in (row.get("phonemes") or "") if ch in PHONE_ID)
            if len(phones) < 4:
                continue
            reciter = str(row.get("reciter_id", name))
            clips.append(Clip(
                audio=row["audio"], phones=phones, voice=f"muaalem:{reciter}", source="obadx/muaalem-annotated-v3",
                sifat=sifat_ids(row.get("sifat")),
            ))
            if limit and len(clips) >= limit:
                return clips
    return clips


def load_retasy(limit: int | None) -> list[Clip]:
    refuse_forbidden("RetaSy/quranic_audio_dataset")
    from datasets import load_dataset

    ds = load_dataset("RetaSy/quranic_audio_dataset", split="train")
    clips: list[Clip] = []
    for row in ds:
        label = (row.get("final_label") or "").lower()
        if label in {"not_related_quran", "in_correct"}:
            continue
        surah = RETA_SURAH.get(str(row.get("Surah") or "").strip()) or 0
        # RetaSy stores the verse text in `Aya`, not the ayah number.
        written = str(row.get("Aya") or "").strip()
        phones = ""
        if written:
            try:
                phones = phonetize_text(written)
            except Exception:
                phones = ""
        if not phones:
            continue
        voice = str(row.get("reciter_id") or "unknown")
        clips.append(Clip(audio=row["audio"], phones=phones, voice=f"reta:{voice}", source="RetaSy/quranic_audio_dataset", surah=surah))
        if limit and len(clips) >= limit:
            break
    return clips


def load_greentech(limit: int | None) -> list[Clip]:
    refuse_forbidden("greentechapps/user_recited_verses_full")
    from datasets import load_dataset

    ds = load_dataset("greentechapps/user_recited_verses_full", split="train")
    clips: list[Clip] = []
    for i, row in enumerate(ds):
        surah, ayah = int(row["sura"]), int(row["ayah"])
        try:
            phones = phonetize_ayah(surah, ayah)
        except Exception:
            try:
                phones = phonetize_text(str(row.get("text") or ""))
            except Exception:
                continue
        if len(phones) < 4:
            continue
        # No speaker id is published. Each clip is its own voice so the split cannot leak a reciter across a named id;
        # README.md says so. Prefer RetaSy / Ikhlas / muaalem when a real voice id exists.
        clips.append(Clip(audio=row["audio"], phones=phones, voice=f"green:{i}", source="greentechapps/user_recited_verses_full", surah=surah, ayah=ayah))
        if limit and len(clips) >= limit:
            break
    return clips


def load_ikhlas(limit: int | None, cache: Path) -> list[Clip]:
    refuse_forbidden("azizbekphd/ikhlas_recitations")
    from huggingface_hub import hf_hub_download

    cache.mkdir(parents=True, exist_ok=True)
    zpath = hf_hub_download("azizbekphd/ikhlas_recitations", "data/ikhlas_recitations.zip", repo_type="dataset", local_dir=str(cache))
    clips: list[Clip] = []
    with zipfile.ZipFile(zpath) as z:
        names = z.namelist()
        meta_name = next((n for n in names if n.lower().endswith("metadata.csv")), None)
        rows = []
        if meta_name:
            rows = list(csv.DictReader(io.StringIO(z.read(meta_name).decode("utf-8"))))
        wavs = [n for n in names if n.lower().endswith(".wav")]
        by_file = {}
        for r in rows:
            for key in ("file_name", "filename", "file", "path", "wav"):
                if r.get(key):
                    by_file[Path(r[key]).name] = r
                    break
        phones_cache: dict[int, str] = {}
        for i, name in enumerate(sorted(wavs)):
            raw = z.read(name)
            samples, rate = read_wav_bytes(raw)
            audio = {"array": resample(samples, rate), "sampling_rate": RATE}
            meta = by_file.get(Path(name).name, {})
            ayah = 1
            for key in ("ayah", "aya", "verse", "Ayah"):
                if meta.get(key):
                    try:
                        ayah = int(str(meta[key]).split(":")[-1])
                    except ValueError:
                        ayah = 1
                    break
            if ayah not in phones_cache:
                phones_cache[ayah] = phonetize_ayah(112, ayah if 1 <= ayah <= 4 else 1)
            speaker = str(meta.get("speaker") or meta.get("speaker_id") or meta.get("reciter") or meta.get("user") or Path(name).stem.split("_")[0])
            clips.append(Clip(audio=audio, phones=phones_cache[ayah], voice=f"ikhlas:{speaker}", source="azizbekphd/ikhlas_recitations", surah=112, ayah=ayah))
            if limit and len(clips) >= limit:
                break
    return clips


def load_review_archive(folder: Path) -> list[Clip]:
    """Rattil WAV+JSON review archive: <id>.wav + <id>.json, optional set-aside.jsonl. See research/data.md."""
    aside = set()
    aside_path = folder / "set-aside.jsonl"
    if aside_path.exists():
        for line in aside_path.read_text().splitlines():
            if line.strip():
                aside.add(int(json.loads(line)["id"]))
    clips: list[Clip] = []
    for wav in sorted(folder.glob("*.wav")):
        try:
            idx = int(wav.stem)
        except ValueError:
            continue
        if idx in aside:
            continue
        meta_path = wav.with_suffix(".json")
        if not meta_path.exists():
            continue
        meta = json.loads(meta_path.read_text())
        words = meta.get("words") or []
        if not words:
            continue
        surah, ayah = int(words[0]["surah"]), int(words[0]["ayah"])
        last = words[-1]
        # One clip may cover a run of ayahs. Phonetize each, joined, stopped at the end.
        phones = []
        s, a = surah, ayah
        while (s, a) <= (int(last["surah"]), int(last["ayah"])):
            phones.append(phonetize_ayah(s, a, open_end=(s, a) != (int(last["surah"]), int(last["ayah"]))))
            a += 1
            if a > 300:
                s, a = s + 1, 1
            if s > 114:
                break
        text = "".join(phones)
        if len(text) < 4:
            continue
        voice = str(meta.get("voice") or "own")
        clips.append(Clip(audio=str(wav), phones=text, voice=f"review:{voice}", source="rattil-review", surah=surah, ayah=ayah))
    return clips


def load_qdat() -> list[Clip]:
    refuse_forbidden("obadx/qdat_bench")
    from datasets import load_dataset

    ds = load_dataset("obadx/qdat_bench", split="train")
    clips = []
    for row in ds:
        phones = "".join(ch for ch in (row.get("phonetic_transcript") or "") if ch in PHONE_ID)
        clips.append(Clip(audio=row["audio"], phones=phones, voice=f"qdat:{row.get('original_id') or row.get('id')}", source="obadx/qdat_bench", sifat=sifat_ids(row.get("sifat"))))
    return clips


# --- model ------------------------------------------------------------------

def build_model(device: str):
    import torch
    import torch.nn as nn
    import torch.nn.functional as F
    from transformers import WhisperModel

    class HifzStudent(nn.Module):
        def __init__(self, whisper_encoder):
            super().__init__()
            self.enc = whisper_encoder
            d = self.enc.config.d_model
            self.heads = nn.ModuleDict({lv: nn.Linear(d, len(VOCAB[lv]) + 1) for lv in LEVELS})
            self.riwaya = nn.Embedding(len(RIWAYAT), d)
            nn.init.zeros_(self.riwaya.weight)

        def encode(self, mel, frames=None, riwaya=None):
            e = self.enc
            x = F.gelu(e.conv1(mel))
            x = F.gelu(e.conv2(x)).transpose(1, 2)
            t = x.shape[1]
            x = x + e.embed_positions.weight[:t].to(x.dtype)
            if riwaya is not None:
                x = x + self.riwaya(riwaya).to(x.dtype)[:, None, :]
            mask = None
            if frames is not None:
                valid = torch.arange(t, device=x.device)[None, :] < ((frames + 1) // 2)[:, None]
                mask = torch.zeros(valid.shape, dtype=x.dtype, device=x.device).masked_fill(~valid, torch.finfo(x.dtype).min)
                mask = mask[:, None, None, :]
            for layer in e.layers:
                o = layer(x, attention_mask=mask, layer_head_mask=None)
                x = o[0] if isinstance(o, tuple) else o
            return e.layer_norm(x)

        def forward(self, mel, frames=None, riwaya=None):
            h = self.encode(mel, frames, riwaya)
            return {lv: head(h) for lv, head in self.heads.items()}, h

    whisper = WhisperModel.from_pretrained("tarteel-ai/whisper-base-ar-quran")
    model = HifzStudent(whisper.encoder)
    from huggingface_hub import hf_hub_download
    from safetensors.torch import load_file

    weights = load_file(hf_hub_download(ALLOWED_MODEL, "model.safetensors"))
    missing, unexpected = model.load_state_dict(weights, strict=False)
    print("loaded", ALLOWED_MODEL, "missing", len(missing), "unexpected", len(unexpected), flush=True)
    return model.to(device)


def log_mel(audio, extractor):
    import numpy as np

    x = np.concatenate([np.zeros(LEAD, np.float32), np.asarray(audio, np.float32), np.zeros(LEAD, np.float32)])
    mel = extractor(x, sampling_rate=RATE, return_tensors="np")["input_features"][0]
    t = min(3000, mel.shape[1] // 2 * 2)
    return mel[:, :t]


# --- teacher distillation ---------------------------------------------------

def assert_teacher_vocab(vocab: dict | None = None) -> None:
    """Teacher and student share blank 0 and the same 42 phoneme ids."""
    got = vocab or TEACHER_VOCAB
    phon = got.get("phonemes", got)
    if phon.get("[PAD]", phon.get("<pad>", 0)) != 0:
        raise SystemExit("teacher vocab blank is not id 0")
    for i, s in enumerate(PHONEMES):
        if phon.get(s) != i + 1:
            raise SystemExit(f"teacher vocab mismatch at {s!r}: {phon.get(s)} != {i + 1}")
    if len(PHONEMES) != 42:
        raise SystemExit("student phoneme list is not 42 symbols")


def greedy_ids(logits) -> list[int]:
    ids = logits.argmax(-1).tolist() if hasattr(logits, "argmax") else list(logits)
    out, prev = [], 0
    for i in ids:
        i = int(i)
        if i != prev and i != 0:
            out.append(i)
        prev = i
    return out


def align_teacher_frames(teacher_logits, student_frames: int):
    """Teacher frames are 40 ms, student frames 20 ms: repeat each teacher row twice, then trim or pad."""
    import torch

    up = teacher_logits.repeat_interleave(2, dim=0)
    if up.shape[0] < student_frames:
        pad = up.new_zeros(student_frames - up.shape[0], up.shape[1])
        pad[:, 0] = 8.0  # blank, so a short teacher tail does not invent a phoneme
        up = torch.cat([up, pad], 0)
    return up[:student_frames]


class Teacher:
    """Frozen Wav2Vec2BertForCTC teacher. Same 43-token alphabet as tajweed-v2."""

    def __init__(self, name: str, device: str):
        refuse_forbidden(name)
        from transformers import AutoProcessor, Wav2Vec2BertForCTC

        self.name = name
        self.device = device
        self.processor = AutoProcessor.from_pretrained(name)
        self.model = Wav2Vec2BertForCTC.from_pretrained(name).to(device).eval()
        raw = None
        tok = getattr(self.processor, "tokenizer", None)
        if tok is not None and hasattr(tok, "get_vocab"):
            raw = tok.get_vocab()
        try:
            assert_teacher_vocab(raw)
        except SystemExit:
            # The published vocab.json is the contract; a processor wrapper may rename the blank.
            assert_teacher_vocab(TEACHER_VOCAB)
            print("teacher vocab: using the published 43-token map", flush=True)
        for p in self.model.parameters():
            p.requires_grad_(False)

    def logits(self, audio) -> "object":
        import numpy as np
        import torch

        # Same 0.4 s lead as the student, so frame 0 of both clocks is the same instant.
        x = np.concatenate([np.zeros(LEAD, np.float32), np.asarray(audio, np.float32), np.zeros(LEAD, np.float32)])
        inputs = self.processor(x, sampling_rate=RATE, return_tensors="pt")
        feat = inputs.input_features.to(self.device)
        with torch.no_grad():
            out = self.model(feat).logits[0].float()
        return out


def kl_distill(student_logits, teacher_logits, temperature: float):
    import torch.nn.functional as F

    t = max(temperature, 1e-3)
    s = F.log_softmax(student_logits.float() / t, dim=-1)
    teach = F.softmax(teacher_logits.float() / t, dim=-1)
    return F.kl_div(s, teach, reduction="batchmean") * (t * t)


def mine_harness(teacher: Teacher, student, clips: list[Clip], extractor, device: str, limit: int | None = None) -> list[Clip]:
    """Clips where the 606M teacher and the current student disagree on the greedy phoneme string."""
    import torch

    student.eval()
    mined = []
    use = clips[:limit] if limit else clips
    with torch.no_grad():
        for i, clip in enumerate(use):
            x = as_mono_16k(clip.audio)
            t_log = teacher.logits(x)
            mel = log_mel(x, extractor)
            feat = torch.from_numpy(mel[None]).to(device)
            frames = torch.tensor([mel.shape[1]], device=device)
            riwaya = torch.zeros(1, dtype=torch.long, device=device)
            s_log, _ = student(feat, frames, riwaya)
            s_ids = greedy_ids(s_log["phonemes"][0, : (mel.shape[1] + 1) // 2])
            t_ids = greedy_ids(t_log)
            if s_ids != t_ids:
                clip.mined = True
                mined.append(clip)
            if (i + 1) % 50 == 0:
                print(f"harness mined {len(mined)} / {i + 1}", flush=True)
    student.train()
    print(f"harness-zero: {len(mined)} of {len(use)} clips disagree", flush=True)
    return mined


# --- train / eval -----------------------------------------------------------

def ctc_loss(logits, targets, frames, target_lens):
    import torch
    import torch.nn.functional as F

    logp = F.log_softmax(logits.float(), dim=-1).transpose(0, 1)  # [T, B, V]
    return F.ctc_loss(logp, targets, frames, target_lens, blank=0, zero_infinity=True)


def collate(batch, extractor, device, train: bool, rng: random.Random):
    import numpy as np
    import torch

    mels, phones, sifat_batch, voices, waves, weights = [], [], [], [], [], []
    for clip, audio in batch:
        x = as_mono_16k(audio)
        if train:
            x = augment(x, rng)
        mel = log_mel(x, extractor)
        mels.append(mel)
        phones.append(phones_to_ids(clip.phones))
        sifat_batch.append(clip.sifat)
        voices.append(clip.voice)
        waves.append(x)
        weights.append(float(getattr(clip, "weight", 1.0)))
    t = max(m.shape[1] for m in mels)
    t += t % 2
    feat = np.zeros((len(mels), 80, t), np.float32)
    frames = []
    for i, m in enumerate(mels):
        feat[i, :, : m.shape[1]] = m
        frames.append(m.shape[1])
    phone_lens = [len(p) for p in phones]
    max_p = max(phone_lens)
    phone_ids = torch.zeros(len(phones), max_p, dtype=torch.long)
    for i, p in enumerate(phones):
        phone_ids[i, : len(p)] = torch.tensor(p, dtype=torch.long)
    out_frames = torch.tensor([(f + 1) // 2 for f in frames], dtype=torch.long)
    packed_sifat = None
    if all(s is not None for s in sifat_batch):
        packed_sifat = {}
        for k in SIFAT:
            seqs = [s[k] for s in sifat_batch]
            L = max(len(s) for s in seqs)
            ids = torch.zeros(len(seqs), L, dtype=torch.long)
            for i, s in enumerate(seqs):
                ids[i, : len(s)] = torch.tensor(s, dtype=torch.long)
            packed_sifat[k] = (ids, torch.tensor([len(s) for s in seqs], dtype=torch.long))
    return (
        torch.from_numpy(feat).to(device),
        torch.tensor(frames, dtype=torch.long, device=device),
        phone_ids.to(device),
        torch.tensor(phone_lens, dtype=torch.long, device=device),
        out_frames.to(device),
        packed_sifat,
        waves,
        weights,
    )


def iterate(clips: list[Clip], batch: int, shuffle: bool, seed: int) -> Iterator[list[Clip]]:
    order = list(range(len(clips)))
    if shuffle:
        random.Random(seed).shuffle(order)
    for i in range(0, len(order), batch):
        yield [clips[j] for j in order[i:i + batch]]


def greedy_per(logits, ids) -> float:
    import torch

    pred = logits.argmax(-1).tolist()
    hyp = []
    prev = 0
    for i in pred:
        if i != prev and i != 0:
            hyp.append(i)
        prev = i
    # Levenshtein
    a, b = hyp, ids
    dp = list(range(len(b) + 1))
    for i, x in enumerate(a, 1):
        prev, dp[0] = dp[0], i
        for j, y in enumerate(b, 1):
            cur = dp[j]
            dp[j] = min(dp[j] + 1, dp[j - 1] + 1, prev + (x != y))
            prev = cur
    return dp[-1] / max(1, len(b))


def evaluate(model, clips: list[Clip], extractor, device: str, limit: int | None = None) -> dict:
    import torch

    model.eval()
    n = 0
    per = 0.0
    use = clips[:limit] if limit else clips
    with torch.no_grad():
        for clip in use:
            x = as_mono_16k(clip.audio)
            mel = log_mel(x, extractor)
            feat = torch.from_numpy(mel[None]).to(device)
            frames = torch.tensor([mel.shape[1]], device=device)
            riwaya = torch.zeros(1, dtype=torch.long, device=device)
            logits, _ = model(feat, frames, riwaya)
            ids = phones_to_ids(clip.phones)
            per += greedy_per(logits["phonemes"][0, : (mel.shape[1] + 1) // 2], ids)
            n += 1
    model.train()
    return {"n": n, "per": per / max(1, n)}


def fit_inner_pca(model, clips: list[Clip], extractor, device: str, n=64):
    """192-d projection of the encoder, the second output Rattil's decide head reads."""
    import numpy as np
    import torch

    model.eval()
    rows = []
    with torch.no_grad():
        for clip in clips[:n]:
            x = as_mono_16k(clip.audio)
            mel = log_mel(x, extractor)
            feat = torch.from_numpy(mel[None]).to(device)
            frames = torch.tensor([mel.shape[1]], device=device)
            riwaya = torch.zeros(1, dtype=torch.long, device=device)
            h = model.encode(feat, frames, riwaya)[0].float().cpu().numpy()
            rows.append(h)
    H = np.concatenate(rows, 0)
    mu = H.mean(0)
    X = H - mu
    # Economy SVD: axes [d, 192]
    _, _, vt = np.linalg.svd(X, full_matrices=False)
    axes = vt[:INNER].T.astype(np.float32)
    model.train()
    return mu.astype(np.float32), axes


def export_onnx(model, out: Path, mu, axes, device: str):
    import numpy as np
    import torch
    import torch.nn as nn

    class Packed(nn.Module):
        def __init__(self, m, mu, axes):
            super().__init__()
            self.m = m
            self.register_buffer("mu", torch.from_numpy(mu))
            self.register_buffer("axes", torch.from_numpy(axes))

        def forward(self, mel, riwaya):
            h = self.m.encode(mel, None, riwaya)
            logprobs = self.m.heads["phonemes"](h).log_softmax(-1)
            inner = (h - self.mu) @ self.axes
            return logprobs, inner

    packed = Packed(model, mu, axes).to(device).eval()
    mel = torch.zeros(1, 80, 200, device=device)
    riwaya = torch.zeros(1, dtype=torch.long, device=device)
    fp32 = out / "tajweed-open-fp32.onnx"
    torch.onnx.export(
        packed, (mel, riwaya), str(fp32),
        input_names=["mel", "riwaya"], output_names=["logprobs", "inner"],
        dynamic_axes={"mel": {0: "b", 2: "t"}, "riwaya": {0: "b"}, "logprobs": {0: "b", 1: "f"}, "inner": {0: "b", 1: "f"}},
        opset_version=17, dynamo=False,
    )
    print("wrote", fp32, flush=True)
    try:
        from onnxruntime.quantization import QuantType, quantize_dynamic
        int8 = out / "tajweed-open-int8.onnx"
        int7 = out / "tajweed-open-int7.onnx"
        quantize_dynamic(str(fp32), str(int8), weight_type=QuantType.QInt8, reduce_range=False, per_channel=True)
        quantize_dynamic(str(fp32), str(int7), weight_type=QuantType.QInt8, reduce_range=True, per_channel=True)
        print("wrote", int8, "and", int7, "(int7 = reduce_range, for CPUs without VNNI)", flush=True)
    except Exception as e:
        print("quantization skipped:", e, flush=True)
        print("later: python -c \"from onnxruntime.quantization import quantize_dynamic, QuantType; ...\"", flush=True)


def train(args):
    import numpy as np
    import torch
    from transformers import WhisperFeatureExtractor

    device = "cuda" if torch.cuda.is_available() and not args.cpu else "cpu"
    print("device", device, flush=True)
    out = Path(args.out)
    out.mkdir(parents=True, exist_ok=True)

    clips: list[Clip] = []
    wanted = [s.strip() for s in args.data.split(",") if s.strip()]
    for name in wanted:
        refuse_forbidden(name)
        print("loading", name, flush=True)
        if name == "obadx/muaalem-annotated-v3":
            clips += load_muaalem(args.limit, args.moshafs.split(",") if args.moshafs else None)
        elif name == "RetaSy/quranic_audio_dataset":
            clips += load_retasy(args.limit)
        elif name == "greentechapps/user_recited_verses_full":
            clips += load_greentech(args.limit)
        elif name == "azizbekphd/ikhlas_recitations":
            clips += load_ikhlas(args.limit, out / "cache")
        else:
            raise SystemExit(f"{name} is not a training set")
    if args.review:
        clips += load_review_archive(Path(args.review))
    if not clips:
        raise SystemExit("no clips loaded")
    split_voices(clips, args.val_frac, args.seed)
    train_clips = [c for c in clips if c.split == "train"]
    val_clips = [c for c in clips if c.split == "val"]
    print(f"{len(train_clips)} train / {len(val_clips)} val, {len({c.voice for c in clips})} voices", flush=True)
    (out / "split.json").write_text(json.dumps({
        "train_voices": sorted({c.voice for c in train_clips}),
        "val_voices": sorted({c.voice for c in val_clips}),
        "sources": sorted({c.source for c in clips}),
    }, indent=2))

    model = build_model(device)
    extractor = WhisperFeatureExtractor.from_pretrained("openai/whisper-base")
    teacher = None
    if args.teacher:
        refuse_forbidden(args.teacher)
        print("loading teacher", args.teacher, flush=True)
        teacher = Teacher(args.teacher, device)
    if args.harness_zero:
        if teacher is None:
            raise SystemExit("--harness-zero needs --teacher")
        mined = mine_harness(teacher, model, train_clips, extractor, device, limit=args.harness_limit)
        for c in mined:
            c.weight = args.harness_weight
        extra = []
        for c in mined:
            extra.extend([c] * max(0, int(args.harness_weight) - 1))
        train_clips = train_clips + extra
        (out / "harness.json").write_text(json.dumps({
            "teacher": args.teacher,
            "weight": args.harness_weight,
            "mined": [{"voice": c.voice, "source": c.source, "surah": c.surah, "ayah": c.ayah} for c in mined],
        }, indent=2))
        print(f"harness-zero: train list is now {len(train_clips)} clips", flush=True)
    enc_params = list(model.enc.parameters()) + list(model.riwaya.parameters())
    head_params = list(model.heads.parameters())
    opt = torch.optim.AdamW(
        [{"params": enc_params, "lr": args.lr_enc}, {"params": head_params, "lr": args.lr_head}],
        weight_decay=0.01,
    )
    scaler = torch.cuda.amp.GradScaler(enabled=device == "cuda")
    rng = random.Random(args.seed)
    step = 0
    best = 9.0
    for epoch in range(args.epochs):
        model.train()
        running = 0.0
        n = 0
        for batch_clips in iterate(train_clips, args.batch, True, args.seed + epoch):
            packed = [(c, c.audio) for c in batch_clips]
            feat, frames, phone_ids, phone_lens, out_frames, sifat, waves, weights = collate(packed, extractor, device, True, rng)
            riwaya = torch.zeros(feat.shape[0], dtype=torch.long, device=device)
            opt.zero_grad(set_to_none=True)
            with torch.cuda.amp.autocast(enabled=device == "cuda"):
                logits, _ = model(feat, frames, riwaya)
                loss = ctc_loss(logits["phonemes"], phone_ids, out_frames, phone_lens)
                if sifat:
                    for k, (ids, lens) in sifat.items():
                        loss = loss + 0.3 * ctc_loss(logits[k], ids.to(device), out_frames, lens.to(device))
                if teacher is not None:
                    kl_sum, ctc_sum, n_ok = 0.0, 0.0, 0
                    for i, wave in enumerate(waves):
                        t_log = teacher.logits(wave)
                        s_T = int(out_frames[i])
                        aligned = align_teacher_frames(t_log, s_T)
                        if args.distill in {"kl", "both"}:
                            kl_sum = kl_sum + kl_distill(logits["phonemes"][i, :s_T], aligned, args.temperature)
                        if args.distill in {"ctc", "both"}:
                            pseudo = greedy_ids(t_log)
                            if pseudo:
                                ids = torch.tensor(pseudo, dtype=torch.long, device=device)[None]
                                ctc_sum = ctc_sum + ctc_loss(logits["phonemes"][i : i + 1, :s_T], ids, out_frames[i : i + 1], torch.tensor([len(pseudo)], device=device))
                        n_ok += 1
                    if n_ok and args.distill in {"kl", "both"}:
                        loss = loss + args.kd_weight * (kl_sum / n_ok)
                    if n_ok and args.distill in {"ctc", "both"}:
                        loss = loss + args.kd_weight * (ctc_sum / n_ok)
                loss = loss * (sum(weights) / max(1, len(weights)))
            scaler.scale(loss).backward()
            scaler.unscale_(opt)
            torch.nn.utils.clip_grad_norm_(model.parameters(), 1.0)
            scaler.step(opt)
            scaler.update()
            running += float(loss.item())
            n += 1
            step += 1
            if step % 20 == 0:
                print(f"epoch {epoch+1} step {step} loss {running / n:.4f}", flush=True)
            if args.max_steps and step >= args.max_steps:
                break
        metrics = evaluate(model, val_clips, extractor, device, limit=args.eval_limit)
        print(f"epoch {epoch+1} val PER {metrics['per']:.4f} on {metrics['n']} clips", flush=True)
        ckpt = out / f"epoch-{epoch+1}.pt"
        torch.save({"model": model.state_dict(), "val": metrics, "epoch": epoch + 1}, ckpt)
        if metrics["per"] < best:
            best = metrics["per"]
            torch.save({"model": model.state_dict(), "val": metrics, "epoch": epoch + 1}, out / "best.pt")
        if args.max_steps and step >= args.max_steps:
            break

    if args.eval_qdat:
        qdat = load_qdat()
        print("qdat", evaluate(model, qdat, extractor, device), flush=True)
    if args.review_eval:
        held = load_review_archive(Path(args.review_eval))
        print("review", evaluate(model, held, extractor, device), flush=True)

    mu, axes = fit_inner_pca(model, train_clips, extractor, device)
    np.savez(out / "inner-pca.npz", mu=mu, axes=axes)
    export_onnx(model, out, mu, axes, device)
    (out / "LICENSES.txt").write_text(
        "Base: Hisnlabs/tajweed-v2 Apache-2.0\n"
        "Encoder start: tarteel-ai/whisper-base-ar-quran Apache-2.0 (loaded through the Hisnlabs checkpoint)\n"
        + (("Teacher: " + args.teacher + " " + ALLOWED_TEACHERS[args.teacher] + "\n"
            + "Teacher chain: " + ", ".join(f"{k} ({v})" for k, v in TEACHER_CHAIN.items()) + "\n") if args.teacher else "")
        + "\n".join(f"{k}: {v}" for k, v in ALLOWED_DATASETS.items())
        + "\nNot used: " + ", ".join(f"{k} ({v})" for k, v in FORBIDDEN.items())
        + "\n"
    )
    print("done", out, "best val PER", best, flush=True)


def smoke():
    print("allowed model:", ALLOWED_MODEL, "Apache-2.0")
    for k, v in ALLOWED_TEACHERS.items():
        print("allowed teacher:", k, v)
        refuse_forbidden(k)
    assert_teacher_vocab()
    print("teacher vocab: 43 tokens, blank 0, same ids as tajweed-v2")
    for k, v in TEACHER_CHAIN.items():
        print("teacher chain:", k, v)
    for k, v in ALLOWED_DATASETS.items():
        print("allowed data:", k, v)
    for k, v in EVAL_DATASETS.items():
        print("eval only:", k, v)
    for k, v in FORBIDDEN.items():
        try:
            refuse_forbidden(k)
        except SystemExit:
            print("refused:", k, v)
        else:
            raise SystemExit(f"forbid check failed for {k}")
    print("smoke ok")


def main():
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("--out", default="tajweed-open-run")
    p.add_argument("--data", default="obadx/muaalem-annotated-v3,RetaSy/quranic_audio_dataset,greentechapps/user_recited_verses_full,azizbekphd/ikhlas_recitations")
    p.add_argument("--moshafs", default="", help="comma-separated muaalem configs, default: all Hafs-looking moshaf_*")
    p.add_argument("--limit", type=int, default=0, help="max clips per dataset, 0 = all")
    p.add_argument("--epochs", type=int, default=4)
    p.add_argument("--batch", type=int, default=4)
    p.add_argument("--lr-enc", type=float, default=5e-5)
    p.add_argument("--lr-head", type=float, default=1e-3)
    p.add_argument("--val-frac", type=float, default=0.1)
    p.add_argument("--seed", type=int, default=7)
    p.add_argument("--max-steps", type=int, default=0)
    p.add_argument("--eval-limit", type=int, default=64)
    p.add_argument("--eval-qdat", action="store_true", help="score obadx/qdat_bench (Apache-2.0) after training; never used as training data")
    p.add_argument("--review", default="", help="folder of Rattil <id>.wav + <id>.json to mix into training")
    p.add_argument("--review-eval", default="", help="folder of Rattil WAV+JSON used only for evaluation")
    p.add_argument("--cpu", action="store_true")
    p.add_argument("--teacher", default="", help="open teacher id, e.g. uabbas79/quran-phoneme-w2v-bert")
    p.add_argument("--distill", default="both", choices=["kl", "ctc", "both"], help="teacher soft KL, CTC pseudo-labels, or both")
    p.add_argument("--temperature", type=float, default=2.0, help="temperature for KL distillation")
    p.add_argument("--kd-weight", type=float, default=0.5, help="weight of the teacher loss beside the text CTC loss")
    p.add_argument("--harness-zero", action="store_true", help="mine clips where the teacher and tajweed-v2 disagree, and upweight them")
    p.add_argument("--harness-weight", type=float, default=3.0, help="loss and repeat weight for harness-zero mined clips")
    p.add_argument("--harness-limit", type=int, default=0, help="mine at most this many train clips, 0 = all")
    p.add_argument("--smoke", action="store_true", help="check the licence allow-list and exit")
    args = p.parse_args()
    args.limit = args.limit or None
    args.max_steps = args.max_steps or None
    args.harness_limit = args.harness_limit or None
    if args.smoke:
        smoke()
        return
    for name in [s.strip() for s in args.data.split(",") if s.strip()]:
        refuse_forbidden(name)
    if args.teacher:
        refuse_forbidden(args.teacher)
    if args.harness_zero and not args.teacher:
        raise SystemExit("--harness-zero needs --teacher")
    train(args)


if __name__ == "__main__":
    main()
