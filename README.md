# Autostep

MIDI-triggered music visualizer shell. MIDI note events provide deterministic timing; the uploaded audio file provides playback and audio analysis.

## Setup

Requires Node.js and npm. Install dependencies and start the preview app:

```sh
npm install
npm run dev
```

Use the **Preview** panel to select a `.mid` or `.midi` trigger file and an audio file, then press **Process sources**. MIDI notes remain available to drive visuals. The original audio file is used for preview and MP4 export; audio features are analyzed from its decoded samples.

Use the sidebar's **Render** tab to export the audio with the current neutral frame through Remotion. The local render endpoint is available while the Vite preview server is running. The Remotion composition studio is available with `npm run studio`.
