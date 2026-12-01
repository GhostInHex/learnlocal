# Third-party notices

LearnLocal bundles or depends on the following third-party works. Each
remains under its own licence — see the upstream links for the authoritative
texts. Nothing here changes the licences of LearnLocal's own code (see
`LICENSE`).

## Fonts (shipped in this repo)

- **Noto Sans** (Google Fonts) — `learnlocal/data/fonts/` (11 `.ttf` files).
  Licence: SIL Open Font License 1.1 — full text in `learnlocal/data/fonts/OFL.txt`.
- **OpenDyslexic 0.92** (Abbie Gonzalez) — `learnlocal/frontend/public/fonts/opendyslexic-0.92/` (4 `.otf` files).
  Licence: SIL Open Font License 1.1 — full text in that directory's `OFL.txt`.
- **Geist / Geist Mono** (Vercel, via `@fontsource-variable/geist`, npm) — used for the app typeface.
  Licence: SIL Open Font License 1.1 — https://github.com/vercel/geist-font

## Icons

- **Phosphor Icons** (npm `@phosphor-icons/react`) — interface icons throughout the app.
  Licence: MIT — https://github.com/phosphor-icons/react

## OCR

- **PaddleOCR + paddlepaddle** (PaddlePaddle) — optional offline OCR backend, installed separately per `learnlocal/requirements-ocr.txt`.
  Licence: Apache-2.0 — https://github.com/PaddlePaddle/PaddleOCR

## Speech (text-to-speech and transcription)

- **Piper TTS** (OHF-Voice / Rhasspy) — offline neural voices, run as an external `PIPER_BINARY`. Individual voice models carry their own licences.
  Engine licence: GPL-3.0 — https://github.com/OHF-Voice/piper1-gpl
- **whisper.cpp** (ggml.ai) — offline speech recognition, run as an external `WHISPER_BINARY`.
  Licence: MIT — https://github.com/ggml-org/whisper.cpp
- **Meta MMS-TTS checkpoints** (`facebook/mms-tts-*`) — offline voices for Tamil, Somali, Amharic, Bengali, Urdu and others, downloaded on demand into `data/voices/`.
  Licence: **CC-BY-NC 4.0 — non-commercial use only.** Do not use these voices in a revenue-generating deployment; use Piper voices instead.
  https://github.com/facebookresearch/fairseq/tree/main/examples/mms
- **uroman** (USC Information Sciences Institute) — transliteration for Ethiopic and other non-Latin scripts in the TTS path.
  Licence: Apache-2.0 — https://www.isi.edu/~ulf/uroman.html

## Search and data

- **FAISS** (Meta Research, `faiss-cpu`) — curriculum vector index.
  Licence: MIT — https://github.com/facebookresearch/faiss
- **sentence-transformers + paraphrase-multilingual-MiniLM-L12-v2** — multilingual embeddings for curriculum search.
  Licence: Apache-2.0 — https://www.sbert.net/
- **pyzipper** — encrypted student profile export/import.
  Licence: MIT — https://github.com/mithun50/pyzipper (as declared in package metadata)
- **dnslib** — captive-portal DNS responder.
  Licence: BSD — https://github.com/paulchakravarti/dnslib (as declared in package metadata)
- **python-zeroconf** — mDNS service advertisement (`learnlocal.local`).
  Licence: LGPL-2.1-or-later — https://github.com/python-zeroconf/python-zeroconf

## Cloud (optional, used only when configured)

- **boto3** (AWS SDK for Python) — S3 sync-hub uploads, active only when AWS keys are set.
  Licence: Apache-2.0 — https://github.com/boto/boto3

## Desktop wrapper

- **pywebview** — teacher desktop launcher window.
  Licence: BSD-3-Clause — https://github.com/r0x0r/pywebview
