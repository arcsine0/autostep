import argparse
import json
from pathlib import Path
from pedalboard import load_plugin

PROJECT_ROOT = Path(__file__).resolve().parents[1]

DEFAULT_PATHS = {
    "vital": r"C:\Program Files\Common Files\VST3\Vital.vst3",
    "surgext": r"C:\Program Files\Common Files\VST3\Surge Synth Team\Surge XT.vst3\Contents\x86_64-win\Surge XT.vst3",
}


def capture_preset(synth_name: str, preset_name: str, vst_path: str, out_dir: Path):
    print(f"Loading {synth_name} from {vst_path}...")
    synth = load_plugin(vst_path)

    print("Opening plugin UI. Load/tweak your bass patch, then close the window to save.")
    synth.show_editor()

    target_dir = out_dir / synth_name
    target_dir.mkdir(parents=True, exist_ok=True)

    # Save binary state for instant headless restoration
    bin_path = target_dir / f"{preset_name}.bin"
    bin_path.write_bytes(synth.raw_state)

    # Dump parameter metadata once per synth so the generator knows valid ranges
    meta_path = target_dir / "_parameters.json"
    if not meta_path.exists():
        params = {}
        for name, param in synth.parameters.items():
            params[name] = {
                "default_value": getattr(param, "default_value", None),
                "min_value": getattr(param, "min_value", None),
                "max_value": getattr(param, "max_value", None),
                "label": getattr(param, "label", ""),
            }
        meta_path.write_text(json.dumps(params, indent=2))

    print(f"Saved preset state -> {bin_path}")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Capture VST3 raw_state presets for headless rendering.")
    parser.add_argument("--synth", choices=["vital", "surgext"], required=True)
    parser.add_argument("--name", required=True, help="Filename slug (e.g., neuro_growl_01)")
    parser.add_argument("--vst-path", default=None, help="Override default VST3 path")
    parser.add_argument("--out-dir", type=Path, default=PROJECT_ROOT / "presets")
    args = parser.parse_args()

    vst = args.vst_path or DEFAULT_PATHS[args.synth]
    capture_preset(args.synth, args.name, vst, args.out_dir)
