import type { MidiProject } from "../../core/project/midiProject";

export type ProcessedSources = {
  project: MidiProject;
  audioFilename: string;
  audioMimeType: string;
  audioUrl: string;
  waveform: number[];
  spectrum: number[];
};
