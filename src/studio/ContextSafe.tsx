import React from "react";
import { interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { Check } from "lucide-react";
import {
  ACCENT_STRONG, AMBER, Backdrop, CaptionPill, Eyebrow, Header, MONO, MUTED, OK, TEAL, TEXT,
  clamp, fadeEdges,
} from "./kit";

export const CONTEXT_FRAMES = 150;
export const SAFE_FRAMES = 150;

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

const PANEL: React.CSSProperties = {
  boxSizing: "border-box",
  overflow: "hidden",
  borderRadius: 24,
  backgroundImage: "linear-gradient(160deg, rgba(32,32,68,0.94), rgba(17,17,42,0.97))",
  border: "1px solid rgba(124,108,255,0.42)",
  boxShadow: "0 30px 80px rgba(0,0,0,0.48), inset 0 1px 0 rgba(255,255,255,0.08)",
};

const LEFT_ROWS: [string, string][] = [
  ["path:10-80", "exact slices, not dumps"],
  ["outline + grep", "symbols + strings on demand"],
  ["LSP", "symbol / refs / callers"],
  ["lean mode", "delta stubs, dedupe, chunks"],
  ["secret filtering", ".aiignore + .gitignore"],
];

const PACK_ROWS: [string, string, string][] = [
  ["STATE PULSE", "HEAD a90deda · dirty 0", OK],
  ["RULES", "general.md + project.md", ACCENT_STRONG],
  ["PROJECT MEMORY", "7 visible · 3 pinned", TEAL],
  ["TASKS / REVIEWS", "open work, carried forward", AMBER],
  ["GIT STATE", "branch main · clean tree", OK],
  ["FILE CONTENTS", "scoped, deduplicated", ACCENT_STRONG],
  ["AISCAN RUN LOG", "every directive, accounted", TEAL],
];

export const ContextScene: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const panelIn = spring({ frame: Math.max(0, frame - 14), fps, config: { damping: 200 } });
  const bar = interpolate(frame, [104, 132], [0, 1], clamp);
  return (
    <Backdrop>
      <Header section="CONTEXT PACKS" />
      <Head eyebrow="CONTEXT PACKS" title="Ground truth, not chat memory." sub="Live disk state, scoped to the exact lines that matter." />
      <div style={{ position: "absolute", left: 140, top: 404, width: 620, display: "flex", flexDirection: "column", gap: 14 }}>
        {LEFT_ROWS.map(([key, val], i) => {
          const enter = spring({ frame: Math.max(0, frame - 24 - i * 11), fps, config: { damping: 200 } });
          return (
            <div key={key} style={{ ...PANEL, height: 66, padding: "0 26px", display: "flex", alignItems: "center", justifyContent: "space-between", opacity: enter, transform: `translateX(${(1 - enter) * -36}px)` }}>
              <span style={{ fontFamily: MONO, fontSize: 25, fontWeight: 700, color: TEAL, whiteSpace: "nowrap" }}>{key}</span>
              <span style={{ fontSize: 22, color: MUTED, whiteSpace: "nowrap" }}>{val}</span>
            </div>
          );
        })}
      </div>
      <div style={{ ...PANEL, position: "absolute", left: 800, top: 368, width: 980, height: 454, padding: 26, opacity: panelIn, transform: `translateY(${(1 - panelIn) * 40}px)` }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <span style={{ fontFamily: MONO, fontSize: 27, fontWeight: 700, letterSpacing: 2, color: ACCENT_STRONG }}>AI CONTEXT PACK</span>
          <span style={{ padding: "5px 16px", borderRadius: 999, border: "1px solid rgba(201,194,255,0.40)", color: MUTED, fontSize: 20, fontWeight: 650 }}>chunk 1 of 1</span>
        </div>
        <div style={{ marginTop: 16, display: "flex", flexDirection: "column", gap: 7 }}>
          {PACK_ROWS.map(([key, val, color], i) => {
            const enter = spring({ frame: Math.max(0, frame - 34 - i * 9), fps, config: { damping: 200 } });
            return (
              <div key={key} style={{ height: 36, padding: "0 18px", borderRadius: 12, backgroundColor: "rgba(21,21,46,0.92)", border: "1px solid rgba(124,108,255,0.26)", display: "flex", alignItems: "center", justifyContent: "space-between", opacity: enter, transform: `translateX(${(1 - enter) * 30}px)` }}>
                <span style={{ display: "flex", alignItems: "center", gap: 12, fontFamily: MONO, fontSize: 22, fontWeight: 700, color: TEXT, whiteSpace: "nowrap" }}>
                  <span style={{ width: 10, height: 10, borderRadius: 999, backgroundColor: color }} />
                  {key}
                </span>
                <span style={{ fontFamily: MONO, fontSize: 21, color: MUTED, whiteSpace: "nowrap" }}>{val}</span>
              </div>
            );
          })}
        </div>
        <div style={{ marginTop: 13, fontFamily: MONO, fontSize: 22, lineHeight: 1.3, color: OK, whiteSpace: "nowrap" }}>
          Token session&nbsp;&nbsp;~36,980 / 1,000,000&nbsp;&nbsp;(4%)&nbsp;&nbsp;OK
        </div>
        <div style={{ marginTop: 10, height: 8, borderRadius: 999, backgroundColor: "rgba(201,194,255,0.16)", overflow: "hidden" }}>
          <div style={{ height: "100%", width: `${4 * bar + 2}%`, borderRadius: 999, backgroundImage: "linear-gradient(90deg, #7c6cff, #7ee2a8)" }} />
        </div>
      </div>
      <CaptionPill text="Token-budgeted packs. Exactly the code that matters." delay={14} />
      <div style={{ position: "absolute", inset: 0, backgroundColor: "#000", opacity: fadeEdges(frame, CONTEXT_FRAMES), pointerEvents: "none" }} />
    </Backdrop>
  );
};

const CHECKS = [
  "Preflight: atomic abort, no partial writes",
  "Gate 1: syntax check, 20+ languages",
  "Backup ledger: revert any patch by hash",
  "Verify quick + full before commit",
  "Failure? git commit skips itself",
  "Amend fixes one directive only",
];

const LANGS = ["Python", "TypeScript", "PHP", "Go", "Rust", "Java", "C++", "Ruby", "Lua", "Swift"];

const CodeLine: React.FC<{ text: string; tone?: "find" | "replace" | "plain"; delay: number }> = ({ text, tone = "plain", delay }) => {
  const frame = useCurrentFrame();
  const enter = interpolate(frame, [delay, delay + 10], [0, 1], clamp);
  const bg = tone === "find" ? "rgba(255,120,120,0.13)" : tone === "replace" ? "rgba(126,226,168,0.13)" : "rgba(21,21,46,0.85)";
  return (
    <div style={{ padding: "9px 16px", borderRadius: 10, backgroundColor: bg, fontFamily: MONO, fontSize: 22, color: TEXT, whiteSpace: "nowrap", overflow: "hidden", opacity: enter }}>
      {text}
    </div>
  );
};

export const SafeScene: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const panelIn = spring({ frame: Math.max(0, frame - 14), fps, config: { damping: 200 } });
  return (
    <Backdrop>
      <Header section="SAFE EDITS" />
      <Head eyebrow="SAFE EDITS" title="Guardrails before disk." sub="Preflight, Gate 1, verify - then, and only then, commit." />
      <div style={{ ...PANEL, position: "absolute", left: 140, top: 348, width: 780, height: 408, padding: 28, opacity: panelIn, transform: `translateY(${(1 - panelIn) * 40}px)` }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <span style={{ fontFamily: MONO, fontSize: 26, fontWeight: 700, color: ACCENT_STRONG }}>patch&nbsp;&nbsp;render.py</span>
          <span style={{ padding: "5px 16px", borderRadius: 999, border: "1px solid rgba(201,194,255,0.40)", color: MUTED, fontSize: 19, fontWeight: 650, letterSpacing: 2 }}>FIND / REPLACE</span>
        </div>
        <div style={{ marginTop: 20, display: "flex", flexDirection: "column", gap: 8 }}>
          <div style={{ fontFamily: MONO, fontSize: 22, fontWeight: 700, color: "#ff9a9a", opacity: interpolate(frame, [30, 40], [0, 1], clamp) }}>@@@AISCAN:FIND@@@</div>
          <CodeLine text="DUR = 14.0  # v1" tone="find" delay={36} />
          <CodeLine text="credit = 'AiScan x 【entity-Muse¦canonical_name=Muse】'" tone="find" delay={42} />
          <div style={{ fontFamily: MONO, fontSize: 22, fontWeight: 700, color: OK, opacity: interpolate(frame, [56, 66], [0, 1], clamp) }}>@@@AISCAN:REPLACE@@@</div>
          <CodeLine text="DUR = 48.0  # v2 extended" tone="replace" delay={62} />
          <CodeLine text="credit = 'Omar Smart - AmadeTech'" tone="replace" delay={68} />
          <CodeLine text="mode = 'companion buttons + agent'" tone="replace" delay={74} />
        </div>
      </div>
      <div style={{ position: "absolute", left: 140, top: 782, width: 780, display: "flex", flexWrap: "wrap", gap: 10 }}>
        {LANGS.map((lang, i) => (
          <span key={lang} style={{ padding: "7px 18px", borderRadius: 999, border: "1px solid rgba(159,216,201,0.45)", backgroundColor: "rgba(159,216,201,0.10)", color: TEAL, fontSize: 21, fontWeight: 650, opacity: interpolate(frame, [88 + i * 4, 98 + i * 4], [0, 1], clamp) }}>
            {lang}
          </span>
        ))}
      </div>
      <div style={{ position: "absolute", left: 960, top: 348, width: 820, display: "flex", flexDirection: "column", gap: 13 }}>
        {CHECKS.map((text, i) => {
          const enter = spring({ frame: Math.max(0, frame - 40 - i * 11), fps, config: { damping: 200 } });
          return (
            <div key={text} style={{ ...PANEL, height: 62, padding: "0 24px", display: "flex", alignItems: "center", gap: 16, opacity: enter, transform: `translateX(${(1 - enter) * 38}px)` }}>
              <Check size={27} strokeWidth={2.6} color={OK} />
              <span style={{ fontSize: 24, fontWeight: 650, color: TEXT, whiteSpace: "nowrap" }}>{text}</span>
            </div>
          );
        })}
      </div>
      <CaptionPill text="Edits are validated before they ever touch disk." delay={14} />
      <div style={{ position: "absolute", inset: 0, backgroundColor: "#000", opacity: fadeEdges(frame, SAFE_FRAMES), pointerEvents: "none" }} />
    </Backdrop>
  );
};
