import React from "react";
import {
  AbsoluteFill,
  Sequence,
  interpolate,
  spring,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import { Bot, Brain, ClipboardList, MousePointerClick, ShieldCheck, Zap } from "lucide-react";
import { HookIntro as Intro } from "./HookIntro";
import { Outro } from "./Outro";
import { RealRun } from "./RealRun";

const IntroAny = Intro as React.FC<any>;
const OutroAny = Outro as React.FC<any>;

const FONT = "system-ui, -apple-system, 'Segoe UI', sans-serif";
const BG = "#090918";
const RAISED = "#15152e";
const TEXT = "#e8e8f4";
const MUTED = "#c9c9dc";
const ACCENT = "#7c6cff";
const ACCENT_STRONG = "#c9c2ff";

const clamp = {
  extrapolateLeft: "clamp",
  extrapolateRight: "clamp",
} as const;

const FadeEdges: React.FC<{ duration: number }> = ({ duration }) => {
  const frame = useCurrentFrame();
  const opacity = interpolate(
    frame,
    [0, 12, duration - 12, duration],
    [1, 0, 0, 1],
    clamp,
  );
  return (
    <AbsoluteFill
      style={{ backgroundColor: "#000", opacity, pointerEvents: "none" }}
    />
  );
};

const Caption: React.FC<{
  start: number;
  end: number;
  title: string;
  sub: string;
}> = ({ start, end, title, sub }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  if (frame < start || frame > end) return null;
  const enter = spring({
    frame: frame - start,
    fps,
    config: { damping: 200 },
  });
  const exit = interpolate(frame, [end - 15, end], [1, 0], clamp);
  const opacity = Math.min(enter, exit);
  return (
    <div
      style={{
        position: "absolute",
        left: 72,
        bottom: 72,
        maxWidth: 820,
        boxSizing: "border-box",
        padding: "26px 32px",
        borderRadius: 20,
        backgroundColor: "rgba(5, 5, 18, 0.88)",
        border: "1px solid rgba(124, 108, 255, 0.65)",
        borderLeft: `5px solid ${ACCENT}`,
        backdropFilter: "blur(12px)",
        fontFamily: FONT,
        opacity,
        transform: `translateY(${(1 - enter) * 28}px)`,
      }}
    >
      <div
        style={{
          fontSize: 42,
          fontWeight: 700,
          lineHeight: 1.15,
          color: TEXT,
          overflow: "hidden",
        }}
      >
        {title}
      </div>
      <div
        style={{
          marginTop: 8,
          fontSize: 25,
          lineHeight: 1.35,
          color: MUTED,
          overflow: "hidden",
        }}
      >
        {sub}
      </div>
    </div>
  );
};

const RunScene: React.FC = () => {
  const frame = useCurrentFrame();
  const scale = interpolate(frame, [0, 360], [1, 1.07], clamp);
  const x = interpolate(frame, [0, 360], [0, -34], clamp);
  return (
    <AbsoluteFill style={{ backgroundColor: BG, overflow: "hidden" }}>
      <div
        style={{
          width: 1920,
          height: 1080,
          transform: `translateX(${x}px) scale(${scale})`,
          transformOrigin: "center center",
        }}
      >
        <RealRun />
      </div>
      <Caption
        start={18}
        end={125}
        title="Real Studio code, running in the video"
        sub="Not a screenshot. The actual interface, live in the render."
      />
      <Caption
        start={140}
        end={245}
        title="Buttons do the round trip."
        sub="Companion script sends the block, Studio runs it, the pack returns."
      />
      <Caption
        start={260}
        end={352}
        title="Automation, not copy-paste."
        sub="Authorize once, watch Gate 1, shell and git checks land."
      />
      <FadeEdges duration={360} />
    </AbsoluteFill>
  );
};

const CARDS = [
  {
    icon: Bot,
    title: "Agent",
    body: "Autonomous mode runs the loop: scan, patch, verify, pack.",
  },
  {
    icon: Brain,
    title: "Memory",
    body: "Decisions persist across sessions, visible and editable.",
  },
  {
    icon: ClipboardList,
    title: "Tasks",
    body: "Plans stay live: doing, todo, done. Never lost in chat.",
  },
  {
    icon: ShieldCheck,
    title: "Reviews",
    body: "Findings get claimed, fixed and waived with a trail.",
  },
  {
    icon: MousePointerClick,
    title: "Companion",
    body: "Buttons in your web AI send, run and return the pack.",
  },
  {
    icon: Zap,
    title: "Automation",
    body: "One-click round trips. Manual pasting is the rare fallback.",
  },
];

const Montage: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const head = spring({ frame, fps, config: { damping: 200 } });
  return (
    <AbsoluteFill
      style={{
        backgroundColor: BG,
        fontFamily: FONT,
        overflow: "hidden",
        backgroundImage:
          "radial-gradient(900px 520px at 82% -10%, rgba(124,108,255,0.42), rgba(9,9,24,0) 62%), radial-gradient(800px 480px at 8% 112%, rgba(126,226,168,0.18), rgba(9,9,24,0) 60%)",
      }}
    >
      <div
        style={{
          position: "absolute",
          left: 140,
          top: 104,
          opacity: head,
          transform: `translateY(${(1 - head) * 30}px)`,
        }}
      >
        <div
          style={{
            fontSize: 22,
            fontWeight: 700,
            letterSpacing: 5,
            color: ACCENT_STRONG,
          }}
        >
          ONE WORKSPACE
        </div>
        <div
          style={{
            marginTop: 14,
            fontSize: 66,
            fontWeight: 750,
            lineHeight: 1.08,
            color: TEXT,
          }}
        >
          The whole loop, in one place.
        </div>
        <div style={{ marginTop: 14, fontSize: 27, color: MUTED }}>
          Companion buttons, automation, memory and tasks stay attached to the project.
        </div>
      </div>
      <div
        style={{
          position: "absolute",
          left: 140,
          right: 140,
          top: 392,
          display: "grid",
          gridTemplateColumns: "repeat(3, 1fr)",
          gap: 24,
        }}
      >
        {CARDS.map((card, i) => {
          const enter = spring({
            frame: frame - 24 - i * 13,
            fps,
            config: { damping: 200 },
          });
          const Icon = card.icon;
          return (
            <div
              key={card.title}
              style={{
                height: 196,
                boxSizing: "border-box",
                overflow: "hidden",
                padding: 28,
                borderRadius: 20,
                backgroundColor: RAISED,
                border: "1px solid rgba(124, 108, 255, 0.35)",
                opacity: enter,
                transform: `translateY(${(1 - enter) * 42}px)`,
              }}
            >
              <div
                style={{
                  width: 54,
                  height: 54,
                  borderRadius: 15,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  backgroundColor: "rgba(124, 108, 255, 0.16)",
                  color: ACCENT_STRONG,
                }}
              >
                <Icon size={28} strokeWidth={1.9} />
              </div>
              <div
                style={{
                  marginTop: 18,
                  fontSize: 31,
                  fontWeight: 700,
                  color: TEXT,
                }}
              >
                {card.title}
              </div>
              <div
                style={{
                  marginTop: 7,
                  fontSize: 21,
                  lineHeight: 1.35,
                  color: MUTED,
                  overflow: "hidden",
                  display: "-webkit-box",
                  WebkitLineClamp: 2,
                  WebkitBoxOrient: "vertical",
                } as React.CSSProperties}
              >
                {card.body}
              </div>
            </div>
          );
        })}
      </div>
      <FadeEdges duration={300} />
    </AbsoluteFill>
  );
};

export const Showcase: React.FC = () => {
  return (
    <AbsoluteFill style={{ backgroundColor: "#000" }}>
      <Sequence from={0} durationInFrames={210}>
        <IntroAny />
      </Sequence>
      <Sequence from={210} durationInFrames={360}>
        <RunScene />
      </Sequence>
      <Sequence from={570} durationInFrames={300}>
        <Montage />
      </Sequence>
      <Sequence from={870} durationInFrames={180}>
        <OutroAny />
      </Sequence>
    </AbsoluteFill>
  );
};
