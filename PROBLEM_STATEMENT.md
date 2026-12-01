# PROBLEM STATEMENT — UnlockED: Unlocking Educational Potential, Empowering Futures

> **Track:** UnlockED — Unlocking Educational Potential, Empowering Futures
> **Problem chosen:** #2 Low-Bandwidth Adaptive Learning for Rural Schools
> **Project:** LearnLocal — offline-first, adaptive learning for low-connectivity classrooms

## The problem

Rural students suffer educational loss from poor internet connectivity and lack of
personalized learning support. Primary and secondary students in rural/remote schools —
often in multi-grade classrooms with one teacher — cannot rely on cloud apps, video
streaming, or always-online tutors.

**Who it affects:** Primary and secondary students in rural/remote schools;
multi-grade classroom teachers with limited devices and intermittent connectivity.

**Strong build (track brief):** An offline-first, adaptive learning application that
syncs content when connectivity is available and provides personalized practice
exercises in regional languages.

## What LearnLocal does about it

- **Offline-first by design:** runs fully on a classroom LAN / local server; no
  internet required for daily learning. Content syncs opportunistically when
  connectivity appears (`sync_service.py`, `network.py`, `mdns_server.py`).
- **Adaptive practice:** curriculum-indexed exercises with student progress tracking,
  report cards, and teacher co-pilot insights (`faiss_store.py`, `client_tracker.py`,
  `student_transfer.py`).
- **Regional-language voice:** ElevenLabs cloud TTS when online, Piper/MMS local TTS
  offline; Whisper transcription; per-language voice overrides incl. Hindi, Tamil,
  Telugu, Kannada (`tts_client.py`, `elevenlabs_client.py`, `whisper_client.py`).
- **Classroom-ready packaging:** Electron desktop app for Windows/macOS, PWA frontend,
  local curriculum ingestion with OCR (`desktop/`, `learnlocal/frontend/`,
  `ocr_client.py`).

## Tech

Python (FastAPI), React + Vite PWA, Electron, FAISS, SQLite, Piper/MMS + Whisper +
ElevenLabs, mDNS/DNS classroom networking.

## Success criteria

1. Full lesson + practice loop works with zero internet.
2. Sync merges cleanly when connectivity returns (no data loss).
3. Practice adapts per student; teacher sees report cards and co-pilot suggestions.
4. Regional-language audio works offline (local TTS) and upgrades online (ElevenLabs).
