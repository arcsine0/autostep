import { useState, type ChangeEvent } from "react";
import { WorkflowProgress } from "../../components/ui/WorkflowProgress";
import { analyzeAudio } from "../audio/analyzeAudio";
import { parseMidiFile } from "./parseMidi";
import type { ProcessedSources } from "./types";

type Props = {
  onProcessed: (sources: ProcessedSources) => void;
  onProcessingChange: (processing: boolean) => void;
};

type ProgressState = {
  percent: number;
  stage: "file" | "midi" | "audio" | "analysis" | "ready";
};

const PROCESS_STEPS = [
  { id: "file", label: "FILES" },
  { id: "midi", label: "MIDI" },
  { id: "audio", label: "AUDIO" },
  { id: "analysis", label: "ANALYZE" },
] as const;

export function MidiImportPanel({ onProcessed, onProcessingChange }: Props) {
  const [midiFile, setMidiFile] = useState<File>();
  const [audioFile, setAudioFile] = useState<File>();
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState<string>();
  const [progress, setProgress] = useState<ProgressState>();

  function selectFile(
    event: ChangeEvent<HTMLInputElement>,
    kind: "midi" | "audio",
  ) {
    const file = event.currentTarget.files?.[0];
    if (kind === "midi") setMidiFile(file);
    else setAudioFile(file);
    setError(undefined);
    setProgress(undefined);
  }

  async function processFiles() {
    if (!midiFile || !audioFile || processing) return;
    const startedAt = performance.now();
    let stage: ProgressState["stage"] = "file";
    let audioUrl: string | undefined;
    setProcessing(true);
    onProcessingChange(true);
    setError(undefined);
    setProgress({ percent: 5, stage });

    try {
      const [midiData, audioData] = await Promise.all([
        midiFile.arrayBuffer(),
        audioFile.arrayBuffer(),
      ]);
      stage = "midi";
      setProgress({ percent: 20, stage });
      const project = parseMidiFile(midiFile.name, midiData);

      stage = "audio";
      setProgress({ percent: 40, stage });
      const audioMimeType =
        audioFile.type || mimeTypeFromFilename(audioFile.name);
      if (!audioMimeType.startsWith("audio/")) {
        throw new Error(
          "Choose a supported audio file such as MP3, WAV, M4A, or OGG.",
        );
      }
      const context = new AudioContext();
      let decodedAudio: AudioBuffer;
      try {
        decodedAudio = await context.decodeAudioData(audioData);
      } catch {
        throw new Error(
          "Could not decode this audio file in the current browser.",
        );
      } finally {
        await context.close();
      }
      if (decodedAudio.duration <= 0) {
        throw new Error("This audio file has no playable duration.");
      }
      stage = "analysis";
      setProgress({ percent: 55, stage });
      const samples = new Float32Array(decodedAudio.length);
      for (
        let channel = 0;
        channel < decodedAudio.numberOfChannels;
        channel++
      ) {
        const channelData = decodedAudio.getChannelData(channel);
        for (let sample = 0; sample < samples.length; sample++) {
          samples[sample] +=
            channelData[sample] / decodedAudio.numberOfChannels;
        }
      }
      const audioFeatures = await analyzeAudio(
        samples,
        decodedAudio.sampleRate,
        decodedAudio.duration,
      );

      audioUrl = URL.createObjectURL(audioFile);
      onProcessed({
        project: { ...project, durationSeconds: decodedAudio.duration },
        audioFilename: audioFile.name,
        audioMimeType,
        audioUrl,
        ...audioFeatures,
      });
      audioUrl = undefined;
      setProgress({ percent: 100, stage: "ready" });
      console.info("[Autostep] MIDI and audio processed", {
        midi: midiFile.name,
        audio: audioFile.name,
        notes: project.notes.length,
        durationSeconds: decodedAudio.duration,
        elapsedMs: Math.round(performance.now() - startedAt),
      });
    } catch (cause) {
      if (audioUrl) URL.revokeObjectURL(audioUrl);
      setError(
        cause instanceof Error
          ? cause.message
          : "Could not process these files.",
      );
      console.error("[Autostep] Source processing failed", cause);
    } finally {
      setProcessing(false);
      onProcessingChange(false);
    }
  }

  return (
    <section aria-labelledby="source-heading" className="space-y-3">
      <h2
        className="text-xs font-semibold uppercase tracking-wider text-base-content/60"
        id="source-heading"
      >
        Source
      </h2>
      <fieldset className="fieldset">
        <legend className="fieldset-legend">MIDI trigger file</legend>
        <label className="label" htmlFor="midi-file">
          MIDI file (.mid, .midi)
        </label>
        <input
          accept=".mid,.midi,audio/midi,audio/x-midi"
          className="file-input file-input-sm w-full"
          disabled={processing}
          id="midi-file"
          name="midi"
          onChange={(event) => selectFile(event, "midi")}
          type="file"
        />
        {midiFile && <p className="label break-all">{midiFile.name}</p>}
      </fieldset>
      <fieldset className="fieldset">
        <legend className="fieldset-legend">Raw audio</legend>
        <label className="label" htmlFor="audio-file">
          Audio file
        </label>
        <input
          accept="audio/*"
          className="file-input file-input-sm w-full"
          disabled={processing}
          id="audio-file"
          name="audio"
          onChange={(event) => selectFile(event, "audio")}
          type="file"
        />
        {audioFile && <p className="label break-all">{audioFile.name}</p>}
      </fieldset>
      <button
        className="btn btn-primary btn-sm w-full"
        disabled={!midiFile || !audioFile || processing}
        onClick={processFiles}
        type="button"
      >
        {processing ? "Processing…" : "Process sources"}
      </button>
      {progress && (
        <WorkflowProgress
          activeStep={progress.stage}
          complete={progress.stage === "ready"}
          indeterminate={progress.stage === "analysis"}
          label="Source processing"
          percent={progress.percent}
          steps={PROCESS_STEPS}
        />
      )}
      {error && (
        <p className="text-sm text-error" role="alert">
          {error}
        </p>
      )}
    </section>
  );
}

function mimeTypeFromFilename(filename: string) {
  return (
    {
      mp3: "audio/mpeg",
      wav: "audio/wav",
      m4a: "audio/mp4",
      mp4: "audio/mp4",
      aac: "audio/aac",
      ogg: "audio/ogg",
      webm: "audio/webm",
    }[filename.split(".").at(-1)?.toLowerCase() ?? ""] ?? ""
  );
}
