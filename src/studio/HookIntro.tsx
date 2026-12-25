import React from "react";
import {
  AbsoluteFill,
  interpolate,
  spring,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import {
  Brain,
  ClipboardList,
  MousePointerClick,
  Play,
  Send,
  Sparkles,
  Zap,
} from "lucide-react";

const FONT = "【entity-Inter¦canonical_name=Inter】, system-ui, -apple-system, 'Segoe UI', sans-serif";
const MONO = "ui-monospace, 'SF Mono', Menlo, Consolas, monospace";
const BG = "#090918";
const TEXT = "#e8e8f4";
const MUTED = "#c9c9dc";
const ACCENT = "#7c6cff";
const ACCENT_STRONG = "#c9c2ff";
const OK = "#7ee2a8";
const TEAL = "#9fd8c9";
const AMBER = "#ffcf87";
const clamp = {
  extrapolateLeft: "clamp",
  extrapolateRight: "clamp",
} as const;

const LINES = [
  { text: "companion buttons in chat", color: TEXT, delay: 52 },
  { text: "click Send  ->  Studio", color: TEAL, delay: 64 },
  { text: "click Run   ->  directives", color: TEAL, delay: 76 },
  { text: "Gate 1  syntax validated", color: OK, delay: 92 },
  { text: "pack returns automatically", color: OK, delay: 106 },
  { text: "git     commit  showcase", color: OK, delay: 120 },
];

const CHIPS = [
  { icon: MousePointerClick, label: "Buttons" },
  { icon: Send, label: "Send" },
  { icon: Play, label: "Run" },
  { icon: Zap, label: "Automate" },
  { icon: Brain, label: "Memory" },
  { icon: ClipboardList, label: "Tasks" },
];

export const HookIntro: React.FC<any> = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const hookOpacity = interpolate(frame, [0, 10, 48, 62], [0, 1, 1, 0], clamp);
  const hookText = "Made by a web AI.";
  const chars = Math.floor(
    interpolate(frame, [8, 42], [0, hookText.length], clamp),
  );
  const cursorOn = frame % 30 < 16;

  const cardIn = spring({
    frame: Math.max(0, frame - 45),
    fps,
    config: { damping: 200 },
  });
  const packIn = spring({
    frame: Math.max(0, frame - 68),
    fps,
    config: { damping: 200 },
  });
  const cardsOut = interpolate(frame, [150, 168], [1, 0], clamp);
  const tokenPct = interpolate(frame, [92, 145], [0, 100], clamp);
  const tokenNum = Math.floor(interpolate(frame, [92, 145], [0, 9], clamp));

  const titleIn = spring({
    frame: Math.max(0, frame - 158),
    fps,
    config: { damping: 200 },
  });
  const titleOpacity = interpolate(frame, [158, 176], [0, 1], clamp);

  const cardStyle: React.CSSProperties = {
    position: "absolute",
    top: 248,
    height: 528,
    boxSizing: "border-box",
    overflow: "hidden",
    borderRadius: 28,
    backgroundImage: "linear-gradient(160deg, rgba(32,32,68,0.94), rgba(17,17,42,0.97))",
    border: "1px solid rgba(124, 108, 255, 0.48)",
    boxShadow: "0 44px 130px rgba(0,0,0,0.62), inset 0 1px 0 rgba(255,255,255,0.09)",
    fontFamily: FONT,
  };

  return (
    <AbsoluteFill
      style={{
        backgroundColor: BG,
        overflow: "hidden",
        fontFamily: FONT,
        backgroundImage:
          "radial-gradient(1250px 720px at 50% 42%, rgba(0,0,0,0) 52%, rgba(0,0,0,0.44) 100%), radial-gradient(1000px 560px at 18% -12%, rgba(124,108,255,0.50), rgba(9,9,24,0) 62%), radial-gradient(900px 520px at 88% 112%, rgba(126,226,168,0.24), rgba(9,9,24,0) 60%)",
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
          top: 408,
          textAlign: "center",
          opacity: hookOpacity,
        }}
      >
        <div
          style={{
            display: "inline-block",
            padding: "10px 22px",
            borderRadius: 999,
            border: "1px solid rgba(124,108,255,0.55)",
            color: ACCENT_STRONG,
            fontSize: 21,
            fontWeight: 700,
            letterSpacing: 4,
          }}
        >
          COMPANION SCRIPT · BUTTON AUTOMATION
        </div>
        <div
          style={{
            marginTop: 38,
            fontFamily: MONO,
            fontSize: 84,
            fontWeight: 700,
            color: TEXT,
            letterSpacing: -1,
          }}
        >
          {hookText.slice(0, chars)}
          <span style={{ color: ACCENT, opacity: cursorOn ? 1 : 0 }}>▌</span>
        </div>
      </div>

      <div
        style={{
          ...cardStyle,
          left: 220,
          width: 780,
          opacity: cardIn * cardsOut,
          transform: `translateY(${(1 - cardIn) * 56 + (1 - cardsOut) * -30}px)`,
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 10,
            padding: "22px 30px",
            borderBottom: "1px solid rgba(255,255,255,0.08)",
          }}
        >
          <span style={{ width: 14, height: 14, borderRadius: 7, backgroundColor: ACCENT_STRONG }} />
          <span style={{ width: 14, height: 14, borderRadius: 7, backgroundColor: AMBER }} />
          <span style={{ width: 14, height: 14, borderRadius: 7, backgroundColor: OK }} />
          <span
            style={{
              marginLeft: 14,
              fontFamily: MONO,
              fontSize: 24,
              color: MUTED,
            }}
          >
            companion-script.ts
          </span>
        </div>
        <div style={{ padding: "34px 38px" }}>
          {LINES.map((line) => {
            const on = interpolate(
              frame,
              [line.delay, line.delay + 8],
              [0, 1],
              clamp,
            );
            return (
              <div
                key={line.text}
                style={{
                  fontFamily: MONO,
                  fontSize: 29,
                  lineHeight: 1.85,
                  color: line.color,
                  opacity: on,
                  transform: `translateX(${(1 - on) * 18}px)`,
                  whiteSpace: "nowrap",
                  overflow: "hidden",
                }}
              >
                {line.text}
              </div>
            );
          })}
        </div>
      </div>

      <div
        style={{
          ...cardStyle,
          left: 1060,
          width: 640,
          opacity: packIn * cardsOut,
          transform: `translateY(${(1 - packIn) * 56 + (1 - cardsOut) * -30}px)`,
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 14,
            padding: "26px 32px",
            borderBottom: "1px solid rgba(255,255,255,0.08)",
            color: TEXT,
            fontSize: 27,
            fontWeight: 750,
            letterSpacing: 2,
          }}
        >
          <Zap size={30} color={TEAL} />
          AUTOMATION LOOP
        </div>
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "1fr 1fr",
            gap: 16,
            padding: "28px 32px 8px",
          }}
        >
          {CHIPS.map((chip, i) => {
            const on = spring({
              frame: Math.max(0, frame - 82 - i * 8),
              fps,
              config: { damping: 200 },
            });
            const Icon = chip.icon;
            return (
              <div
                key={chip.label}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 12,
                  padding: "16px 18px",
                  borderRadius: 14,
                  backgroundImage: "linear-gradient(150deg, rgba(124,108,255,0.20), rgba(124,108,255,0.07))",
                  border: "1px solid rgba(124,108,255,0.30)",
                  color: TEXT,
                  fontSize: 24,
                  fontWeight: 650,
                  opacity: on,
                  transform: `translateY(${(1 - on) * 22}px)`,
                  overflow: "hidden",
                  whiteSpace: "nowrap",
                }}
              >
                                  <Icon size={25} color={i % 2 ? TEAL : ACCENT_STRONG} />
                {chip.label}
              </div>
            );
          })}
        </div>
        <div style={{ padding: "26px 32px" }}>
          <div
            style={{
              height: 12,
              borderRadius: 6,
              backgroundColor: "rgba(255,255,255,0.10)",
              overflow: "hidden",
            }}
          >
            <div
              style={{
                height: "100%",
                width: `${tokenPct}%`,
                borderRadius: 6,
                backgroundImage: "linear-gradient(90deg, #7c6cff, #7ee2a8)",
              }}
            />
          </div>
          <div
            style={{
              marginTop: 14,
              fontFamily: MONO,
              fontSize: 23,
              color: MUTED,
              whiteSpace: "nowrap",
              overflow: "hidden",
            }}
          >
            {tokenNum} button actions · 0 manual pastes
          </div>
        </div>
      </div>

      <div
        style={{
          position: "absolute",
          left: 0,
          right: 0,
          top: 252,
          textAlign: "center",
          opacity: titleOpacity,
          transform: `translateY(${(1 - titleIn) * 44}px) scale(${0.96 + titleIn * 0.04})`,
        }}
      >
        <div
          style={{
            fontSize: 158,
            fontWeight: 800,
            letterSpacing: -3,
            lineHeight: 1,
            backgroundImage: "linear-gradient(92deg, #ffffff 8%, #c9c2ff 56%, #9fd8c9 100%)",
            WebkitBackgroundClip: "text",
            color: "transparent",
            filter: "drop-shadow(0 0 46px rgba(124,108,255,0.45))",
          }}
        >
          AiScan
          <span
            style={{
              marginLeft: 24,
              verticalAlign: "middle",
              padding: "8px 20px",
              borderRadius: 999,
              backgroundColor: "rgba(124,108,255,0.18)",
              border: "1px solid rgba(124,108,255,0.55)",
              color: ACCENT_STRONG,
              fontSize: 30,
              fontWeight: 700,
              letterSpacing: 1,
            }}
          >
            v1.6.5
          </span>
        </div>
        <div style={{ marginTop: 30, fontSize: 37, color: MUTED }}>
          Your web AI just got a repo.
        </div>
        <div
          style={{
            marginTop: 44,
            display: "inline-flex",
            alignItems: "center",
            gap: 12,
            padding: "16px 30px",
            borderRadius: 999,
            backgroundImage: "linear-gradient(120deg, rgba(38,34,92,0.96), rgba(21,21,46,0.96))",
            border: "1px solid rgba(124,108,255,0.68)",
            boxShadow: "0 26px 70px rgba(0,0,0,0.50), inset 0 1px 0 rgba(255,255,255,0.10)",
            color: TEXT,
            fontSize: 26,
            fontWeight: 650,
          }}
        >
          <Sparkles size={28} color={ACCENT_STRONG} />
          Video Made with AiScan x Web version of Muse 1.3
        </div>
      </div>
    </AbsoluteFill>
  );
};
