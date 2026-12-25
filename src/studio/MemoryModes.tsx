import React from "react";
import { interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { Check } from "lucide-react";
import {
  ACCENT_STRONG, AMBER, Backdrop, CaptionPill, Eyebrow, Header, MONO, MUTED, OK, TEAL, TEXT,
  clamp, fadeEdges,
} from "./kit";

export const MEMORY_FRAMES = 150;
export const MODES_FRAMES = 150;

const PANEL: React.CSSProperties = {
  boxSizing: "border-box",
  overflow: "hidden",
  borderRadius: 24,
  backgroundImage: "linear-gradient(160deg, rgba(32,32,68,0.94), rgba(17,17,42,0.97))",
  border: "1px solid rgba(124,108,255,0.42)",
  boxShadow: "0 30px 80px rgba(0,0,0,0.48), inset 0 1px 0 rgba(255,255,255,0.08)",
};

const Head: React.FC<{ eyebrow: string; title: string; sub: string }> = ({ eyebrow, title, sub }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const enter = spring({ frame, fps, config: { damping: 200 } });
  return (
    <div style={{ position: "absolute", left: 140, top: 118, opacity: enter, transform: `translateY(${(1 - enter) * 30}px)` }}>
      <Eyebrow>{eyebrow}</Eyebrow>
      <div style={{ marginTop: 22, fontSize: 68, fontWeight: 800, letterSpacing: -1.5, color: TEXT, whiteSpace: "nowrap" }}>{title}</div>
      <div style={{ marginTop: 12, fontSize: 29, color: MUTED, whiteSpace: "nowrap" }}>{sub}</div>
    </div>
  );
};

type Row = [string, string];
const COLUMNS: { label: string; color: string; rows: Row[] }[] = [
  {
    label: "MEMORY",
    color: ACCENT_STRONG,
    rows: [
      ["[decision] PINNED", "No website, real render pipeline"],
      ["[fact] PINNED", "Showcase v2 shipped · blueprint locked"],
      ["[preference]", "Collapse immediately after action"],
      ["multi-store JSONL", "pinned > importance > feedback"],
    ],
  },
  {
    label: "TASKS",
    color: TEAL,
    rows: [
      ["DOING  T8", "Batch 3 · memory and two modes"],
      ["TODO  T9", "Studio pages in strict nav order"],
      ["DONE  T6 · T7", "Kit, title, problem, run, packs, edits"],
      ["DONE  T1-T5", "Superseded · dropped cleanly"],
    ],
  },
  {
    label: "REVIEWS",
    color: OK,
    rows: [
      ["R1  claimed", "reviewer = web Muse 1.3"],
      ["F1  finding", "recorded, resolved, waived"],
      ["fixer brief", "one click, closed loop"],
      ["identity split", "human override is flagged"],
    ],
  },
];

export const MemoryScene: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  return (
    <Backdrop>
      <Header section="MEMORY + WORKFLOW" />
      <Head eyebrow="MEMORY + WORKFLOW" title="It remembers. Chats reset." sub="The next session starts sharp - in seconds, not re-briefings." />
      <div style={{ position: "absolute", left: 140, right: 140, top: 376, display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 24 }}>
        {COLUMNS.map((col, ci) => {
          const enter = spring({ frame: Math.max(0, frame - 20 - ci * 12), fps, config: { damping: 200 } });
          return (
            <div key={col.label} style={{ ...PANEL, height: 430, padding: 26, opacity: enter, transform: `translateY(${(1 - enter) * 44}px)` }}>
              <span style={{ display: "inline-block", padding: "6px 18px", borderRadius: 999, border: `1px solid ${col.color}`, backgroundColor: "rgba(124,108,255,0.12)", color: col.color, fontSize: 21, fontWeight: 750, letterSpacing: 3 }}>
                {col.label}
              </span>
              <div style={{ marginTop: 22, display: "flex", flexDirection: "column", gap: 12 }}>
                {col.rows.map(([key, val], ri) => {
                  const rowIn = spring({ frame: Math.max(0, frame - 38 - ci * 12 - ri * 9), fps, config: { damping: 200 } });
                  return (
                    <div key={key} style={{ padding: "13px 18px", borderRadius: 14, backgroundColor: "rgba(21,21,46,0.92)", border: "1px solid rgba(124,108,255,0.26)", opacity: rowIn, transform: `translateX(${(1 - rowIn) * 26}px)` }}>
                      <div style={{ fontFamily: MONO, fontSize: 21, fontWeight: 700, color: col.color, whiteSpace: "nowrap", overflow: "hidden" }}>{key}</div>
                      <div style={{ marginTop: 4, fontSize: 22, color: TEXT, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{val}</div>
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
      <CaptionPill text="Memory, tasks and reviews survive every session." delay={14} />
      <div style={{ position: "absolute", inset: 0, backgroundColor: "#000", opacity: fadeEdges(frame, MEMORY_FRAMES), pointerEvents: "none" }} />
    </Backdrop>
  );
};

const MODES: { tag: string; color: string; title: string; sub: string; rows: string[] }[] = [
  {
    tag: "THIS FILM",
    color: ACCENT_STRONG,
    title: "Web version of Muse 1.3",
    sub: "Companion buttons drive the loop",
    rows: [
      "Buttons send the pack into the chat",
      "One click runs · the log returns itself",
      "Authorize once · preview every diff",
      "Manual paste stays as the fallback",
    ],
  },
  {
    tag: "SUPPORTED",
    color: TEAL,
    title: "Agentic mode (autonomous)",
    sub: "Same guardrails, no chat window",
    rows: [
      "In-app Agent API loop, streaming live",
      "Supervised · autopilot · plan-only",
      "OpenAI / Gemini / OpenRouter / Anthropic",
      "Eject anytime. Keys stay outside the repo",
    ],
  },
];

export const ModesScene: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const bannerIn = spring({ frame: Math.max(0, frame - 106), fps, config: { damping: 200 } });
  return (
    <Backdrop>
      <Header section="TWO MODES" />
      <Head eyebrow="TWO MODES" title="Companion buttons. Or autonomous." sub="Same loop, same guardrails - you choose who drives." />
      <div style={{ position: "absolute", left: 140, right: 140, top: 368, display: "grid", gridTemplateColumns: "1fr 1fr", gap: 40 }}>
        {MODES.map((mode, mi) => {
          const enter = spring({ frame: Math.max(0, frame - 22 - mi * 14), fps, config: { damping: 200 } });
          return (
            <div key={mode.tag} style={{ ...PANEL, height: 402, padding: 34, borderTop: `5px solid ${mode.color}`, opacity: enter, transform: `translateY(${(1 - enter) * 44}px)` }}>
              <span style={{ display: "inline-block", padding: "6px 18px", borderRadius: 999, border: `1px solid ${mode.color}`, backgroundColor: "rgba(124,108,255,0.12)", color: mode.color, fontSize: 20, fontWeight: 750, letterSpacing: 3 }}>
                {mode.tag}
              </span>
              <div style={{ marginTop: 22, fontSize: 40, fontWeight: 800, color: TEXT, whiteSpace: "nowrap", overflow: "hidden" }}>{mode.title}</div>
              <div style={{ marginTop: 8, fontSize: 24, color: mode.color, whiteSpace: "nowrap" }}>{mode.sub}</div>
              <div style={{ marginTop: 26, display: "flex", flexDirection: "column", gap: 17 }}>
                {mode.rows.map((row, ri) => {
                  const rowIn = interpolate(frame, [48 + mi * 14 + ri * 10, 60 + mi * 14 + ri * 10], [0, 1], clamp);
                  return (
                    <div key={row} style={{ display: "flex", alignItems: "center", gap: 14, opacity: rowIn }}>
                      <Check size={26} strokeWidth={2.6} color={mode.color} />
                      <span style={{ fontSize: 24, color: TEXT, whiteSpace: "nowrap", overflow: "hidden" }}>{row}</span>
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
      <div style={{ position: "absolute", left: 0, right: 0, top: 806, display: "flex", justifyContent: "center", opacity: bannerIn, transform: `translateY(${(1 - bannerIn) * 26}px)` }}>
        <div style={{ padding: "18px 48px", borderRadius: 16, backgroundImage: "linear-gradient(120deg, #7c6cff, #6a58f0)", boxShadow: "0 30px 80px rgba(124,108,255,0.40)", color: "#fff", fontSize: 28, fontWeight: 750, whiteSpace: "nowrap" }}>
          Companion to Agent handover, built in
        </div>
      </div>
      <CaptionPill text="Companion-driven here. Autonomous when you want." delay={14} />
      <div style={{ position: "absolute", inset: 0, backgroundColor: "#000", opacity: fadeEdges(frame, MODES_FRAMES), pointerEvents: "none" }} />
    </Backdrop>
  );
};
