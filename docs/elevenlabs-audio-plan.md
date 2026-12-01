# ElevenLabs audio plan

This plan upgrades ElevenLabs text to speech to regional Indian voices. The plan fixes silent fallbacks and adds read-aloud to surfaces that lack it. The plan keeps Piper and MMS as the offline path. The plan keeps Whisper local as the default speech to text path. PR 1 adds voice packs. PR 2 adds read-aloud everywhere. PR 3 adds fluency listening and regional passages. PR 4 adds persona tutor choice. PR 5 adds optional Scribe transcription. The operator lands the PRs after verification. Tests alone are not sufficient verification. A PR is verified only when its unit, live, and perf boxes are all checked.

## How to read this

One box is one unit of work. Every box names the evidence that checks it. A nested box is a sub-step of the box above it. Check a box only when its evidence exists, a file, a log line, a screenshot, a test run, or a SHA. The body is a how-to. The appendices explain and record.

The program runs `<plugin root>/skills/poteto-mode/playbooks/autopilot-stack.md`. The operator lands the PRs. Each owner stops at merge-ready.

Tests alone are not sufficient verification. A PR is verified only when its unit, live, and perf boxes are all checked.

## Program checklist

### Arm the program

- [ ] State the protocol and this plan to the operator, then stop. Start execution only on the operator's explicit go.
- [ ] Read these at program start. Re-read them at every tick.
  - [ ] `cat <plugin root>/skills/poteto-mode/playbooks/autopilot-stack.md`
  - [ ] `cat <plugin root>/skills/swarm/SKILL.md`
  - [ ] `cat <control skill path>` for the local stack before each lane.
  - [ ] `cat <plugin root>/skills/poteto-mode/playbooks/opening-a-pr.md`
  - [ ] `cat <plugin root>/skills/principle-guard-the-context-window/SKILL.md`
  - [ ] `cat <plugin root>/skills/principle-model-the-domain/SKILL.md`
  - [ ] `cat <plugin root>/skills/principle-laziness-protocol/SKILL.md`
  - [ ] `cat <plugin root>/skills/principle-sequence-verifiable-units/SKILL.md`
  - [ ] `cat <plugin root>/skills/principle-prove-it-works/SKILL.md`
  - [ ] `cat <plugin root>/skills/principle-boundary-discipline/SKILL.md`
  - [ ] `cat <plugin root>/skills/principle-experience-first/SKILL.md`
  - [ ] `cat <plugin root>/skills/technical-writing/SKILL.md`
  - [ ] `cat <plugin root>/skills/unslop/SKILL.md`
- [ ] On the operator's go, arm the audit tick as an hourly schedule_task bound to this thread with the tick prompt below. Never leave the cadence to memory.
- [ ] Use this tick prompt, verbatim. "Re-read the execution playbook from disk. Audit the operation against it and fix drift in this tick. Probe every active lane and judge progress by side effects only. Stand down a stuck lane and dispatch its replacement now. Then post a short status message to the operator in chat only when the audit found a tracked change that no earlier status message reported, such as a PR opened, a code-ready head, a round launched or closed, a verdict, a merge, a stuck agent and the action taken, a blocker added or cleared, or a decision only the operator can make. Name every such change and nothing else. Do not repeat a table, the merged list, or an unchanged blocker. If the audit found none, end the turn with no reply text. Either way, log this tick's row in your decision trail. The row names the items reported, or none."
- [ ] On the operator's hold or stand-down, send every owner a zero-writes order at once.

### Spawn owners

- [ ] Spawn one owner per PR with the full lifecycle the execution playbook names.
- [ ] Follow this dependency graph. Start dependent work only after its parent merges, or base it on the parent branch when the execution playbook stacks.
  - [ ] PR 1 is independent and first. Both branch from `main`.
  - [ ] PR 2 after PR 1. PR 2 stacks on the PR 1 branch.
  - [ ] PR 3 after PR 2. PR 3 stacks on the PR 2 branch.
  - [ ] PR 4 after PR 3. PR 4 stacks on the PR 3 branch.
  - [ ] PR 5 after PR 4. PR 5 stacks on the PR 4 branch.
- [ ] Hold the file boundaries. PR 1 touches only `learnlocal/app/services/tts_client.py`, `learnlocal/app/api/routes/feature1.py`, and `learnlocal/app/core/languages.py` plus TTS tests.
- [ ] Hold the file boundaries. PR 2 touches only `learnlocal/frontend/src/hooks/` and the read-aloud screens named in its Files block.
- [ ] Hold the file boundaries. PR 3 touches only `learnlocal/frontend/src/screens/DailyPracticePage.jsx` and fluency passage data in `learnlocal/frontend/src/`.
- [ ] Hold the file boundaries. PR 4 touches only `learnlocal/app/api/routes/persona.py`, `learnlocal/frontend/src/components/PersonaVoiceChat.jsx`, and the settings screen in `learnlocal/frontend/src/`.
- [ ] Hold the file boundaries. PR 5 touches only `learnlocal/app/services/whisper_client.py`, the Scribe client in `learnlocal/app/services/`, and the settings flag in `learnlocal/frontend/src/`.
- [ ] Hold the review gate. PR 2 through PR 5 change an interaction. They wait for the operator's review in chat with screenshots and a video before merge.

### PR mechanics, for every PR

- [ ] Resolve the forge once. Default to `gh`. `command -v origin` failed in the worktree, so record `gh` as the default. Use `gh` for every PR operation. Never require `gt`.
- [ ] Open the PR ready, never draft, per Opening a PR. Use `gh pr create --base <base-branch>` with the resolved forge. A stack child targets its parent branch.
- [ ] Run the repo's lint and typecheck once before the PR-facing push. Push with hooks on.
- [ ] Run `/deslop` before each commit and `/no-comments` before review.
- [ ] Triage every Bugbot and security-reviewer comment per bugbot triage guidance.
- [ ] Rebase onto current trunk before the code-ready report and babysit. Keep that merge base in fix rounds. Rebase again only at merge prep, on a `git merge-tree` conflict with trunk, on a CI failure that comes from a change on trunk, or when a known concurrent change to the same files lands.

### Verdict and merge, for every PR

- [ ] A full swarm runs once, at the code-ready head. Another full swarm runs only for new behavior, a redesign, or a large new diff. A rebase, a merge-conflict resolution, or a minor fix gets a single verifier at the new head, and a wording-only change gets none. Run each full swarm per `<plugin root>/skills/swarm/SKILL.md`. One gates lane. The ten live lanes from the PR's Verify, live block. The perf lane from its Verify, perf block. Two or more audit lanes, each with its own focus, that read the diff and the receipts and distrust the PR body. The root audits the receipts in the merge-ready report before the verdict.
- [ ] Judge every finding by the execution playbook's blocking rule. The verdict is clean when none blocks. A failure on trunk behavior in a lane marked `Regression lane against trunk.` is recorded against trunk and does not block the PR. A new head gets a fresh verdict, except for results that stay valid under the patch-id rule in shipping guidance.
- [ ] The operator lands the PRs bottom-up after a clean verdict. Each owner stops at merge-ready. Nobody pushes or merges without the operator's go.

### Boot recipe, for every live lane

Each live lane runs in its own worktree at the PR head. Drive through the control skill above.

- [ ] `git fetch origin <head-branch> && git checkout <head SHA>`.
- [ ] Start the backend with `uvicorn` on port 8000. Wait for ready.
- [ ] Start the frontend with `npm run dev` in `learnlocal/frontend`. Wait for ready.
- [ ] Serve HTTPS on port 8443 for mic lanes. Grant mic permission in the browser.
- [ ] Use the browser through preview tools for playback lanes. Deliver input only through preview commands. Use read-only diagnostics only for logs.
- [ ] Save every screenshot to `/tmp/swarm-<pr-id>/worker-<n>/<slug>.png` and return the paths with the report.

## Add voice packs and per language voices (PR 1)

**Depends on.** None. PR 1 branches from `main`.

**Files.**

- [ ] Edit `learnlocal/app/services/tts_client.py`.
- [ ] Edit `learnlocal/app/api/routes/feature1.py`.
- [ ] Edit `learnlocal/app/core/languages.py`.
- [ ] Edit TTS tests for `tts_client.py` and `feature1.py`.

**Build.**

- [ ] Add a voice packs registry in `tts_client.py`. The registry maps each language code to an ElevenLabs voice id and to offline voices where one exists.
- [ ] Fix language code normalization in `tts_client.py` against `languages.py`. The normalizer lowercases codes and maps legacy forms to keys in `languages.py`.
- [ ] Add an ElevenLabs voice id per language code. The online request sends text, model id, and voice id for the requested language.
- [ ] Fix the `zh-TW` mismatch. The key in `VOICE_MAP` matches the normalized code from `languages.py`.
- [ ] Add dedicated voices for `ml`, `mr`, `te`, `gu`, and `pa` in the registry. These languages stop falling back to English Piper online.
- [ ] Cover `kn`, `hi`, `ta`, and `bn` with dedicated voices in the registry. The registry records the chosen voice for each language.
- [ ] Preserve Piper and MMS fallback offline in `tts_client.py`. The order stays ElevenLabs cache, then ElevenLabs online, then Piper or MMS, then silence stub.
- [ ] Extend `get_tts_status` in `tts_client.py` and `feature1.py`. The status lists each language, its online voice, its offline voice, and its cache state.
- [ ] Extend the warm-cache route in `feature1.py`. The route warms cache for each language in the registry.

**You see.**

- [ ] A TTS request for `ml`, `mr`, `te`, `gu`, or `pa` online returns audio in that language. The log shows the chosen voice id for the requested language.
- [ ] A TTS request with forced offline returns Piper or MMS audio in the requested language where a voice exists. The silence stub appears only when no voice exists.
- [ ] Status output lists a voice for every language in the registry. The screen shows the online voice and the offline voice for each language.

**Verify, unit.** Tests alone are not sufficient verification. A PR is verified only when its unit, live, and perf boxes are all checked.

- [ ] Add a test that `ml` maps to a dedicated ElevenLabs voice id. Run the TTS tests.
- [ ] Add a test that `mr`, `te`, `gu`, and `pa` map to dedicated voices. Run the TTS tests.
- [ ] Add a test that `zh-TW` normalizes to the key used by the registry. Run the TTS tests.
- [ ] Add a test that offline fallback returns Piper or MMS audio and not silence for covered languages. Run the TTS tests.
- [ ] Add a test that `get_tts_status` lists every language in the registry. Run the TTS tests.

**Verify, live.** Tests alone are not sufficient verification. A PR is verified only when its unit, live, and perf boxes are all checked. Ten lanes on `muse/muse-ember-1.0[1m]` at the PR head, per the boot recipe.

- [ ] Lane 1. Regression lane against trunk. Run read-aloud in Hindi on TranslateLearn at trunk and head. If trunk lacks regional voice, record that fact and gate Malayalam voice plus audible correct language at head. Save `/tmp/swarm-pr1/worker-1/hindi-regression.png`. Pass when Hindi plays in Hindi at head and the trunk result is recorded.
- [ ] Lane 2. Request Malayalam speech through TranslateLearn with online mode on. Save `/tmp/swarm-pr1/worker-2/malayalam.png`. Pass when audio plays and the log names the Malayalam voice id.
- [ ] Lane 3. Request Marathi speech through TranslateLearn with online mode on. Save `/tmp/swarm-pr1/worker-3/marathi.png`. Pass when audio plays and the log names the Marathi voice id.
- [ ] Lane 4. Request Telugu speech through TranslateLearn with online mode on. Save `/tmp/swarm-pr1/worker-4/telugu.png`. Pass when audio plays and the log names the Telugu voice id.
- [ ] Lane 5. Request Gujarati speech through TranslateLearn with online mode on. Save `/tmp/swarm-pr1/worker-5/gujarati.png`. Pass when audio plays and the log names the Gujarati voice id.
- [ ] Lane 6. Request Punjabi speech through TranslateLearn with online mode on. Save `/tmp/swarm-pr1/worker-6/punjabi.png`. Pass when audio plays and the log names the Punjabi voice id.
- [ ] Lane 7. Request Kannada, Tamil, and Bengali speech in turn. Save `/tmp/swarm-pr1/worker-7/kan-tam-ben.png`. Pass when each plays in its language and the log names a dedicated voice per language.
- [ ] Lane 8. Force offline mode and request Hindi plus Malayalam speech. Save `/tmp/swarm-pr1/worker-8/offline.png`. Pass when Piper or MMS audio plays and no silence stub is returned.
- [ ] Lane 9. Open the TTS status surface and warm cache for the registry. Save `/tmp/swarm-pr1/worker-9/status-warm.png`. Pass when status lists every registry language and warm cache reports success per language.
- [ ] Lane 10. Request Traditional Chinese speech with code `zh-TW`. Save `/tmp/swarm-pr1/worker-10/zh-tw.png`. Pass when the correct voice plays and the log shows normalized code `zh-TW`.

**Verify, perf.** Tests alone are not sufficient verification. A PR is verified only when its unit, live, and perf boxes are all checked.

- [ ] Metric. Time to first decoded frame for speak-stream in Hindi and Malayalam, cache cleared and cache warm.
- [ ] Probe. Send the same short text at trunk and head, interleaved. Measure time to first decoded frame for each run.
- [ ] Baseline. Record the trunk median latency first.
- [ ] Rule. Head median must not exceed trunk median by more than 10 percent. Cache warm median must stay under 300 ms.

**Review gate.** None. PR 1 is not review gated.

**Merge.**

- [ ] Root's clean verdict at the exact head SHA.
- [ ] Bugbot triage done.
- [ ] Rebased onto current trunk after the verdict, patch-id unchanged.
- [ ] The operator lands PR 1 bottom-up. The owner stops at merge-ready.

## Add read-aloud everywhere (PR 2)

**Depends on.** PR 1. PR 2 stacks on the PR 1 branch.

**Files.**

- [ ] Create `learnlocal/frontend/src/hooks/useTTS.js`.
- [ ] Edit `learnlocal/frontend/src/screens/TranslateLearn.jsx`.
- [ ] Edit `learnlocal/frontend/src/screens/LiveTranslator.jsx`.
- [ ] Edit `learnlocal/frontend/src/screens/StudentSession.jsx`.
- [ ] Edit quiz card components in `learnlocal/frontend/src/`.
- [ ] Edit course and material viewer screens in `learnlocal/frontend/src/`.
- [ ] Edit the live quiz screen in `learnlocal/frontend/src/`.
- [ ] Edit student live class chunk components in `learnlocal/frontend/src/`.

**Build.**

- [ ] Create a shared `useTTS` hook in `learnlocal/frontend/src/hooks/useTTS.js`. The hook owns fetch to speak-stream, playback, stop, and error state.
- [ ] Replace the copy pasted hook in `TranslateLearn.jsx` and `LiveTranslator.jsx` with the shared hook. Both screens call speak-stream through the hook.
- [ ] Fix the 3000 char single request with paragraph chunking in `useTTS`. The hook splits text by paragraph and plays chunks in order.
- [ ] Add speaker controls to tutor chat in `StudentSession.jsx`. Each tutor message gets a speaker button.
- [ ] Add speaker controls to quiz cards in `learnlocal/frontend/src/`. Each card gets a speaker button for the question.
- [ ] Add speaker controls to course and material viewers in `learnlocal/frontend/src/`. Each section gets a speaker button.
- [ ] Add speaker controls to the live quiz screen in `learnlocal/frontend/src/`. The question and feedback get speaker buttons.
- [ ] Add speaker controls to student live class chunks in `learnlocal/frontend/src/`. Each chunk gets a speaker button.

**You see.**

- [ ] A tutor chat message shows a speaker button and plays audio on click. The button shows stop while audio plays.
- [ ] Long text over 3000 chars plays through paragraph chunks without error. The network log shows one request per chunk.
- [ ] TranslateLearn and LiveTranslator keep prior behavior through the shared hook. The prior panels play the same text with the same voice.

**Verify, unit.** Tests alone are not sufficient verification. A PR is verified only when its unit, live, and perf boxes are all checked.

- [ ] Add a test that `useTTS` splits 5000 chars by paragraph into sequential chunks. Run the frontend tests.
- [ ] Add a test that `useTTS` stops playback and clears state on a second click. Run the frontend tests.
- [ ] Add a test that tutor chat renders a speaker button per tutor message. Run the frontend tests.
- [ ] Add a test that quiz cards and viewers render speaker buttons. Run the frontend tests.

**Verify, live.** Tests alone are not sufficient verification. A PR is verified only when its unit, live, and perf boxes are all checked. Ten lanes on `muse/muse-ember-1.0[1m]` at the PR head, per the boot recipe.

- [ ] Lane 1. Regression lane against trunk. Run read-aloud on TranslateLearn in Hindi at trunk and head. If trunk lacks new surfaces, record that fact and gate shared-hook playback plus end state of audible audio at head. Save `/tmp/swarm-pr2/worker-1/translate-regression.png`. Pass when TranslateLearn plays Hindi at trunk and head and the hook log matches.
- [ ] Lane 2. Open tutor chat in `StudentSession.jsx` and play a tutor message. Save `/tmp/swarm-pr2/worker-2/tutor-chat.png`. Pass when the speaker button plays the message and shows stop during playback.
- [ ] Lane 3. Open quiz cards and play one question. Save `/tmp/swarm-pr2/worker-3/quiz-card.png`. Pass when the question reads aloud and the button shows stop during playback.
- [ ] Lane 4. Open a course page and play one section. Save `/tmp/swarm-pr2/worker-4/course.png`. Pass when the section reads aloud in the selected language.
- [ ] Lane 5. Open the material viewer and play one passage. Save `/tmp/swarm-pr2/worker-5/material.png`. Pass when the passage reads aloud without page error.
- [ ] Lane 6. Open live quiz and play the question plus feedback. Save `/tmp/swarm-pr2/worker-6/live-quiz.png`. Pass when both question and feedback read aloud in order.
- [ ] Lane 7. Open student live class and play one chunk. Save `/tmp/swarm-pr2/worker-7/live-class.png`. Pass when the chunk reads aloud and stop halts playback.
- [ ] Lane 8. Play a 5000 char passage through the shared hook. Save `/tmp/swarm-pr2/worker-8/long-chunk.png`. Pass when all paragraphs play in order and each chunk is a separate request.
- [ ] Lane 9. Switch the new surface to Malayalam and play one item. Save `/tmp/swarm-pr2/worker-9/malayalam-new.png`. Pass when audio plays in Malayalam with the Malayalam voice id in the log.
- [ ] Lane 10. Force offline mode and play one tutor message. Save `/tmp/swarm-pr2/worker-10/offline-read.png`. Pass when Piper or MMS audio plays and the hook shows no online error.

**Verify, perf.** Tests alone are not sufficient verification. A PR is verified only when its unit, live, and perf boxes are all checked.

- [ ] Metric. Time from speaker click to audible start for tutor chat and quiz card read-aloud, trunk has no control so head isolated.
- [ ] Probe. Click speaker at head and measure time to first audible frame through preview timing and network log.
- [ ] Baseline. Record the head median of five runs as the isolated baseline plus trunk TranslateLearn click latency.
- [ ] Rule. Head median click to audible must stay under 800 ms. Head median must not exceed trunk TranslateLearn median by more than 15 percent.

**Review gate.** The operator reviews before merge.

- [ ] Copy lane 2 and lane 3 screenshots into the review set for the operator. The operator sees tutor chat and quiz card speaker controls.
- [ ] Record a 30 to 60 second video of read-aloud on tutor chat, quiz cards, and course viewers. Save the video for the operator.
- [ ] Post the screenshots and the video in chat for the operator. Stop at merge-ready. Wait for the operator's click.

**Merge.**

- [ ] Root's clean verdict at the exact head SHA.
- [ ] Bugbot triage done.
- [ ] Rebased onto current trunk after the verdict, patch-id unchanged.
- [ ] The operator lands PR 2 bottom-up. The owner stops at merge-ready.

## Add fluency listen and regional passages (PR 3)

**Depends on.** PR 2. PR 3 stacks on the PR 2 branch.

**Files.**

- [ ] Edit `learnlocal/frontend/src/screens/DailyPracticePage.jsx`.
- [ ] Create fluency passage data in `learnlocal/frontend/src/`.
- [ ] Edit the fluency scoring call in `learnlocal/frontend/src/` to send language.

**Build.**

- [ ] Add regional fluency passages in Kannada, Hindi, Telugu, Malayalam, and Marathi plus English. The passage data names language and text per passage.
- [ ] Add hear the passage controls in `DailyPracticePage.jsx`. The controls use the shared `useTTS` hook and speak in the selected language.
- [ ] Send the language field for passage display and for scoring. The UI sends the selected language on every fluency request.
- [ ] Keep ASR scoring optional in `DailyPracticePage.jsx`. Recording works without a score when ASR is off.

**You see.**

- [ ] The fluency screen lists passages for each of the six languages. Each passage plays in its own language on click.
- [ ] The user can listen before recording. The passage audio plays through `useTTS` with the selected language voice.
- [ ] Recording still offers scoring. The score appears when ASR returns a result and is absent when ASR is off.

**Verify, unit.** Tests alone are not sufficient verification. A PR is verified only when its unit, live, and perf boxes are all checked.

- [ ] Add a test that passage data holds six languages with text per passage. Run the frontend tests.
- [ ] Add a test that hear the passage plays through `useTTS` with the selected language. Run the frontend tests.
- [ ] Add a test that the fluency request sends the language field. Run the frontend tests.
- [ ] Add a test that ASR scoring is optional and the flow works without a score. Run the frontend tests.

**Verify, live.** Tests alone are not sufficient verification. A PR is verified only when its unit, live, and perf boxes are all checked. Ten lanes on `muse/muse-ember-1.0[1m]` at the PR head, per the boot recipe.

- [ ] Lane 1. Regression lane against trunk. Run the English fluency passage at trunk and head. If trunk lacks regional passages, record that fact and gate hear-the-passage playback plus end state of audible passage at head. Save `/tmp/swarm-pr3/worker-1/english-regression.png`. Pass when English plays at trunk and head and the trunk fact is recorded.
- [ ] Lane 2. Select Kannada and play the passage. Save `/tmp/swarm-pr3/worker-2/kannada.png`. Pass when audio plays in Kannada with the Kannada voice id in the log.
- [ ] Lane 3. Select Hindi and play the passage. Save `/tmp/swarm-pr3/worker-3/hindi.png`. Pass when audio plays in Hindi with the Hindi voice id in the log.
- [ ] Lane 4. Select Telugu and play the passage. Save `/tmp/swarm-pr3/worker-4/telugu.png`. Pass when audio plays in Telugu with the Telugu voice id in the log.
- [ ] Lane 5. Select Malayalam and play the passage. Save `/tmp/swarm-pr3/worker-5/malayalam.png`. Pass when audio plays in Malayalam with the Malayalam voice id in the log.
- [ ] Lane 6. Select Marathi and play the passage. Save `/tmp/swarm-pr3/worker-6/marathi.png`. Pass when audio plays in Marathi with the Marathi voice id in the log.
- [ ] Lane 7. Listen to a passage, then record and stop. Save `/tmp/swarm-pr3/worker-7/listen-record.png`. Pass when listen plays first and recording captures audio after listen stops.
- [ ] Lane 8. Record with HTTPS mic on port 8443 and submit with language. Save `/tmp/swarm-pr3/worker-8/mic-record.png`. Pass when mic audio is captured and the request carries the selected language.
- [ ] Lane 9. Turn ASR scoring off and record with the flow still valid. Save `/tmp/swarm-pr3/worker-9/asr-off.png`. Pass when the page completes the flow with no score and no page error.
- [ ] Lane 10. Play the same passage online and offline in Hindi. Save `/tmp/swarm-pr3/worker-10/passage-offline.png`. Pass when online uses ElevenLabs voice and offline uses Piper or MMS voice.

**Verify, perf.** Tests alone are not sufficient verification. A PR is verified only when its unit, live, and perf boxes are all checked.

- [ ] Metric. Time from hear the passage click to audible start for Kannada and Hindi passages.
- [ ] Probe. Click hear the passage at trunk for English and at head for each language, interleaved. Measure time to first audible frame.
- [ ] Baseline. Record the trunk English median first.
- [ ] Rule. Head median must not exceed trunk English median by more than 15 percent. Head isolated median must stay under 800 ms.

**Review gate.** The operator reviews before merge.

- [ ] Copy lane 2 and lane 3 screenshots into the review set for the operator. The operator sees Kannada and Hindi hear controls.
- [ ] Record a 30 to 60 second video of listening and recording in two languages. Save the video for the operator.
- [ ] Post the screenshots and the video in chat for the operator. Stop at merge-ready. Wait for the operator's click.

**Merge.**

- [ ] Root's clean verdict at the exact head SHA.
- [ ] Bugbot triage done.
- [ ] Rebased onto current trunk after the verdict, patch-id unchanged.
- [ ] The operator lands PR 3 bottom-up. The owner stops at merge-ready.

## Present persona tutor choice (PR 4)

**Depends on.** PR 3. PR 4 stacks on the PR 3 branch.

**Files.**

- [ ] Edit `learnlocal/app/api/routes/persona.py`.
- [ ] Edit `learnlocal/frontend/src/components/PersonaVoiceChat.jsx`.
- [ ] Edit the settings screen in `learnlocal/frontend/src/` for tutor choice.
- [ ] Edit `learnlocal/app/services/tts_client.py` only if the tutor voice needs a registry entry.

**Build.**

- [ ] Present the option to replace the Beyond Presence new tab flow with an in-page ElevenLabs tutor voice or keep both in `PersonaVoiceChat.jsx`. The choice offers in-page only and both.
- [ ] Add the in-page tutor voice in `PersonaVoiceChat.jsx`. The tutor reply plays through `useTTS` with the registry voice and stays in the page.
- [ ] Keep the Beyond Presence URL flow when both is chosen in `PersonaVoiceChat.jsx`. Both modes stay available for one turn.
- [ ] Gate the choice behind settings in `learnlocal/frontend/src/`. The setting defaults to current behavior.

**You see.**

- [ ] Settings shows tutor choice with in-page and both options. The selected option persists after reload.
- [ ] In-page mode plays a tutor reply without opening a new tab. The page URL stays on the LearnLocal page during playback.
- [ ] Both mode shows in-page audio and the Beyond Presence link. The user can pick either path for one turn.

**Verify, unit.** Tests alone are not sufficient verification. A PR is verified only when its unit, live, and perf boxes are all checked.

- [ ] Add a test that the default setting keeps current behavior. Run the frontend tests.
- [ ] Add a test that in-page mode plays without a new tab. Run the frontend tests.
- [ ] Add a test that both mode shows audio and the Beyond Presence link. Run the frontend tests.
- [ ] Add a test that the settings choice persists after reload. Run the frontend tests.

**Verify, live.** Tests alone are not sufficient verification. A PR is verified only when its unit, live, and perf boxes are all checked. Ten lanes on `muse/muse-ember-1.0[1m]` at the PR head, per the boot recipe.

- [ ] Lane 1. Regression lane against trunk. Open persona voice at trunk and head with default settings. If trunk lacks in-page voice, record that fact and gate in-page voice plus end state of in-page playback at head. Save `/tmp/swarm-pr4/worker-1/persona-regression.png`. Pass when trunk opens Beyond Presence and head records the trunk fact.
- [ ] Lane 2. Set tutor choice to in-page, reload, and read the setting. Save `/tmp/swarm-pr4/worker-2/setting-persist.png`. Pass when the setting shows in-page after reload.
- [ ] Lane 3. Send one tutor turn in in-page mode and listen. Save `/tmp/swarm-pr4/worker-3/in-page.png`. Pass when the reply plays in page and no new tab opens.
- [ ] Lane 4. Set tutor choice to both and send one tutor turn. Save `/tmp/swarm-pr4/worker-4/both.png`. Pass when the page shows in-page audio and the Beyond Presence link for that turn.
- [ ] Lane 5. Open the Beyond Presence link from both mode. Save `/tmp/swarm-pr4/worker-5/beyond-link.png`. Pass when the link opens Beyond Presence in a new tab.
- [ ] Lane 6. Ask one tutor turn in Hindi and listen. Save `/tmp/swarm-pr4/worker-6/tutor-hindi.png`. Pass when the reply plays in Hindi with the Hindi voice id in the log.
- [ ] Lane 7. Ask one tutor turn in Tamil and listen. Save `/tmp/swarm-pr4/worker-7/tutor-tamil.png`. Pass when the reply plays in Tamil with the Tamil voice id in the log.
- [ ] Lane 8. Force offline mode and ask one tutor turn. Save `/tmp/swarm-pr4/worker-8/tutor-offline.png`. Pass when the reply plays with Piper or MMS voice and shows offline state.
- [ ] Lane 9. Start in-page playback and click stop mid reply. Save `/tmp/swarm-pr4/worker-9/tutor-stop.png`. Pass when stop halts playback within one second.
- [ ] Lane 10. Confirm the page URL stays on LearnLocal during in-page playback. Save `/tmp/swarm-pr4/worker-10/url-stable.png`. Pass when the URL shows no new tab and no navigation away during playback.

**Verify, perf.** Tests alone are not sufficient verification. A PR is verified only when its unit, live, and perf boxes are all checked.

- [ ] Metric. Time from tutor reply ready to audible start for in-page voice.
- [ ] Probe. Send the same tutor turn at trunk for Beyond Presence handoff and at head for in-page playback, interleaved. Measure time to usable audio path.
- [ ] Baseline. Record the trunk Beyond Presence handoff median first.
- [ ] Rule. Head in-page median must stay under 1000 ms. Head median must not exceed trunk handoff median by more than 20 percent.

**Review gate.** The operator reviews before merge.

- [ ] Copy lane 3 and lane 4 screenshots into the review set for the operator. The operator sees in-page and both modes.
- [ ] Record a 30 to 60 second video of in-page tutor voice and both mode selection. Save the video for the operator.
- [ ] Post the screenshots and the video in chat for the operator. Stop at merge-ready. Wait for the operator's click.

**Merge.**

- [ ] Root's clean verdict at the exact head SHA.
- [ ] Bugbot triage done.
- [ ] Rebased onto current trunk after the verdict, patch-id unchanged.
- [ ] The operator lands PR 4 bottom-up. The owner stops at merge-ready.

## Add STT quality behind a flag (PR 5)

**Depends on.** PR 4. PR 5 stacks on the PR 4 branch.

**Files.**

- [ ] Edit `learnlocal/app/services/whisper_client.py`.
- [ ] Create the Scribe client in `learnlocal/app/services/`.
- [ ] Edit fluency and live translation routes in `learnlocal/app/api/routes/feature1.py`.
- [ ] Edit the settings flag in `learnlocal/frontend/src/`.
- [ ] Create `docs/elevenlabs-stt-cost.md` in the worktree.

**Build.**

- [ ] Add an optional ElevenLabs Scribe path in `learnlocal/app/services/`. The path sends audio to Scribe and returns transcript and language.
- [ ] Route fluency and live translation through Scribe when the flag is on. Whisper stays the path when the flag is off in `whisper_client.py`.
- [ ] Keep Whisper local as default in `whisper_client.py`. The flag defaults to off.
- [ ] Document cost and offline tradeoff in `docs/elevenlabs-stt-cost.md`. The doc lists per minute cost, offline behavior, and when to use each path.

**You see.**

- [ ] Flag off keeps local Whisper behavior. The transcript matches trunk for the same audio.
- [ ] Flag on uses Scribe for fluency and live translation. The screen shows the transcript from Scribe.
- [ ] The cost doc lists cost and offline tradeoff. The doc names per minute cost and offline limits.

**Verify, unit.** Tests alone are not sufficient verification. A PR is verified only when its unit, live, and perf boxes are all checked.

- [ ] Add a test that flag off calls Whisper local. Run the STT tests.
- [ ] Add a test that flag on calls Scribe and returns transcript plus language. Run the STT tests.
- [ ] Add a test that flag off is the default. Run the STT tests.
- [ ] Add a test that offline with flag on falls back to Whisper. Run the STT tests.

**Verify, live.** Tests alone are not sufficient verification. A PR is verified only when its unit, live, and perf boxes are all checked. Ten lanes on `muse/muse-ember-1.0[1m]` at the PR head, per the boot recipe.

- [ ] Lane 1. Regression lane against trunk. Run fluency transcription with flag off at trunk and head. If trunk lacks the flag, record that fact and gate Whisper default plus end state of transcript at head. Save `/tmp/swarm-pr5/worker-1/whisper-regression.png`. Pass when trunk and head transcripts match for the same audio and the trunk fact is recorded.
- [ ] Lane 2. Turn flag on and submit one fluency recording. Save `/tmp/swarm-pr5/worker-2/scribe-fluency.png`. Pass when the screen shows a Scribe transcript and the log names Scribe.
- [ ] Lane 3. Turn flag on and speak one live translation turn. Save `/tmp/swarm-pr5/worker-3/scribe-live.png`. Pass when the transcript comes from Scribe and translation still works.
- [ ] Lane 4. Turn flag off, reload, and submit one recording. Save `/tmp/swarm-pr5/worker-4/flag-default.png`. Pass when the log shows Whisper local and the setting read shows off.
- [ ] Lane 5. Submit Kannada and Hindi audio with flag on. Save `/tmp/swarm-pr5/worker-5/scribe-regional.png`. Pass when each transcript matches the spoken language and the log shows correct language.
- [ ] Lane 6. Submit English audio with flag on. Save `/tmp/swarm-pr5/worker-6/scribe-english.png`. Pass when the transcript arrives and the log shows Scribe English.
- [ ] Lane 7. Turn flag on, force offline, and submit one recording. Save `/tmp/swarm-pr5/worker-7/scribe-offline.png`. Pass when the request falls back to Whisper local and the screen shows offline state.
- [ ] Lane 8. Toggle the flag on, reload, and read the setting. Save `/tmp/swarm-pr5/worker-8/flag-persist.png`. Pass when the setting shows on after reload.
- [ ] Lane 9. Record with HTTPS mic on port 8443 with flag on. Save `/tmp/swarm-pr5/worker-9/mic-scribe.png`. Pass when mic audio is captured and the transcript comes from Scribe.
- [ ] Lane 10. Open the cost doc in the worktree. Save `/tmp/swarm-pr5/worker-10/cost-doc.png`. Pass when the doc shows per minute cost and offline limits on screen.

**Verify, perf.** Tests alone are not sufficient verification. A PR is verified only when its unit, live, and perf boxes are all checked.

- [ ] Metric. Transcription latency for a 10 second clip through Whisper local and through Scribe.
- [ ] Probe. Submit the same clip at trunk with Whisper and at head with flag on and off, interleaved. Measure submit to transcript visible.
- [ ] Baseline. Record the trunk Whisper median first.
- [ ] Rule. Head Scribe median must stay under 2500 ms. Head flag-off median must not exceed trunk median by more than 10 percent.

**Review gate.** The operator reviews before merge.

- [ ] Copy lane 2 and lane 4 screenshots into the review set for the operator. The operator sees Scribe and Whisper modes.
- [ ] Record a 30 to 60 second video of flag on and flag off transcription. Save the video for the operator.
- [ ] Post the screenshots and the video in chat for the operator. Stop at merge-ready. Wait for the operator's click.

**Merge.**

- [ ] Root's clean verdict at the exact head SHA.
- [ ] Bugbot triage done.
- [ ] Rebased onto current trunk after the verdict, patch-id unchanged.
- [ ] The operator lands PR 5 bottom-up. The owner stops at merge-ready.

## Close the program

- [ ] Every box above is checked with its evidence.
- [ ] Reply to the operator with the report the execution playbook names.

## Appendix A. Prototype evidence

No prototype ran for this plan. The explorer findings shape the ledger below. The open questions that stay unproven are listed after the ledger.

- The backend owns TTS in `learnlocal/app/api/routes/feature1.py`. The synthesis lives in `learnlocal/app/services/tts_client.py`. This shapes PR 1.
- `VOICE_MAP` covers 19 codes. Five languages fall back to English Piper online. This shapes PR 1.
- One global voice serves all languages. The payload sends text and model id only. This shapes PR 1.
- Offline gating is class wide in `learnlocal/app/services/model_client.py`. This shapes PR 1 offline order and PR 2 offline lanes.
- The frontend hook is copy pasted in `TranslateLearn.jsx` and `LiveTranslator.jsx`. Both call speak-stream with raw fetch. This shapes PR 2 shared hook.
- Fluency passages are English only and hardcoded in `DailyPracticePage.jsx`. The endpoint accepts a language field the UI never sends as non English. This shapes PR 3.
- Persona voice hands out a Beyond Presence URL and opens a new tab. LearnLocal produces no persona audio. This shapes PR 4.
- Whisper STT is local only in `whisper_client.py` with tiny as default. Scribe has no backend path. This shapes PR 5.
- Every TTS failure returns a 44 byte silence WAV. The frontend treats zero decoded audio as a Web Speech fallback signal. This shapes PR 1 status and PR 2 error state.

Unproven questions are the exact ElevenLabs voice ids per language. The Scribe per minute cost in this deployment is unproven. The real mic behavior on port 8443 is unproven until lane work runs.

## Appendix B. Alternatives rejected

- One global ElevenLabs voice for all languages lost. It forces English voice behavior for Malayalam, Marathi, Telugu, Gujarati, and Punjabi. PR 1 adds per language voices.
- Per surface copy pasted hooks lost. Duplication hides chunking fixes and error handling. PR 2 adds one shared hook.
- Always on Scribe lost. It adds cost and breaks offline use. PR 5 keeps Whisper local as default and gates Scribe behind a flag.
- Replacing Beyond Presence outright lost. Teachers may still want the external tutor. PR 4 keeps both behind settings.
- Server side chunking in `tts_client.py` lost. Paragraph chunking belongs at the playback edge where stop and resume live. PR 2 puts chunking in `useTTS`.

## Appendix C. Risks

- Silent fallback masks errors in PR 1. The owner watches the silence stub log on every failure. The status surface must name voice per language.
- Cache key includes language but the online render does not in PR 1. The owner watches cache hit logs per language. Warm cache must run per registry language.
- Offline gating is class wide in PR 1. The owner watches forced offline lanes on every read-aloud surface. PR 1 keeps offline order explicit.
- The 44 byte silence WAV hides failures in PR 2. The owner watches the shared hook error state on each new surface. No surface may treat silence as success.
- Mic lanes need HTTPS on port 8443 in PR 3 and PR 5. The owner watches mic permission and HTTPS cert state before each mic lane.
- Cost and offline tradeoff for Scribe lands in PR 5. The owner watches the cost doc and the flag default. Flag on must never become the silent default.

## Appendix D. Links and reading list

- Read `PROBLEM_STATEMENT.md` in the worktree before editing. It names ElevenLabs online and Piper or MMS offline with per language voice overrides for Hindi, Tamil, Telugu, and Kannada.
- Read `learnlocal/app/services/tts_client.py` before PR 1. Read `learnlocal/app/api/routes/feature1.py` before PR 1 and PR 5.
- Read `learnlocal/app/core/languages.py` before PR 1. Read `learnlocal/frontend/src/hooks/` after PR 2 creates it.
- Give `<plugin root>/skills/how/SKILL.md` to PR 1 and PR 2 owners. Both touch shared state and cross file contracts.
- Give `<plugin root>/skills/interrogate/SKILL.md` to PR 2, PR 4, and PR 5 owners. Each changes interaction or ships a flag that changes behavior.
- Keep the trail per `<plugin root>/skills/show-me-your-work/SKILL.md`. Each lane keeps branch, SHA, and screenshot paths together.
- Backend runs with `uvicorn` on port 8000. Frontend runs with `npm run dev` in `learnlocal/frontend`. Mic lanes use HTTPS on port 8443.
