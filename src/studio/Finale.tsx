import React from "react";
import {
  ArrowUp, BookOpen, Bot, Brain, CalendarClock, Check, ChevronDown, ChevronsRight,
  Infinity as InfinityIcon,
  ClipboardList, Copy, EyeOff, GitBranch, History, Image as ImageIcon, LayoutGrid,
  ListChecks, MessageSquare, MoreHorizontal, MousePointerClick, Package, Paperclip,
  Play, Plus, RotateCcw, Search, Send, Settings, Share2, ShieldCheck, SlidersHorizontal,
  Sparkles, SquarePen, Terminal, ThumbsDown, ThumbsUp, Wrench, X, Zap,
} from "lucide-react";
import { ACCENT, ACCENT_STRONG, AMBER, MONO, MUTED, OK, TEAL, TEXT } from "./kit";
import { interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";

const PANEL: React.CSSProperties = {
  borderRadius: 24,
  backgroundColor: "rgba(21,21,46,0.92)",
  border: "1px solid rgba(124,108,255,0.38)",
  boxShadow: "0 24px 70px rgba(0,0,0,0.45)",
};

const Chip: React.FC<{ color?: string; strong?: boolean; children: React.ReactNode }> = ({ color = TEAL, strong = false, children }) => (
  <span style={{
    display: "inline-flex", alignItems: "center", gap: 8, flexShrink: 0, whiteSpace: "nowrap",
    lineHeight: 1, padding: "7px 16px", borderRadius: 999, fontSize: 17, fontWeight: 750,
    color: strong ? "#fff" : color, border: "1px solid " + color,
    backgroundImage: strong ? "linear-gradient(120deg, #7c6cff, #6a58f0)" : "none",
    backgroundColor: strong ? undefined : "rgba(9,9,24,0.55)",
  }}>{children}</span>
);

const Reveal: React.FC<{ delay?: number; fill?: boolean; tilt?: number; children: React.ReactNode }> = ({ delay = 0, fill = false, tilt = 0, children }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const p = spring({ frame: frame - delay, fps, config: { damping: 200 } });
  return (
    <div style={{ opacity: p, transform: "perspective(1400px) rotateX(" + (1 - p) * 7 + "deg) rotateY(" + tilt * (1 - p * 0.55) + "deg) translateY(" + (1 - p) * 26 + "px)", height: fill ? "100%" : undefined }}>
      {children}
    </div>
  );
};

const CaptionPill: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <div style={{
    position: "absolute", left: "50%", bottom: 34, transform: "translateX(-50%)",
    padding: "14px 30px", borderRadius: 999, whiteSpace: "nowrap",
    backgroundColor: "rgba(9,9,24,0.86)", border: "1px solid rgba(201,194,255,0.45)",
    fontSize: 26, fontWeight: 750, color: TEXT,
  }}>{children}</div>
);

const SceneShell: React.FC<{ kicker: string; title: string; caption: string; children: React.ReactNode }> = ({ kicker, title, caption, children }) => (
  <div style={{
    position: "relative", width: 1920, height: 1080, overflow: "hidden", boxSizing: "border-box",
    padding: "54px 72px 118px", color: TEXT, fontFamily: "Inter, system-ui, sans-serif",
    backgroundColor: "#090918",
    backgroundImage: "radial-gradient(900px 520px at 12% 0%, rgba(124,108,255,0.34), transparent 60%), radial-gradient(820px 500px at 92% 100%, rgba(159,216,201,0.20), transparent 60%)",
  }}>
    <Reveal delay={4}>
      <div style={{ fontFamily: MONO, fontSize: 19, fontWeight: 700, letterSpacing: 4, color: TEAL }}>{kicker}</div>
      <div style={{ marginTop: 8, fontSize: 56, lineHeight: 1.18, fontWeight: 850 }}>{title}</div>
    </Reveal>
        {children}
    <CaptionPill>{caption}</CaptionPill>
  </div>
);
const LOG_LINES: [string, string][] = [
  ["✓ Gate 1 syntax: validated src/studio/Mobile.tsx (tsx)", OK],
  ["[OK  ] file create: src/studio/Mobile.tsx (6560 bytes)", TEXT],
  ["[OK  ] patch: Showcase.tsx (insert mobile sequences)", TEAL],
  ["[OK  ] file create: src/studio/BridgeReal.tsx (3383 bytes)", TEXT],
  ["removed old bridge block chars: 18614", AMBER],
  ["[OK  ] shell(once): npx remotion still Showcase", TEAL],
  ["Run summary: 6 applied, 0 skipped, 0 failed.", OK],
  ["Memory: visible, editable, exportable (5 pinned)", ACCENT_STRONG],
];
const PROOF_STATS: [string, string, string][] = [
  ["36", "scenes in one Showcase sequence", TEAL],
  ["4,890", "frames · 30 fps · 2:43", ACCENT_STRONG],
  ["5", "pinned memories · always in context", OK],
  ["9", "real phone images · zero recreated", AMBER],
];
export const ProofScene: React.FC = () => (
  <SceneShell kicker="THE PROOF" title="Not a mockup. These are the receipts" caption="Proof: this video was built through AiScan itself.">
    <div style={{ marginTop: 26, display: "grid", gridTemplateColumns: "1fr 560px", gap: 24, height: 712 }}>
      <Reveal delay={14} fill tilt={2.2}>
        <div style={{ ...PANEL, height: "100%", padding: 26, boxSizing: "border-box", backgroundColor: "rgba(9,9,24,0.88)" }}>
          <div style={{ display: "flex", gap: 12, alignItems: "center", fontSize: 22, fontWeight: 800 }}>
            <Terminal size={24} color={TEAL} /> Actual run log, this session
          </div>
          <div style={{ marginTop: 22, display: "flex", flexDirection: "column", gap: 15 }}>
            {LOG_LINES.map(([line, color], i) => (
              <Reveal key={line} delay={28 + i * 9}>
                <div style={{ fontFamily: MONO, fontSize: 20, color, whiteSpace: "nowrap", overflow: "hidden" }}>{line}</div>
              </Reveal>
            ))}
          </div>
          <Reveal delay={104}>
            <div style={{ marginTop: 28, padding: "16px 20px", borderRadius: 16, backgroundColor: "rgba(124,108,255,0.16)", border: `1px solid ${ACCENT}`, fontSize: 21, fontWeight: 750 }}>
              Video Made with AiScan x Web version of Muse 1.3
            </div>
          </Reveal>
        </div>
      </Reveal>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 18, alignContent: "start" }}>
        {PROOF_STATS.map(([num, label, color], i) => (
          <Reveal key={label} delay={24 + i * 10} tilt={i % 2 ? -3 : 3}>
            <div style={{ ...PANEL, height: 196, padding: 24, boxSizing: "border-box" }}>
              <div style={{ fontSize: 64, lineHeight: 1.12, fontWeight: 850, color }}>{num}</div>
              <div style={{ marginTop: 6, fontSize: 20, lineHeight: 1.35, color: MUTED }}>{label}</div>
            </div>
          </Reveal>
        ))}
        <Reveal delay={70} tilt={-2}>
          <div style={{ ...PANEL, gridColumn: "1 / -1", padding: 22 }}>
            <div style={{ display: "flex", gap: 11, alignItems: "center", fontSize: 21, fontWeight: 800 }}>
              <Zap size={22} color={AMBER} /> Every scene above landed as a patch
            </div>
            <div style={{ marginTop: 12, fontSize: 19, lineHeight: 1.5, color: MUTED }}>
              Blueprint in, directives out, Gate 1 on every write, browser verdict before claims.
            </div>
          </div>
        </Reveal>
      </div>
    </div>
  </SceneShell>
);

const WALL: [string, string, React.ComponentType<{ size?: number; color?: string }>, string][] = [
  ["Companion buttons", "Run and apply inside web AI", MousePointerClick, TEAL],
  ["Agentic mode", "Supervised or autonomous", Bot, ACCENT_STRONG],
  ["Pinned memory", "Visible, editable, exportable", Brain, TEAL],
  ["Tasks + reviews", "Claims, findings, waivers", ListChecks, OK],
  ["Context packs", "Scoped, chunked, counted", Package, AMBER],
  ["Gate 1 syntax", "Every write validated", ShieldCheck, OK],
  ["Amend", "Fix one directive only", Wrench, TEAL],
  ["Verify, then commit", "Failure skips the commit", GitBranch, ACCENT_STRONG],
  ["Skill library", "Import by link, categorized", BookOpen, AMBER],
  ["Scoped search", "Greps with receipts", Search, TEAL],
  ["History replay", "Every run, replayable", History, OK],
  ["Your keys", "BYOK, caps, your call", Settings, ACCENT_STRONG],
];

export const FeatureWallScene: React.FC = () => (
  <SceneShell kicker="THE WHOLE TOOLKIT" title="Everything in one .pyz" caption="Feature wall: zero required pip dependencies. Python 3.10+.">
    <div style={{ marginTop: 28, display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 18 }}>
      {WALL.map(([label, sub, Icon, color], i) => (
        <Reveal key={label} delay={16 + i * 7} tilt={(i % 4 - 1.5) * 2}>
          <div style={{ ...PANEL, height: 172, padding: 22, boxSizing: "border-box" }}>
            <Icon size={30} color={color} />
            <div style={{ marginTop: 14, fontSize: 23, lineHeight: 1.28, fontWeight: 800, whiteSpace: "nowrap", overflow: "hidden" }}>{label}</div>
            <div style={{ marginTop: 5, fontSize: 18, lineHeight: 1.35, color: MUTED }}>{sub}</div>
          </div>
        </Reveal>
      ))}
    </div>
    <Reveal delay={108}>
      <div style={{ marginTop: 24, display: "flex", gap: 12, justifyContent: "center" }}>
        <Chip strong>aiscan.pyz</Chip>
        <Chip>offline studio in the browser</Chip>
        <Chip color={OK}>manual mode always available</Chip>
        <Chip>multi-project ready</Chip>
      </div>
    </Reveal>
  </SceneShell>
);
