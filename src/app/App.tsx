import { useEffect, useState } from "react";
import { secondsToFrames } from "../core/timeline/constants";
import { RenderPanel } from "../features/export/RenderPanel";
import { MidiImportPanel } from "../features/midi-import/MidiImportPanel";
import type { ProcessedSources } from "../features/midi-import/types";
import { PreviewPanel } from "../features/preview/PreviewPanel";

export function App() {
  const [processedSources, setProcessedSources] = useState<ProcessedSources>();
  const [sourceProcessing, setSourceProcessing] = useState(false);
  const [sidebarTab, setSidebarTab] = useState<"preview" | "export">("preview");

  const durationInFrames = processedSources
    ? secondsToFrames(processedSources.project.durationSeconds)
    : 300;

  useEffect(() => {
    const audioUrl = processedSources?.audioUrl;
    return () => {
      if (audioUrl) URL.revokeObjectURL(audioUrl);
    };
  }, [processedSources?.audioUrl]);

  return (
    <main className="studio-shell" data-theme="dark">
      <aside aria-label="Controls" className="studio-sidebar">
        <header className="studio-brand">
          <h1>Autostep</h1>
          <div
            aria-label="Studio panels"
            className="tabs tabs-box tabs-xs"
            role="tablist"
          >
            {(["preview", "export"] as const).map((tab, index, tabs) => (
              <button
                aria-selected={sidebarTab === tab}
                className={`tab ${sidebarTab === tab ? "tab-active" : ""}`}
                id={`${tab}-tab`}
                key={tab}
                onClick={() => setSidebarTab(tab)}
                tabIndex={sidebarTab === tab ? 0 : -1}
                onKeyDown={(event) => {
                  if (event.key !== "ArrowLeft" && event.key !== "ArrowRight")
                    return;
                  event.preventDefault();
                  const direction = event.key === "ArrowRight" ? 1 : -1;
                  const next =
                    tabs[(index + direction + tabs.length) % tabs.length];
                  setSidebarTab(next);
                  document.getElementById(`${next}-tab`)?.focus();
                }}
                role="tab"
                type="button"
              >
                {tab === "preview" ? "Preview" : "Export"}
              </button>
            ))}
          </div>
        </header>
        <div
          aria-labelledby={`${sidebarTab}-tab`}
          className="studio-sidebar-scroll"
          role="tabpanel"
          tabIndex={0}
        >
          {sidebarTab === "preview" ? (
            <MidiImportPanel
              onProcessed={setProcessedSources}
              onProcessingChange={setSourceProcessing}
            />
          ) : (
            <RenderPanel
              disabled={sourceProcessing}
              inputProps={{
                audioUrl: processedSources?.audioUrl ?? null,
                audioMimeType: processedSources?.audioMimeType ?? "audio/mpeg",
                durationSeconds: processedSources?.project.durationSeconds ?? 0,
                filename: processedSources?.audioFilename ?? "",
                notes: processedSources?.project.notes ?? [],
                tempos: processedSources?.project.tempos ?? [],
                waveform: processedSources?.waveform ?? [],
                spectrum: processedSources?.spectrum ?? [],
              }}
            />
          )}
        </div>
      </aside>
      <PreviewPanel
        audioUrl={processedSources?.audioUrl ?? null}
        audioMimeType={processedSources?.audioMimeType ?? "audio/mpeg"}
        durationSeconds={processedSources?.project.durationSeconds ?? 0}
        filename={processedSources?.audioFilename ?? ""}
        durationInFrames={durationInFrames}
        notes={processedSources?.project.notes ?? []}
        tempos={processedSources?.project.tempos ?? []}
        waveform={processedSources?.waveform ?? []}
        spectrum={processedSources?.spectrum ?? []}
      />
    </main>
  );
}
