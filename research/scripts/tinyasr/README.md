# TinyASR against tajweed-v2

These scripts made the numbers in [../../tinyasr-experiment.md](../../tinyasr-experiment.md). Recordings and checkpoints stay outside the repository.

```bash
export TINYASR_WORK=/home/ubuntu/tinyasr-work
# Python 3.12 with torch CPU, onnxruntime, numpy, scipy, soundfile, safetensors,
# kaldi-native-fbank, huggingface_hub, soxr
node --experimental-strip-types research/scripts/tinyasr/prepare_phones.ts "$TINYASR_WORK/ikh_phones.json"
python research/scripts/tinyasr/extract.py
python research/scripts/tinyasr/experiment.py
python research/scripts/tinyasr/remeasure.py
```

The speaker split is by reciter id, seed 7. Training speakers never appear in the test numbers.
