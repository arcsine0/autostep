import { useMemo } from "react";
import {
  Audio,
  interpolate,
  spring,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import type { VideoCompositionProps } from "./types";

const CORNERS = [
  "top-left",
  "top-right",
  "bottom-left",
  "bottom-right",
] as const;
const CUE_DURATION_SECONDS = 0.5;
const CUE_SYNC_LEAD_SECONDS = 0.05;

type CuePosition = "top" | "bottom" | (typeof CORNERS)[number];

type DrumCue = {
  id: number;
  label: string;
  position: CuePosition;
  startFrame: number;
};

export function VideoComposition({ audioUrl, notes }: VideoCompositionProps) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const cueDuration = Math.max(1, Math.ceil(fps * CUE_DURATION_SECONDS));
  const cueLeadFrames = Math.max(1, Math.round(fps * CUE_SYNC_LEAD_SECONDS));
  const animationDuration = cueDuration + cueLeadFrames;
  const cues = useMemo(() => {
    let cornerIndex = 0;
    return notes
      .filter((note) => note.channel === 9)
      .sort((a, b) => a.startSeconds - b.startSeconds)
      .flatMap((note, index): DrumCue[] => {
        const cue = getDrumCue(note.midi);
        if (!cue) return [];
        const position =
          cue.position ?? CORNERS[cornerIndex++ % CORNERS.length];
        return [
          {
            id: index,
            label: cue.label,
            position,
            startFrame: Math.round(note.startSeconds * fps),
          },
        ];
      });
  }, [fps, notes]);
  return (
    <div
      style={{
        backgroundColor: "#000",
        color: "#fff",
        fontFamily: "inherit",
        height: "100%",
        overflow: "hidden",
        position: "relative",
        width: "100%",
      }}
    >
      {audioUrl && <Audio src={audioUrl} startFrom={0} />}
      {[
        ...cues
          .reduce((active, cue) => {
            const age = frame - cue.startFrame + cueLeadFrames;
            if (age >= 0 && age < animationDuration) {
              active.set(cue.position, cue);
            }
            return active;
          }, new Map<CuePosition, DrumCue>())
          .values(),
      ].map((cue) => {
        const age = frame - cue.startFrame + cueLeadFrames;

        const entrance = spring({
          frame: age,
          fps,
          config: { damping: 16, stiffness: 220 },
        });
        const exitStart = animationDuration - 5;
        const opacity = interpolate(
          age,
          [0, cueLeadFrames, exitStart, animationDuration],
          [0, 1, 1, 0],
          { extrapolateLeft: "clamp", extrapolateRight: "clamp" },
        );
        const exitScale = interpolate(
          age,
          [exitStart, cueDuration],
          [1, 0.82],
          { extrapolateLeft: "clamp", extrapolateRight: "clamp" },
        );
        const isTop = cue.position === "top" || cue.position.startsWith("top-");
        const isBottom =
          cue.position === "bottom" || cue.position.startsWith("bottom-");
        const top =
          cue.position === "top"
            ? "8%"
            : cue.position.startsWith("top-")
              ? "10%"
              : undefined;
        const bottom =
          cue.position === "bottom"
            ? "8%"
            : cue.position.startsWith("bottom-")
              ? "10%"
              : undefined;
        const left = cue.position.endsWith("left") ? "8%" : undefined;
        const right = cue.position.endsWith("right") ? "8%" : undefined;
        const centered = cue.position === "top" || cue.position === "bottom";
        const size =
          cue.position === "top" || cue.position === "bottom" ? 94 : 48;
        const translateY =
          (isTop ? 1 : isBottom ? -1 : 1) * (1 - entrance) * 22;

        return (
          <div
            key={cue.id}
            style={{
              position: "absolute",
              top,
              right,
              bottom,
              left: centered ? "50%" : left,
              color: "#fff",
              fontSize: size,
              fontWeight: 800,
              letterSpacing: "0.04em",
              lineHeight: 0.9,
              opacity,
              textAlign: left ? "left" : right ? "right" : "center",
              textShadow: "0 2px 18px rgb(0 0 0 / 70%)",
              textTransform: "uppercase",
              transform: `translate(${centered ? "-50%" : "0"}, ${translateY}px) scale(${(0.62 + entrance * 0.38) * exitScale})`,
              transformOrigin: isTop
                ? "top center"
                : isBottom
                  ? "bottom center"
                  : "center",
              whiteSpace: "nowrap",
            }}
          >
            {cue.label}
          </div>
        );
      })}
    </div>
  );
}

function getDrumCue(
  midi: number,
): { label: string; position?: CuePosition } | null {
  if (midi === 35 || midi === 36) return { label: "Kick", position: "bottom" };
  if (midi >= 37 && midi <= 40) return { label: "Snare", position: "top" };
  if (midi === 42 || midi === 44 || midi === 46) return { label: "Hi-hat" };
  if (midi === 49 || midi === 57) return { label: "Crash" };
  if (midi === 51 || midi === 59) return { label: "Ride" };
  if (midi === 52 || midi === 55) return { label: "Cymbal" };
  if ([41, 43, 45, 47, 48, 50].includes(midi)) return { label: "Tom" };
  return { label: "Percussion" };
}
