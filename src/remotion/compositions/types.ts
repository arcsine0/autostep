import type { MidiNote, MidiTempo } from "../../core/project/midiProject";

export type VideoCompositionProps = {
  durationSeconds: number;
  filename: string;
  notes: MidiNote[];
  tempos: MidiTempo[];
  waveform: number[];
  spectrum: number[];
  audioUrl: string | null;
  audioMimeType: string;
};
