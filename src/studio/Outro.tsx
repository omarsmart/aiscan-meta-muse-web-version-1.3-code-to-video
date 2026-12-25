import React from "react";
import {
  AbsoluteFill,
  interpolate,
  spring,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import { GitBranch, Play, Send, Sparkles, Zap } from "lucide-react";

const FONT = "Inter, system-ui, -apple-system, 'Segoe UI', sans-serif";
const MONO = "ui-monospace, 'SF Mono', Menlo, Consolas, monospace";
const BG = "#090918";
const TEXT = "#e8e8f4";
const MUTED = "#c9c9dc";
const ACCENT_STRONG = "#c9c2ff";
const OK = "#7ee2a8";
const TEAL = "#9fd8c9";
const clamp = {
  extrapolateLeft: "clamp",
  extrapolateRight: "clamp",
} as const;

const BUTTONS = [
  { icon: Send, label: "Send block", sub: "to Studio" },
  { icon: Play, label: "Run directives", sub: "Gate 1 checks" },
  { icon: Zap, label: "Automate", sub: "pack returns" },
  { icon: GitBranch, label: "Commit", sub: "milestone saved" },
];

export const Outro: React.FC<any> = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const headIn = spring({ frame, fps, config: { damping: 200 } });
  const titleIn = spring({
    frame: Math.max(0, frame - 42),
    fps,
    config: { damping: 200 },
  });
  const creditIn = spring({
    frame: Math.max(0, frame - 104),
    fps,
    config: { damping: 200 },
  });
  const fade = interpolate(frame, [0, 12, 168, 180], [1, 0, 0, 1], clamp);

  return (
    <AbsoluteFill
      style={{
        backgroundColor: BG,
        overflow: "hidden",
        fontFamily: FONT,
        backgroundImage:
          "radial-gradient(1250px 720px at 50% 42%, rgba(0,0,0,0) 52%, rgba(0,0,0,0.44) 100%), radial-gradient(1000px 560px at 82% -12%, rgba(124,108,255,0.50), rgba(9,9,24,0) 62%), radial-gradient(900px 520px at 12% 112%, rgba(126,226,168,0.24), rgba(9,9,24,0) 60%)",
      }}
    >
      <div
        style={{
          position: "absolute",
          inset: 0,
          backgroundImage:
            "linear-gradient(rgba(255,255,255,0.022) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.022) 1px, transparent 1px)",
          backgroundSize: "72px 72px",
        }}
      />
      <div
        style={{
          position: "absolute",
          left: 0,
          right: 0,
          top: 126,
          textAlign: "center",
          opacity: headIn,
          transform: `translateY(${(1 - headIn) * 26}px)`,
        }}
      >
        <div
          style={{
            display: "inline-block",
            padding: "10px 22px",
            borderRadius: 999,
            border: "1px solid rgba(124,108,255,0.65)",
            color: ACCENT_STRONG,
            fontSize: 21,
            fontWeight: 700,
            letterSpacing: 4,
          }}
        >
          COMPANION SCRIPT · BUTTON AUTOMATION
        </div>
      </div>
      <div
        style={{
          position: "absolute",
          left: 0,
          right: 0,
          top: 196,
          textAlign: "center",
          opacity: titleIn,
          transform: `translateY(${(1 - titleIn) * 40}px) scale(${0.97 + titleIn * 0.03})`,
        }}
      >
        <div
          style={{
            fontSize: 132,
            fontWeight: 800,
            letterSpacing: -3,
            lineHeight: 1,
            backgroundImage: "linear-gradient(92deg, #ffffff 8%, #c9c2ff 56%, #9fd8c9 100%)",
            WebkitBackgroundClip: "text",
            color: "transparent",
            filter: "drop-shadow(0 0 42px rgba(124,108,255,0.45))",
          }}
        >
          AiScan
          <span
            style={{
              marginLeft: 22,
              verticalAlign: "middle",
              padding: "8px 20px",
              borderRadius: 999,
              backgroundColor: "rgba(124,108,255,0.20)",
              border: "1px solid rgba(124,108,255,0.65)",
              color: ACCENT_STRONG,
              fontSize: 29,
              fontWeight: 700,
              letterSpacing: 1,
            }}
          >
            v1.6.5
          </span>
        </div>
        <div style={{ marginTop: 26, fontSize: 37, color: MUTED }}>
          Your web AI, with hands in the repo.
        </div>
      </div>
      <div
        style={{
          position: "absolute",
          left: 0,
          right: 0,
          top: 500,
          display: "flex",
          justifyContent: "center",
          gap: 24,
        }}
      >
        {BUTTONS.map((button, i) => {
          const enter = spring({
            frame: Math.max(0, frame - 58 - i * 12),
            fps,
            config: { damping: 200 },
          });
          const click = 112 + i * 14;
          const active = frame >= click;
          const pulse = interpolate(
            frame,
            [click - 4, click, click + 8],
            [1, 0.94, 1],
            clamp,
          );
          const Icon = button.icon;
          return (
            <div
              key={button.label}
              style={{
                width: 300,
                height: 118,
                boxSizing: "border-box",
                overflow: "hidden",
                padding: "22px 26px",
                borderRadius: 26,
                backgroundImage: "linear-gradient(160deg, rgba(32,32,68,0.94), rgba(17,17,42,0.97))",
                border: active
                  ? "1px solid rgba(126,226,168,0.85)"
                  : "1px solid rgba(124,108,255,0.55)",
                boxShadow: active
                  ? "0 24px 70px rgba(126,226,168,0.22)"
                  : "0 24px 70px rgba(0,0,0,0.45)",
                opacity: enter,
                transform: `translateY(${(1 - enter) * 42}px) scale(${pulse})`,
              }}
            >
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 14,
                  color: TEXT,
                  fontSize: 30,
                  fontWeight: 750,
                  whiteSpace: "nowrap",
                  overflow: "hidden",
                }}
              >
                <Icon size={32} color={active ? OK : ACCENT_STRONG} />
                {button.label}
              </div>
              <div
                style={{
                  marginTop: 8,
                  color: MUTED,
                  fontSize: 22,
                  whiteSpace: "nowrap",
                  overflow: "hidden",
                }}
              >
                {button.sub}
              </div>
            </div>
          );
        })}
      </div>
      <div
        style={{
          position: "absolute",
          left: 0,
          right: 0,
          top: 700,
          textAlign: "center",
          opacity: creditIn,
          transform: `translateY(${(1 - creditIn) * 30}px)`,
        }}
      >
        <div style={{ fontSize: 44, fontWeight: 800, letterSpacing: -0.5, color: TEXT }}>
          AiScan built by Omar Smart
        </div>
        <div style={{ marginTop: 8, fontSize: 26, letterSpacing: 1.5, color: MUTED }}>
          Founder of AmadeTech
        </div>
        <div
          style={{
            marginTop: 10,
            fontFamily: MONO,
            fontSize: 25,
            color: TEAL,
          }}
        >
          https://amadetech.kesug.com
        </div>
        <div
          style={{
            marginTop: 26,
            display: "inline-flex",
            alignItems: "center",
            gap: 12,
            padding: "16px 32px",
            borderRadius: 999,
            backgroundImage: "linear-gradient(120deg, rgba(38,34,92,0.96), rgba(21,21,46,0.96))",
            border: "1px solid rgba(124,108,255,0.68)",
            boxShadow: "0 26px 70px rgba(0,0,0,0.50), inset 0 1px 0 rgba(255,255,255,0.10)",
            color: TEXT,
            fontSize: 25,
            fontWeight: 650,
          }}
        >
          <Sparkles size={27} color={ACCENT_STRONG} />
          Video Made with AiScan x Web version of Muse 1.3
        </div>
      </div>
      <AbsoluteFill
        style={{ backgroundColor: "#000", opacity: fade, pointerEvents: "none" }}
      />
    </AbsoluteFill>
  );
};
