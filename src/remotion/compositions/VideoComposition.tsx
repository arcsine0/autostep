import { Audio, interpolate, useCurrentFrame, useVideoConfig } from "remotion";
import type { VideoCompositionProps } from "./types";

export function VideoComposition({ audioUrl }: VideoCompositionProps) {
  const frame = useCurrentFrame();
  const { durationInFrames, fps } = useVideoConfig();
  const fadeFrames = Math.min(
    Math.ceil(fps * 0.5),
    Math.floor((durationInFrames - 1) / 2),
  );
  const volume = fadeFrames
    ? Math.min(
        interpolate(frame, [0, fadeFrames], [0, 1], {
          extrapolateLeft: "clamp",
          extrapolateRight: "clamp",
        }),
        interpolate(
          frame,
          [durationInFrames - fadeFrames - 1, durationInFrames - 1],
          [1, 0],
          { extrapolateLeft: "clamp", extrapolateRight: "clamp" },
        ),
      )
    : 1;

  return (
    <div
      style={{
        backgroundColor: "#0f172a",
        height: "100%",
        width: "100%",
      }}
    >
      {audioUrl && <Audio src={audioUrl} volume={volume} />}
    </div>
  );
}
