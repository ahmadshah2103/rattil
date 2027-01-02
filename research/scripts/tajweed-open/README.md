# Open-licensed fine-tuning of tajweed-v2

This folder trains a new listening model for Rattil from **Hisnlabs/tajweed-v2** using only datasets whose licences allow the resulting weights to be released for free use, including under Rattil’s GPL-3.0.

The script is `train_tajweed_open.py`. It is meant to run on a Colab T4 or L4 GPU.

## What you get

- A voice-disjoint train / validation split (a reciter is never on both sides, except where a set publishes no speaker id; see below).
- Phone-like augmentation: 300–3400 Hz band, additive noise at 5–30 dB, random gain.
- CTC fine-tuning of the phoneme head, and of the ten sifat heads when the clip has those labels.
- Optional evaluation on `obadx/qdat_bench` (Apache-2.0) and on a Rattil WAV+JSON review archive.
- ONNX export with the same two inputs and two outputs as the file Rattil ships (`mel`, `riwaya` → `logprobs`, `inner`), plus int8 and int7 (reduced-range) copies.

The 245 marked Recite clips used to find the Stage 1 engine bugs are private review archives. They are not downloaded here. Point `--review-eval` at a folder of those files if you have them.

## Licences

Every row below was read from the Hugging Face card or the Hub API. Re-check the card before a public release: a later revision can change a licence.

| What | Id | Licence | Role |
|---|---|---|---|
| Base model | [Hisnlabs/tajweed-v2](https://huggingface.co/Hisnlabs/tajweed-v2) | Apache-2.0 | Starting weights: Whisper-base encoder + CTC phoneme and sifat heads |
| Encoder origin | [tarteel-ai/whisper-base-ar-quran](https://huggingface.co/tarteel-ai/whisper-base-ar-quran) | Apache-2.0 | Encoder inside tajweed-v2. Loaded through the Hisnlabs checkpoint, not retrained from EveryAyah |
| Professionals | [obadx/muaalem-annotated-v3](https://huggingface.co/datasets/obadx/muaalem-annotated-v3) | MIT | Training. Phoneme and sifat labels |
| Learners, phone | [RetaSy/quranic_audio_dataset](https://huggingface.co/datasets/RetaSy/quranic_audio_dataset) | CC-BY-4.0 | Training. Speaker id `reciter_id`. Incorrect and non-Quran clips are skipped |
| App users | [greentechapps/user_recited_verses_full](https://huggingface.co/datasets/greentechapps/user_recited_verses_full) | CC-BY-4.0 | Training. No speaker id is published, so each clip is its own voice in the split |
| Ikhlas learners | [azizbekphd/ikhlas_recitations](https://huggingface.co/datasets/azizbekphd/ikhlas_recitations) | MIT | Training. Loaded from the zip, because the Hub dataset script is no longer supported |
| QDAT bench | [obadx/qdat_bench](https://huggingface.co/datasets/obadx/qdat_bench) | Apache-2.0 | Evaluation only (`--eval-qdat`). Never mixed into training |
| Phonetizer | [quran-transcript](https://github.com/obadx/quran-transcript) | MIT | Labels for sets that have text but no phonetic script |
| Rattil | this repository | GPL-3.0 | The app that will load the exported ONNX |

Apache-2.0, MIT and CC-BY-4.0 can be used in a GPL-3.0 project. Keep the attribution in `LICENSES.txt`, which the script writes next to the weights.

### Not used

These are refused by name if they appear in `--data`:

| Id | Why it is out |
|---|---|
| [obadx/muaalem-model-v3_2](https://huggingface.co/obadx/muaalem-model-v3_2) | QML 1.1: Apache-2.0 plus extra conditions. Not GPL-3.0-compatible. The annotated **dataset** v3 is MIT and is allowed; the **model** is not |
| FaresElmenshawi sets | CC-BY-NC |
| Tadabur | Research-only |
| [tarteel-ai/everyayah](https://huggingface.co/datasets/tarteel-ai/everyayah) | No licence on the Hugging Face card |

Hisnlabs distilled tajweed-v2 from muaalem-model-v3_2 and trained it with EveryAyah audio. This pipeline does **not** call that teacher and does **not** download EveryAyah. It starts from the already-released Apache-2.0 student and fine-tunes on the open sets above. If a later legal review treats the student weights as carrying the teacher’s QML terms, stop and ask; the Hub card currently marks Hisnlabs/tajweed-v2 as Apache-2.0.

## Colab

1. Runtime → Change runtime type → T4 or L4 GPU.
2. Upload this folder, or clone the Rattil repository.
3. Install and smoke-check the licence list:

```bash
pip install torch torchaudio transformers datasets huggingface_hub safetensors soundfile numpy onnx onnxruntime quran-transcript
python train_tajweed_open.py --smoke
```

4. A short run, useful to see that the Hub downloads and the split work:

```bash
python train_tajweed_open.py --out /content/tajweed-open --limit 32 --epochs 1 --max-steps 20 --eval-limit 8 --moshafs moshaf_0.0
```

5. A full run on L4 (reduce `--batch` to 2 on T4 if memory is tight):

```bash
python train_tajweed_open.py --out /content/tajweed-open --epochs 4 --batch 4 --eval-qdat
```

`--limit N` caps each training set at N clips. `--data` is a comma-separated subset of the four allowed ids.

muaalem-annotated-v3 is large (many moshafs, tens of hours). Start with `--moshafs moshaf_0.0,moshaf_9.0` if the disk or the clock is short.

## Voice-disjoint validation

`split_voices` holds out about 10% of voice ids (`--val-frac`). Clips that share a voice stay together.

| Set | Voice id used |
|---|---|
| muaalem-annotated-v3 | `reciter_id` |
| RetaSy | `reciter_id` |
| Ikhlas | speaker field in `metadata.csv`, otherwise the file stem |
| greentechapps | none published: each clip is its own id |
| Rattil review archive | the `voice` field in the JSON |

The split is written to `split.json`.

## Review archive (WAV + JSON)

Rattil can save recordings as `<id>.wav` (16 kHz mono) and `<id>.json`. The JSON is the form in [research/data.md](../../data.md): `voice`, `words` with `surah` / `ayah`, optional `reviews`, and `set-aside.jsonl` for clips that must not be used.

```bash
python train_tajweed_open.py --review /content/rattil-training --review-eval /content/rattil-heldout --eval-qdat
```

`--review` mixes those clips into training. `--review-eval` only scores them. Set-aside ids are skipped. Phoneme labels are produced from the ayah text with quran-transcript, not from the app’s doubts: a clip is treated as a recitation of those words.

## Export

After training the script writes:

| File | What |
|---|---|
| `best.pt` | PyTorch checkpoint with the lowest validation phoneme error rate |
| `inner-pca.npz` | Mean and 192 axes of the encoder, fitted on training clips |
| `tajweed-open-fp32.onnx` | `mel` float32 `[B, 80, T]`, `riwaya` int64 `[B]` → `logprobs` `[B, T/2, 43]`, `inner` `[B, T/2, 192]` |
| `tajweed-open-int8.onnx` | Dynamic int8 weights |
| `tajweed-open-int7.onnx` | Same, `reduce_range=True`, for processors without VNNI (Rattil’s shipped listening file is this form) |

To quantize again by hand:

```python
from onnxruntime.quantization import QuantType, quantize_dynamic
quantize_dynamic("tajweed-open-fp32.onnx", "tajweed-open-int8.onnx", weight_type=QuantType.QInt8, reduce_range=False, per_channel=True)
quantize_dynamic("tajweed-open-fp32.onnx", "tajweed-open-int7.onnx", weight_type=QuantType.QInt8, reduce_range=True, per_channel=True)
```

Rattil loads `public/model/tajweed-v2-int7.onnx`. Replacing that file is a separate change: measure first ([CONTRIBUTING.md](../../../CONTRIBUTING.md): a listening change needs numbers, and must not object to more correct recitations). The PCA `inner` of a new run is not the same space as the shipped decide head; retrain `decide-int7` or keep the old listening model if you still need that second opinion.

Mel frames follow Whisper: 16 kHz audio, 0.4 s of silence before and after, 80 bands, even frame count, at most 3000.

## Checks

```bash
python train_tajweed_open.py --smoke
```

prints the allow-list and confirms that each forbidden id is refused.
