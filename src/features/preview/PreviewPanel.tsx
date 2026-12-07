import { Player } from "@remotion/player";
import type { MidiNote, MidiTempo } from "../../core/project/midiProject";
import { VideoComposition } from "../../remotion/compositions/VideoComposition";
import { VIDEO_FPS } from "../../core/timeline/constants";

type Props = {
  audioUrl: string | null;
  audioMimeType: string;
  durationSeconds: number;
  filename: string;
  durationInFrames: number;
  notes: MidiNote[];
  tempos: MidiTempo[];
  waveform: number[];
  spectrum: number[];
};

export function PreviewPanel({
  audioUrl,
  audioMimeType,
  durationSeconds,
  filename,
  durationInFrames,
  notes,
  tempos,
  waveform,
  spectrum,
}: Props) {
  return (
    <section aria-label="Preview" className="studio-preview">
      <div className="studio-preview-frame">
        <Player
          key={audioUrl ?? "placeholder"}
          component={VideoComposition}
          compositionHeight={1920}
          compositionWidth={1080}
          durationInFrames={durationInFrames}
          fps={VIDEO_FPS}
          controls
          inputProps={{
            audioUrl,
            audioMimeType,
            durationSeconds,
            filename,
            notes,
            tempos,
            waveform,
            spectrum,
          }}
          style={{ height: "100%", width: "100%" }}
        />
      </div>
    </section>
  );
}
