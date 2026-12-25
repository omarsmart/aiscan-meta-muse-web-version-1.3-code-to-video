import React from "react";
import { Img, interpolate, spring, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { ACCENT_STRONG, Backdrop, CaptionPill, Header, MONO, OK, TEAL, TEXT, clamp } from "./kit";

const STEPS = [
  "1 · Click Run in chat",
  "2 · Pack auto-pastes",
  "3 · AI replies .aiscan",
  "4 · Apply, receipts return",
];

export const BridgeRealScene: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const enter = spring({ frame: Math.max(0, frame - 10), fps, config: { damping: 200 } });
  const push = interpolate(frame, [20, 205], [1, 1.055], clamp);
  const tiltY = interpolate(frame, [10, 95], [-6, -1.6], clamp);
  const tiltX = interpolate(frame, [10, 95], [5, 1.2], clamp);
  const titleIn = spring({ frame: Math.max(0, frame - 4), fps, config: { damping: 200 } });
  return (
    <Backdrop>
      <Header section="THE BRIDGE" />
      <div style={{
        position: "absolute", left: 72, top: 112,
        opacity: titleIn, transform: `translateY(${(1 - titleIn) * 24}px)`,
      }}>
        <div style={{ fontFamily: MONO, fontSize: 19, fontWeight: 700, letterSpacing: 4, color: TEAL }}>
          THE BRIDGE
        </div>
        <div style={{ marginTop: 8, fontSize: 56, lineHeight: 1.18, fontWeight: 850, color: TEXT }}>
          Buttons where the AI already is
        </div>
      </div>
      <div style={{
        position: "absolute", left: 0, right: 0, top: 236,
        display: "flex", justifyContent: "center",
        opacity: enter, transform: `translateY(${(1 - enter) * 44}px)`,
      }}>
        <div style={{
          position: "relative", padding: 10, borderRadius: 26, boxSizing: "border-box",
          backgroundColor: "#0b0b1c", border: "2px solid rgba(201,194,255,0.50)",
          boxShadow: "0 34px 90px rgba(0,0,0,0.60), 0 0 0 6px rgba(124,108,255,0.14)",
          transform: `perspective(1700px) rotateX(${tiltX}deg) rotateY(${tiltY}deg) scale(${push})`, transformOrigin: "center 42%",
        }}>
          <div style={{ width: 1120, height: 630, borderRadius: 17, overflow: "hidden" }}>
            <Img src={staticFile("bridge-desktop.png")} style={{
              display: "block", width: "100%", height: "100%", objectFit: "cover",
            }} />
          </div>
          <div style={{
            position: "absolute", inset: 10, borderRadius: 17, pointerEvents: "none",
            backgroundImage: "linear-gradient(115deg, rgba(255,255,255,0.11), transparent 42%)",
            opacity: enter,
          }} />
          <div style={{
            position: "absolute", top: 24, right: 24, padding: "7px 16px", borderRadius: 999,
            backgroundColor: "rgba(9,9,24,0.88)", border: "1px solid " + OK, color: OK,
            fontFamily: MONO, fontSize: 17, fontWeight: 750, letterSpacing: 1, whiteSpace: "nowrap",
          }}>
            real desktop screenshot
          </div>
        </div>
      </div>
      <div style={{
        position: "absolute", left: 180, right: 180, top: 902,
        display: "flex", gap: 12, alignItems: "center",
        opacity: interpolate(frame, [70, 95], [0, 1], clamp),
      }}>
        {STEPS.map((step, i) => (
          <span key={step} style={{
            flex: 1, textAlign: "center", padding: "13px 10px", borderRadius: 14, whiteSpace: "nowrap",
            fontSize: 20, fontWeight: 750, color: i === 0 ? "#fff" : TEXT,
            backgroundColor: "rgba(21,21,46,0.92)",
            backgroundImage: i === 0 ? "linear-gradient(120deg, #7c6cff, #6a58f0)" : "none",
            border: "1px solid " + (i === 0 ? ACCENT_STRONG : "rgba(124,108,255,0.38)"),
            transform: `perspective(900px) rotateX(${interpolate(frame, [70 + i * 7, 105 + i * 7], [38, 0], clamp)}deg)`,
            transformOrigin: "center bottom",
          }}>{step}</span>
        ))}
      </div>
      <CaptionPill text="Bridge: companion buttons inside web AI. No copy-paste dance." delay={16} />
    </Backdrop>
  );
};
