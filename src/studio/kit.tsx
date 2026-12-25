import React from "react";
import { AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";

export const FONT = "【entity-Inter¦canonical_name=Inter】, system-ui, -apple-system, 'Segoe UI', sans-serif";
export const MONO = "ui-monospace, 'SF Mono', Menlo, Consolas, monospace";
export const BG = "#090918";
export const RAISED = "#15152e";
export const TEXT = "#e8e8f4";
export const MUTED = "#c9c9dc";
export const ACCENT = "#7c6cff";
export const ACCENT_STRONG = "#c9c2ff";
export const OK = "#7ee2a8";
export const TEAL = "#9fd8c9";
export const AMBER = "#ffcf87";
export const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;

export const Backdrop: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <AbsoluteFill
    style={{
      backgroundColor: BG,
      overflow: "hidden",
      fontFamily: FONT,
      backgroundImage:
        "radial-gradient(1100px 640px at 12% -10%, rgba(124,108,255,0.55), rgba(9,9,24,0) 62%), radial-gradient(950px 560px at 92% 112%, rgba(159,216,201,0.30), rgba(9,9,24,0) 60%), radial-gradient(700px 420px at 88% -8%, rgba(255,207,135,0.16), rgba(9,9,24,0) 58%)",
    }}
  >
    <div
      style={{
        position: "absolute",
        inset: 0,
        backgroundImage: "radial-gradient(circle, rgba(201,194,255,0.20) 1.5px, transparent 1.7px)",
        backgroundSize: "56px 56px",
        opacity: 0.55,
      }}
    />
    {children}
  </AbsoluteFill>
);

export const Header: React.FC<{ section?: string }> = ({ section }) => (
  <div
    style={{
      position: "absolute",
      top: 42,
      left: 56,
      right: 56,
      display: "flex",
      alignItems: "center",
      justifyContent: "space-between",
      zIndex: 5,
    }}
  >
    <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
      <div
        style={{
          width: 38,
          height: 38,
          borderRadius: 10,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          backgroundImage: "linear-gradient(150deg, #9a8cff, #6a58f0)",
          color: "#fff",
          fontSize: 22,
          fontWeight: 800,
        }}
      >
        A
      </div>
      <div style={{ color: MUTED, fontSize: 22, fontWeight: 650 }}>AiScan v1.6.5</div>
    </div>
    {section ? (
      <div style={{ fontFamily: MONO, color: MUTED, fontSize: 20, letterSpacing: 3 }}>{section}</div>
    ) : null}
  </div>
);

export const Eyebrow: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <div
    style={{
      display: "inline-block",
      padding: "8px 18px",
      borderRadius: 999,
      border: "1px solid rgba(124,108,255,0.60)",
      backgroundColor: "rgba(124,108,255,0.14)",
      color: ACCENT_STRONG,
      fontSize: 20,
      fontWeight: 700,
      letterSpacing: 4,
    }}
  >
    {children}
  </div>
);

export const CaptionPill: React.FC<{ text: string; delay?: number }> = ({ text, delay = 10 }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const enter = spring({ frame: Math.max(0, frame - delay), fps, config: { damping: 200 } });
  return (
    <div
      style={{
        position: "absolute",
        left: 0,
        right: 0,
        bottom: 44,
        display: "flex",
        justifyContent: "center",
        zIndex: 6,
        opacity: enter,
        transform: `translateY(${(1 - enter) * 24}px)`,
      }}
    >
      <div
        style={{
          maxWidth: 1500,
          boxSizing: "border-box",
          padding: "14px 36px",
          borderRadius: 999,
          backgroundColor: "rgba(9,9,24,0.86)",
          border: "1px solid rgba(201,194,255,0.38)",
          boxShadow: "0 24px 60px rgba(0,0,0,0.50)",
          color: TEXT,
          fontSize: 27,
          fontWeight: 700,
          whiteSpace: "nowrap",
          overflow: "hidden",
          textOverflow: "ellipsis",
        }}
      >
        {text}
      </div>
    </div>
  );
};

export const ProgressBar: React.FC<{ progress: number }> = ({ progress }) => (
  <div
    style={{
      position: "absolute",
      left: 28,
      right: 28,
      bottom: 14,
      height: 6,
      borderRadius: 999,
      backgroundColor: "rgba(201,194,255,0.16)",
      boxShadow: "inset 0 1px 2px rgba(0,0,0,0.45)",
      zIndex: 7,
      overflow: "hidden",
    }}
  >
    <div
      style={{
        height: "100%",
        width: `${Math.min(1, Math.max(0, progress)) * 100}%`,
        borderRadius: 999,
        backgroundImage: "linear-gradient(90deg, #7c6cff, #c9c2ff 55%, #7ee2a8)",
        boxShadow: "0 0 16px rgba(126,226,168,0.65), 0 0 34px rgba(124,108,255,0.5)",
      }}
    />
  </div>
);

export const fadeEdges = (frame: number, duration: number) =>
  interpolate(frame, [0, 10, duration - 10, duration], [1, 0, 0, 1], clamp);
