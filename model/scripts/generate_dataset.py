import argparse
import random
from pathlib import Path
import numpy as np
import pretty_midi
from mido import Message
from pedalboard import Pedalboard, load_plugin, Distortion, HighpassFilter, Limiter
from pedalboard.io import AudioFile

PROJECT_ROOT = Path(__file__).resolve().parents[1]

SAMPLE_RATE = 16000  # Matches MuScriptor's native 16 kHz input rate
DURATION = 5.0
BASS_GM_PROGRAM = 38  # General MIDI Synth Bass 1 (verify against `muscriptor list-instruments`)

DEFAULT_PATHS = {
    "vital": r"C:\Program Files\Common Files\VST3\Vital.vst3",
    "surgext": r"C:\Program Files\Common Files\VST3\Surge XT.vst3",
}

# Safe macro knobs to slightly randomize per render for timbre variety
SAFE_RANDOM_PARAMS = {
    "vital": ["macro_1", "macro_2", "macro_3", "macro_4"],
    "surgext": ["macro_1", "macro_2", "macro_3", "macro_4"],
}


def generate_dubstep_midi(bpm: int):
    """Creates a 5.0s dubstep bass + drum PrettyMIDI object and mido message list."""
    pm = pretty_midi.PrettyMIDI(initial_tempo=bpm)
    bass_inst = pretty_midi.Instrument(program=BASS_GM_PROGRAM, is_drum=False, name="dubstep_bass")
    drum_inst = pretty_midi.Instrument(program=0, is_drum=True, name="drums")

    beat_sec = 60.0 / bpm
    sixteenth = beat_sec / 4.0
    root_note = random.choice([26, 28, 29, 31, 33])  # D1, E1, F1, G1, A1
    scale_offsets = [0, 3, 5, 7, 10, 12, 15, 19, 24]  # Minor pentatonic + octave screech jumps

    # 1. Generate half-time dubstep drums (Kick on 1, Snare on 3, 1/8th hats)
    t = 0.0
    step = 0
    kick_times = []
    while t < DURATION - 0.05:
        beat_in_bar = step % 16
        if beat_in_bar in (0, 10) and random.random() < 0.85:
            drum_inst.notes.append(pretty_midi.Note(115, 36, t, min(t + 0.1, DURATION)))
            kick_times.append(t)
        if beat_in_bar == 8:
            drum_inst.notes.append(pretty_midi.Note(120, 38, t, min(t + 0.12, DURATION)))
        if step % 2 == 0:
            drum_inst.notes.append(pretty_midi.Note(random.randint(70, 95), 42, t, min(t + 0.06, DURATION)))
        t += sixteenth
        step += 1

    # 2. Generate syncopated growl/screech bass pattern
    t = 0.0
    mido_msgs = []
    while t < DURATION - sixteenth:
        # Leave occasional rhythmic gaps (dubstep call-and-response)
        if random.random() < 0.22:
            t += sixteenth * random.choice([1, 2])
            continue

        # Choose note length: 1/16 stab, 1/8 wob, 1/4 growl, or triplet
        dur_steps = random.choices([1, 2, 4, 6], weights=[0.35, 0.35, 0.2, 0.1])[0]
        note_dur = min(dur_steps * sixteenth * 0.92, DURATION - t - 0.01)
        if note_dur <= 0.02:
            break

        pitch = root_note + random.choice(scale_offsets)
        vel = random.randint(100, 127)

        bass_inst.notes.append(pretty_midi.Note(vel, pitch, t, t + note_dur))
        mido_msgs.append(Message("note_on", note=pitch, velocity=vel, time=t))
        mido_msgs.append(Message("note_off", note=pitch, velocity=0, time=t + note_dur))

        t += dur_steps * sixteenth

    pm.instruments.extend([bass_inst, drum_inst])
    mido_msgs.sort(key=lambda m: m.time)
    return pm, mido_msgs, kick_times


def apply_sidechain_ducking(audio: np.ndarray, kick_times: list[float], sr: int) -> np.ndarray:
    """Applies simple volume ducking on kick hits so the model learns sidechained bass."""
    envelope = np.ones(audio.shape[-1], dtype=np.float32)
    duck_samples = int(0.14 * sr)
    curve = np.linspace(0.15, 1.0, duck_samples, dtype=np.float32)
    for kt in kick_times:
        start = int(kt * sr)
        end = min(start + duck_samples, envelope.shape[0])
        if end > start:
            envelope[start:end] = np.minimum(envelope[start:end], curve[: end - start])
    return audio * envelope


def synthesize_drum_clicks(pm: pretty_midi.PrettyMIDI, sr: int) -> np.ndarray:
    """Lightweight placeholder drum audio (replace with real WAV drum loops for best results)."""
    num_samples = int(DURATION * sr)
    mix = np.zeros((1, num_samples), dtype=np.float32)
    for inst in pm.instruments:
        if not inst.is_drum:
            continue
        for note in inst.notes:
            s = int(note.start * sr)
            if note.pitch == 36:  # Kick sine drop
                length = min(int(0.18 * sr), num_samples - s)
                t = np.linspace(0, 0.18, length, endpoint=False)
                freq = 130 * np.exp(-18 * t) + 42
                mix[0, s : s + length] += 0.6 * np.sin(2 * np.pi * np.cumsum(freq) / sr) * np.exp(-12 * t)
            elif note.pitch == 38:  # Snare noise burst
                length = min(int(0.16 * sr), num_samples - s)
                t = np.linspace(0, 0.16, length, endpoint=False)
                mix[0, s : s + length] += 0.45 * np.random.randn(length) * np.exp(-16 * t)
    return mix


def main():
    parser = argparse.ArgumentParser(description="Generate paired dubstep WAV + MIDI dataset.")
    parser.add_argument("--preset-dir", type=Path, default=PROJECT_ROOT / "presets")
    parser.add_argument("--out-dir", type=Path, default=PROJECT_ROOT / "data")
    parser.add_argument("--num-train", type=int, default=500)
    parser.add_argument("--num-val", type=int, default=50)
    args = parser.parse_args()

    # Discover all captured .bin presets grouped by synth
    all_presets = []
    for synth_name in ("vital", "surgext"):
        for bin_file in sorted((args.preset_dir / synth_name).glob("*.bin")):
            all_presets.append((synth_name, bin_file))

    if not all_presets:
        raise RuntimeError("No .bin presets found. Run scripts/capture_presets.py first.")

    # Split presets 90/10 so validation tests unseen synth patches
    random.shuffle(all_presets)
    split_idx = max(1, int(len(all_presets) * 0.9))
    splits = {
        "train": (all_presets[:split_idx], args.num_train),
        "val": (all_presets[split_idx:] or all_presets[:1], args.num_val),
    }

    # Load required VST3 plugins once
    loaded_synths = {}
    for synth_name, _ in all_presets:
        if synth_name not in loaded_synths:
            plugin = load_plugin(DEFAULT_PATHS[synth_name])
            if synth_name == "surgext":
                # Workaround: Surge XT requires one UI init before headless state loads
                plugin.show_editor()
            loaded_synths[synth_name] = plugin

    fx_chain = Pedalboard([
        Distortion(drive_db=8.0),
        HighpassFilter(cutoff_frequency_hz=28.0),
        Limiter(threshold_db=-1.0),
    ])

    for split_name, (preset_pool, count) in splits.items():
        split_dir = args.out_dir / split_name
        split_dir.mkdir(parents=True, exist_ok=True)

        for i in range(count):
            synth_name, bin_path = random.choice(preset_pool)
            synth = loaded_synths[synth_name]
            synth.raw_state = bin_path.read_bytes()

            # Gently nudge macro knobs for variation
            for macro in SAFE_RANDOM_PARAMS.get(synth_name, []):
                if macro in synth.parameters:
                    cur = getattr(synth, macro)
                    setattr(synth, macro, float(np.clip(cur + random.uniform(-0.12, 0.12), 0.0, 1.0)))

            bpm = random.choice([140, 145, 150])
            pm, mido_msgs, kick_times = generate_dubstep_midi(bpm)

            # Render mono bass audio
            bass_audio = synth(mido_msgs, sample_rate=SAMPLE_RATE, duration=DURATION, num_channels=1)
            bass_audio = fx_chain(bass_audio, SAMPLE_RATE)
            bass_audio = apply_sidechain_ducking(bass_audio, kick_times, SAMPLE_RATE)

            # Layer with drum audio (upgrade synthesize_drum_clicks with real sample loops when ready)
            drum_audio = synthesize_drum_clicks(pm, SAMPLE_RATE)
            final_mix = np.clip(bass_audio + drum_audio, -0.98, 0.98)

            stem = f"dubstep_{i:05d}"
            with AudioFile(str(split_dir / f"{stem}.wav"), "w", SAMPLE_RATE, num_channels=1) as af:
                af.write(final_mix)
            pm.write(str(split_dir / f"{stem}.mid"))

            if (i + 1) % 50 == 0:
                print(f"[{split_name}] Generated {i + 1}/{count} samples")


if __name__ == "__main__":
    main()
