import React from "react";
import { Sequence, interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { Desktop3D } from "./Desktop3D";
import { Brain, Bug, History, Layers, type LucideIcon } from "lucide-react";
import {
  ACCENT_STRONG, AMBER, Backdrop, CaptionPill, Eyebrow, Header, MUTED, OK, TEAL, TEXT,
  clamp, fadeEdges,
} from "./kit";

export const TITLE_FRAMES = 120;
export const PROBLEM_FRAMES = 150;

export const TitleScene: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const logoIn = spring({ frame, fps, config: { damping: 200 } });
  const titleIn = spring({ frame: Math.max(0, frame - 10), fps, config: { damping: 200 } });
  const line = "Any web AI. A real codebase. No drift.";
  const chars = Math.floor(interpolate(frame, [42, 92], [0, line.length], clamp));
  const subIn = interpolate(frame, [78, 98], [0, 1], clamp);
  const stageY = interpolate(frame, [0, 52, 120], [-7, 0, 2.5], clamp);
  const stageX = interpolate(frame, [0, 52, 120], [9, 0, -1.5], clamp);
  const logoY = Math.sin(frame / 22) * 16 * logoIn;
  const logoX = (8 + Math.cos(frame / 26) * 5) * logoIn;
  const floatY = Math.sin(frame / 16) * 7;
  const sweep = interpolate(frame, [20, 110], [0, 100], clamp);
  const pillFlip = interpolate(frame, [24, 46], [90, 0], clamp);
  const screenFade = interpolate(frame, [46, 66], [0, 1], clamp);
  const stageScale = interpolate(frame, [48, 82], [1, 0.52], clamp);
  const stageLift = interpolate(frame, [48, 82], [0, -252], clamp);
  const chips: [string, string, React.CSSProperties][] = [
    ["context packs", TEAL, { left: 168, top: 252 }],
    ["Gate 1 syntax", OK, { right: 168, top: 252 }],
    ["persistent memory", ACCENT_STRONG, { left: 228, top: 648 }],
    ["bridge buttons", AMBER, { right: 228, top: 648 }],
  ];
  return (
    <Backdrop>
      {Array.from({ length: 30 }).map((_, i) => {
        const depth = i % 3;
        const tw = 0.2 + Math.abs(Math.sin(frame / 13 + i * 1.7)) * 0.7;
        return (
          <div key={i} style={{
            position: "absolute", left: (i * 173) % 1920, top: (i * 271) % 1080,
            width: 3 + depth * 2, height: 3 + depth * 2, borderRadius: "50%",
            opacity: tw, pointerEvents: "none",
            transform: `translateX(${Math.sin(frame / 30 + i) * (6 + depth * 9)}px) translateY(${Math.cos(frame / 36 + i * 2) * (4 + depth * 6)}px)`,
            backgroundColor: i % 3 === 0 ? "#7ee2a8" : i % 3 === 1 ? "#c9c2ff" : "#ffcf87",
            boxShadow: "0 0 16px rgba(201,194,255,0.9)",
          }} />
        );
      })}
      {chips.map(([label, color, pos], i) => {
        const enter = spring({ frame: Math.max(0, frame - 30 - i * 10), fps, config: { damping: 200 } });
        const side = i % 2 === 0 ? 1 : -1;
        return (
          <div key={label} style={{
            position: "absolute", ...pos, padding: "12px 24px", borderRadius: 999,
            border: "1px solid " + color, color, fontSize: 22, fontWeight: 750, whiteSpace: "nowrap",
            backgroundColor: "rgba(13,13,34,0.72)",
            boxShadow: "0 24px 60px rgba(0,0,0,0.5), inset 0 1px 0 rgba(255,255,255,0.14)",
            opacity: enter * 0.92 * (1 - screenFade),
            transform: `perspective(1100px) rotateY(${side * (22 - enter * 14)}deg) rotateX(${(1 - enter) * 24}deg) translateY(${(1 - enter) * 44 + Math.sin(frame / 18 + i * 1.9) * 8}px) scale(${0.9 + enter * 0.1})`,
          }}>{label}</div>
        );
      })}
      <div
        style={{
          position: "absolute",
          left: 0,
          right: 0,
          top: 132,
          textAlign: "center",
          opacity: logoIn,
          transform: `perspective(1600px) rotateX(${stageX}deg) rotateY(${stageY}deg) translateY(${(1 - logoIn) * 44 + stageLift}px) scale(${stageScale})`,
          zIndex: 2,
          transformStyle: "preserve-3d",
        }}
      >
        <div style={{
          position: "absolute", left: "calc(50% - 196px)", top: -128, width: 392, height: 392,
          borderRadius: "50%", border: "2px dashed rgba(159,216,201,0.38)", pointerEvents: "none",
          transform: `rotateX(74deg) rotateZ(${frame * 0.6}deg)`,
        }} />
        <div style={{
          position: "absolute", left: "calc(50% - 156px)", top: -88, width: 312, height: 312,
          borderRadius: "50%", border: "2px solid rgba(154,140,255,0.34)", pointerEvents: "none",
          transform: `rotateX(68deg) rotateZ(${-frame * 0.45}deg)`,
        }} />
        <div style={{
          margin: "0 auto", width: 124, height: 124, position: "relative",
          transform: `rotateY(${logoY}deg) rotateX(${logoX}deg) translateY(${floatY}px) scale(${0.86 + logoIn * 0.14})`,
          transformStyle: "preserve-3d",
        }}>
          {[4, 3, 2, 1].map((n) => (
            <div key={n} style={{
              position: "absolute", inset: 0, borderRadius: 32,
              backgroundImage: "linear-gradient(150deg, #4a3db0, #2e2470)",
              transform: `translateZ(${-9 * n}px)`,
            }} />
          ))}
          <div style={{
            position: "absolute", inset: 0, borderRadius: 32,
            display: "flex", alignItems: "center", justifyContent: "center",
            backgroundImage: "linear-gradient(150deg, #9a8cff, #6a58f0)",
            boxShadow: "0 36px 100px rgba(124,108,255,0.5), inset 0 1px 0 rgba(255,255,255,0.4)",
            color: "#fff", fontSize: 72, fontWeight: 800, overflow: "hidden",
          }}>
            A
            <div style={{
              position: "absolute", inset: 0, pointerEvents: "none",
              backgroundImage: "linear-gradient(115deg, rgba(255,255,255,0.28), transparent 45%)",
            }} />
          </div>
        </div>
        <div style={{
          margin: "-14px auto 0", width: 380, height: 72, borderRadius: "50%",
          background: "radial-gradient(ellipse, rgba(124,108,255,0.55), rgba(126,226,168,0.16) 55%, transparent 72%)",
          filter: "blur(26px)", opacity: logoIn,
          transform: `scaleX(${0.92 + Math.sin(frame / 16) * 0.06})`,
          pointerEvents: "none",
        }} />
        <div
          style={{
            marginTop: 6,
            fontSize: 150,
            fontWeight: 800,
            letterSpacing: -3,
            lineHeight: 1,
            opacity: titleIn,
            transform: `perspective(1200px) rotateX(${(1 - titleIn) * 38}deg) translateY(${(1 - titleIn) * 30}px)`,
            backgroundImage: "linear-gradient(92deg, #ffffff 8%, #c9c2ff 38%, #9fd8c9 58%, #ffffff 82%)",
            backgroundSize: "220% 100%",
            backgroundPosition: `${sweep}% 0%`,
            WebkitBackgroundClip: "text",
            color: "transparent",
          } as React.CSSProperties}
        >
          AiScan
        </div>
        <div
          style={{
            marginTop: 26,
            display: "inline-block",
            padding: "7px 20px",
            borderRadius: 999,
            border: "1px solid rgba(126,226,168,0.55)",
            backgroundColor: "rgba(126,226,168,0.12)",
            color: OK,
            fontSize: 26,
            fontWeight: 700,
            transform: `perspective(800px) rotateX(${pillFlip}deg)`,
          }}
        >
          v1.6.5
        </div>
        <div style={{ marginTop: 34, height: 58, fontSize: 44, fontWeight: 750, color: ACCENT_STRONG }}>
          {line.slice(0, chars)}
          <span style={{ opacity: frame % 30 < 16 ? 1 : 0 }}>|</span>
        </div>
        <div style={{ marginTop: 18, fontSize: 28, color: MUTED, opacity: subIn }}>
          Repository-aware context packs · Safe edits · Persistent memory
        </div>
        <div style={{ marginTop: 16, fontSize: 24, fontWeight: 650, color: MUTED, opacity: subIn }}>
          Built by Omar Smart, Founder of AmadeTech
        </div>
      </div>
      <Sequence from={46}>
        <Desktop3D />
      </Sequence>
      <CaptionPill text="Any web AI. A real codebase. No drift." delay={16} />
      <div style={{ position: "absolute", inset: 0, backgroundColor: "#000", opacity: fadeEdges(frame, TITLE_FRAMES), pointerEvents: "none" }} />
    </Backdrop>
  );
};

const PROBLEMS: { icon: LucideIcon; color: string; title: string; body: string }[] = [
  { icon: Layers, color: AMBER, title: "Context overflow", body: "The pack stops fitting. The model guesses." },
  { icon: Brain, color: ACCENT_STRONG, title: "Forgotten decisions", body: "Rules and rationale vanish between chats." },
  { icon: History, color: TEAL, title: "Dead ideas return", body: "Rejected approaches resurface, suggested confidently." },
  { icon: Bug, color: OK, title: "Broken edits land", body: "Bad syntax reaches disk. Then gets committed." },
];

export const ProblemScene: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const headIn = spring({ frame, fps, config: { damping: 200 } });
  const bannerIn = spring({ frame: Math.max(0, frame - 104), fps, config: { damping: 200 } });
  return (
    <Backdrop>
      <Header section="THE PROBLEM" />
      <div
        style={{
          position: "absolute",
          left: 140,
          top: 118,
          opacity: headIn,
          transform: `translateY(${(1 - headIn) * 30}px)`,
        }}
      >
        <Eyebrow>THE PROBLEM</Eyebrow>
        <div style={{ marginTop: 22, fontSize: 72, fontWeight: 800, letterSpacing: -1.5, color: TEXT }}>
          Web AI is brilliant.
        </div>
        <div style={{ marginTop: 12, fontSize: 30, color: MUTED }}>Until the codebase gets real.</div>
      </div>
      <div
        style={{
          position: "absolute",
          left: 140,
          right: 140,
          top: 402,
          display: "grid",
          gridTemplateColumns: "repeat(4, 1fr)",
          gap: 24,
        }}
      >
        {PROBLEMS.map((card, i) => {
          const enter = spring({ frame: Math.max(0, frame - 22 - i * 13), fps, config: { damping: 200 } });
          const Icon = card.icon;
          return (
            <div
              key={card.title}
              style={{
                height: 318,
                boxSizing: "border-box",
                overflow: "hidden",
                padding: 30,
                borderRadius: 24,
                backgroundImage: "linear-gradient(160deg, rgba(32,32,68,0.94), rgba(17,17,42,0.97))",
                border: "1px solid rgba(124,108,255,0.42)",
                boxShadow: "0 30px 80px rgba(0,0,0,0.48), inset 0 1px 0 rgba(255,255,255,0.08)",
                opacity: enter,
                transform: `translateY(${(1 - enter) * 46}px)`,
              }}
            >
              <div
                style={{
                  width: 58,
                  height: 58,
                  borderRadius: 16,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  backgroundColor: "rgba(124,108,255,0.16)",
                  border: `1px solid ${card.color}`,
                  color: card.color,
                }}
              >
                <Icon size={30} strokeWidth={1.9} />
              </div>
              <div style={{ marginTop: 24, fontSize: 31, fontWeight: 750, lineHeight: 1.18, color: TEXT }}>
                {card.title}
              </div>
              <div style={{ marginTop: 12, fontSize: 22, lineHeight: 1.42, color: MUTED }}>{card.body}</div>
            </div>
          );
        })}
      </div>
      <div
        style={{
          position: "absolute",
          left: 0,
          right: 0,
          top: 766,
          display: "flex",
          justifyContent: "center",
          opacity: bannerIn,
          transform: `translateY(${(1 - bannerIn) * 28}px)`,
        }}
      >
        <div
          style={{
            padding: "22px 54px",
            borderRadius: 18,
            backgroundImage: "linear-gradient(120deg, #7c6cff, #6a58f0)",
            boxShadow: "0 30px 80px rgba(124,108,255,0.40)",
            color: "#fff",
            fontSize: 30,
            fontWeight: 750,
            whiteSpace: "nowrap",
          }}
        >
          AiScan removes the failure modes - systematically.
        </div>
      </div>
      <CaptionPill text="Long chats drift. Decisions vanish. Edits break." delay={14} />
      <div style={{ position: "absolute", inset: 0, backgroundColor: "#000", opacity: fadeEdges(frame, PROBLEM_FRAMES), pointerEvents: "none" }} />
    </Backdrop>
  );
};
