# Project Handover: MuScriptor Fine-Tuning for Dubstep & EDM Bass Transcription

## 1. Objective
Fine-tune the open-weight **MuScriptor** audio-to-MIDI model (`MuScriptor/muscriptor-small` or `muscriptor-medium`) to accurately transcribe complex dubstep and EDM bass designs—specifically FM/wavetable growls, metallic screeches, wobbles, and sub-basses—inside dense mixes.

---

## 2. Environment & Infrastructure Strategy
* **Local Machine (Dataset Generation & Inference):** Running an AMD RX 9060 XT. Because consumer RDNA 4 PyTorch/ROCm support on Windows introduces high setup friction, local execution will be strictly dedicated to **headless audio/MIDI dataset generation** and post-training inference.
* **Cloud GPU (Model Training):** Training will be offloaded to an NVIDIA cloud instance (e.g., RunPod or Modal with an RTX 4090 / A10G, 24 GB VRAM) using standard CUDA (`cu128`) and `bf16` mixed precision.
* **Licensing Constraint:** MuScriptor weights are licensed under **CC BY-NC 4.0** (non-commercial research/personal use only).

---

## 3. Technical Architecture & Constraints
* **Audio Window:** MuScriptor processes mono audio in **5-second chunks** downsampled to **16 kHz** (10 ms frame resolution) converted to mel-spectrograms. All synthetic training clips must be exact 5.0-second segments.
* **Tokenization & Vocabulary:** MuScriptor predicts MT3-like tokens (`instrument`, `pitch`, `onset`, `offset`) using the 36-group `MT3_FULL_PLUS` taxonomy.
  * *No velocity, pitch bend, or CC tokens exist.*
  * Target bass tracks must consistently map to a single bass program/group (verify exact label via `muscriptor list-instruments`, e.g., `synth_bass` or `electric_bass`) so growls/screeches are not fragmented across guitar or synth lead classes.
  * Pitch glides and filter sweeps must be labeled cleanly (defaulting to the underlying root MIDI note triggers unless building multi-step pitch approximations).

---

## 4. Synthetic Dataset Pipeline (Zero-Cost VST3 Stack)
Instead of paid plugins (like Serum) or manual DAW exports, dataset generation runs headlessly in Python via **Spotify `pedalboard`** + **`mido` / `pretty_midi`**.

* **Synths:**
  * `Vital.vst3` (Free basic tier; full synthesis engine)
  * `Surge XT.vst3` (Free & open source; FM2/FM3, Twist, and wavetable engines)
* **Post-Processing FX:**
  * `pedalboard` built-in DSP (`Distortion`, `HighpassFilter`, `Compressor`, `Limiter`) + free **Kilohearts Essentials** VST3s (Comb Filter, Disperser/Phase Distortion, Formant Filter, Bitcrush).
* **Critical `pedalboard` VST3 Gotchas:**
  1. **Preset Loading:** `pedalboard` does not natively parse `.vital` JSON or `.fxp` files via `load_preset()`. Use a helper utility that launches `synth.show_editor()`, lets the user select a preset, and dumps `synth.raw_state` to `.bin` files. Batch generation then restores presets instantaneously via `synth.raw_state = bytes`.
  2. **Surge XT UI Bug:** Surge XT ignores state/parameter updates in headless mode until its editor has been initialized at least once per session. Always invoke `synth.show_editor()` once on startup for Surge XT instances.

---

## 5. Immediate Next Steps for Agent (Implementation Roadmap)

### Phase 1: Preset State Capture Tool (`scripts/capture_presets.py`)
* [ ] Write an interactive CLI script using `pedalboard.load_plugin()` that opens `Vital.vst3` and `Surge XT.vst3` editors (`synth.show_editor()`).
* [ ] On window close/prompt confirmation, serialize `synth.raw_state` to `presets/{synth_name}/{preset_name}.bin` and log exposed parameter keys (`synth.parameters.keys()`) to a JSON reference file for safe runtime randomization.

### Phase 2: Headless Dubstep Dataset Generator (`scripts/generate_dataset.py`)
* [ ] **MIDI Generator:** Build a procedural dubstep MIDI generator outputting 5.0-second clips at 140–150 BPM featuring:
  * Syncopated half-time rhythms, triplet rolls, 1/16th & 1/32nd stabs, and octave jumps (`F0`–`F3` range).
  * Matching drum tracks (kick on 1, snare on 3, off-beat hats) so the model learns bass isolation in full mixes.
* [ ] **Audio Renderer:** Load saved `.bin` states, randomize safe macro/filter/LFO parameters per sample, render stereo/mono audio via `pedalboard`, apply post-FX + sidechain-style volume ducking against kick triggers, and mix with drum stems.
* [ ] **Dataset Export:** Output paired `sample_{id}.wav` (44.1 kHz or 16 kHz mono) and `sample_{id}.mid` (with bass assigned to the target `MT3_FULL_PLUS` instrument) into `data/train` (90%) and `data/val` (10%, split by *unseen synth presets* to prevent timbre overfitting).

### Phase 3: MuScriptor Fine-Tuning Setup (`scripts/train_muscriptor.py`)
* [ ] Clone/integrate the official `muscriptor` codebase and verify the exact `MT3_FULL_PLUS` instrument mapping and prompt prelude tokenization (`muscriptor.tokenizer.mt3`).
* [ ] Package a self-contained training script (`bf16`, AdamW, `lr=2e-5`, validation tracking on onset/offset/pitch F1) and a `requirements.txt` / Docker setup ready to deploy to a 24 GB cloud NVIDIA GPU.
