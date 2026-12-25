import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import { AbsoluteFill, continueRender, delayRender, interpolate, useCurrentFrame } from "remotion";
import "@fontsource/inter/400.css";
import "@fontsource/inter/500.css";
import "@fontsource/inter/600.css";
import "@fontsource/inter/700.css";
import "@fontsource/inter/800.css";
import "../real/styles.compiled.css";
import { AppShell } from "../real/components/app-shell";
import { ClipboardProvider } from "../real/lib/clipboard";
import { CommandProvider } from "../real/lib/commands";
import { EventProvider } from "../real/lib/events";
import { SessionProvider } from "../real/lib/session";
import { ThemeProvider } from "../real/lib/theme";
import { ToastProvider } from "../real/lib/toast";
import { AgentView } from "../real/views/agent";
import { FilesView } from "../real/views/files";
import { GitView } from "../real/views/git";
import { HistoryView } from "../real/views/history";
import { LibraryView } from "../real/views/library";
import { MemoryView } from "../real/views/memory";
import { NotesView } from "../real/views/notes";
import { OverviewView } from "../real/views/overview";
import { PacksView } from "../real/views/packs";
import { ReviewsView } from "../real/views/reviews";
import { RunView } from "../real/views/run";
import { SearchView } from "../real/views/search";
import { SettingsView } from "../real/views/settings";
import { TasksView } from "../real/views/tasks";

try {
  const rawForm = localStorage.getItem("studio.automation.form");
  const form = rawForm ? JSON.parse(rawForm) : {};
  if (!form.model || String(form.model).includes("accounts/fireworks")) {
    form.provider = form.provider || "arena";
    form.model = "deepseek-v4p1-flash-1214";
    localStorage.setItem("studio.automation.form", JSON.stringify(form));
  }
} catch {}
const SKIN = [
  ".studio-shell, .studio-shell * {",
  "--bg:#090918 !important; --background:#090918 !important;",
  "--surface:#15152e !important; --surface-0:#090918 !important;",
  "--surface-1:#15152e !important; --surface-2:#1e1e42 !important;",
  "--surface-raised:#23234d !important; --pane:#12122b !important;",
  "--panel:#15152e !important; --card:#15152e !important;",
  "--console-bg:#0d0d24 !important;",
  "--line:rgba(124,108,255,0.45) !important; --border:rgba(124,108,255,0.45) !important;",
  "--border-2:rgba(201,194,255,0.55) !important;",
  "--text:#f2f0ff !important; --muted:#c9c2ff !important; --dim:#a79fe8 !important;",
  "--accent:#7c6cff !important; --accent-strong:#c9c2ff !important;",
  "--accent-soft:rgba(124,108,255,0.28) !important;",
  "--hover:rgba(124,108,255,0.22) !important; --sel:rgba(124,108,255,0.38) !important;",
  "--ok:#7ee2a8 !important; --success:#7ee2a8 !important;",
  "--warn:#ffcf87 !important; --warning:#ffcf87 !important; --warn-bg:rgba(255,207,135,0.18) !important;",
  "--err:#ff9a9a !important; --danger:#ff9a9a !important;",
  "--info:#9fd8c9 !important; --teal:#9fd8c9 !important;",
  "--shadow:rgba(124,108,255,0.35) !important;",
  "--syn-com:#8f8ac9 !important; --syn-fn:#9fd8c9 !important; --syn-kw:#c9c2ff !important;",
  "--syn-num:#ffcf87 !important; --syn-prop:#7ee2a8 !important; --syn-str:#ffcf87 !important;",
  "--syn-tag:#7c6cff !important; --syn-type:#9fd8c9 !important;",
  "}",
  ".studio-shell { height:100% !important; width:100% !important; color:#f2f0ff !important;",
  "background: radial-gradient(900px 520px at 12% 0%, rgba(124,108,255,0.34), transparent 60%), radial-gradient(820px 500px at 92% 100%, rgba(159,216,201,0.20), transparent 60%), #090918 !important; }",
  ".studio-sidebar { height:100% !important; background:rgba(21,21,46,0.94) !important; }",
  ".studio-main { height:100% !important; background:transparent !important; }",
  ".studio-shell .agent-float-log { left:auto !important; right:40px !important; top:252px !important; width:324px !important; height:300px !important; border:1px solid rgba(201,194,255,0.55) !important; border-radius:16px !important; background:rgba(13,13,36,0.96) !important; box-shadow:0 24px 60px rgba(0,0,0,0.55), 0 0 44px rgba(124,108,255,0.35) !important; }",
  ".studio-shell .agent-card { border-radius:16px !important; box-shadow:0 16px 40px rgba(0,0,0,0.35), inset 0 1px 0 rgba(255,255,255,0.06) !important; }",
  ".studio-shell .agent-reply-box { border-radius:16px !important; border:1px solid rgba(201,194,255,0.45) !important; background:rgba(21,21,46,0.92) !important; }",
  ".studio-shell .agent-timeline { padding-right:356px !important; }",
  ".studio-shell .agent-card-user { width:min(560px,100%) !important; margin-right:-332px !important; }",
  ".studio-shell .agent-card-agent { width:min(1020px,100%) !important; max-width:min(1020px,100%) !important; }",
  ".studio-shell .agent-outcome-pill { width:min(1020px,100%) !important; max-width:min(1020px,100%) !important; }",
  ".studio-shell .agent-jump-btn { display:none !important; }",
  ".studio-shell .ib { height:32px !important; min-width:32px !important; padding:0 8px !important; line-height:1 !important; align-items:center !important; justify-content:center !important; }",
  ".studio-shell .ib.small { height:28px !important; min-width:28px !important; padding:0 6px !important; }",
  ".studio-shell .btn { height:32px !important; min-height:32px !important; padding:0 12px !important; line-height:1 !important; align-items:center !important; justify-content:center !important; }",
  ".studio-shell .btn.small { height:28px !important; min-height:28px !important; padding:0 10px !important; }",
  ".studio-shell .chip { min-height:24px !important; padding:0 9px !important; line-height:1 !important; align-items:center !important; }",
  ".studio-shell .ib svg, .studio-shell .btn svg, .studio-shell .chip svg { display:block !important; flex:none !important; }",
  ".studio-shell .btn-group { align-items:center !important; gap:6px !important; }",
  ".studio-shell .run-toolbar, .studio-shell .log-head, .studio-shell .od-bar, .studio-shell .ab-opts, .studio-shell .studio-topbar { align-items:center !important; }",
  ".studio-shell .run-status { min-height:32px !important; }",
  ".studio-shell .log-head .chip { min-height:28px !important; }",
  ".studio-shell .ab-main { align-items:center !important; }",
  ".studio-shell .ab-main .btn.primary { height:34px !important; min-height:34px !important; }",
  ".studio-shell .ab-main .ib, .studio-shell .packbox .ib { height:34px !important; min-width:34px !important; }",
  ".studio-shell .ab-main .ib:disabled { opacity:0.75 !important; }",
  ".studio-shell .ab-main [aria-label='Clipboard shortcuts'] { display:inline-flex !important; flex:none !important; }",
  ".studio-shell .ab-main [aria-label='Clipboard shortcuts'] .ib { width:54px !important; min-width:54px !important; flex:none !important; padding:0 4px !important; gap:1px !important; }",
  ".studio-shell .run-main { grid-template-columns:minmax(0,1fr) 340px !important; grid-template-rows:none !important; }",
  ".studio-shell .lint-col { max-height:none !important; height:auto !important; }",
  ".studio-shell .ab-main { grid-template-columns:auto auto minmax(0,1fr) !important; }",
  ".studio-shell .packbox { grid-column:auto !important; justify-self:end !important; justify-content:flex-end !important; }",
  ".studio-shell .pack-info { text-align:right !important; }",
  ".studio-shell .pack-info .mono { display:inline !important; }",
  ".studio-shell .run-pane .btn .lbl { display:inline !important; }",
  ".studio-shell .run-log .console { height:auto !important; max-height:none !important; }",
  ".studio-shell .ab-main [aria-label='Clipboard shortcuts'] .ib svg { width:13px !important; height:13px !important; }",
  ".studio-shell .actionbar { gap:5px !important; padding:6px 10px !important; }",
  ".studio-shell .od-bar { min-height:28px !important; }",
  ".studio-shell .ab-opts { padding-top:5px !important; min-height:28px !important; }",
  ".studio-shell .packbox { align-items:center !important; }",
  ".studio-shell .pack-info { justify-content:center !important; }",
  ".studio-shell .check { min-height:28px !important; line-height:1 !important; align-items:center !important; }",
  ".studio-shell .check input { margin:0 !important; flex:none !important; }",
  ".studio-shell .input, .studio-shell select { height:32px !important; }",
  ".studio-shell .studio-nav { gap:2px !important; }",
  ".studio-shell .studio-nav button { height:32px !important; min-height:32px !important; align-items:center !important; }",
  ".studio-shell .studio-topbar { min-height:44px !important; padding-top:4px !important; padding-bottom:4px !important; }",
  ".studio-shell .studio-status { height:24px !important; min-height:24px !important; align-items:center !important; }",
].join("\n");

const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;
const ORDER = ["run", "agent", "files", "search", "memory", "tasks", "notes", "reviews", "library", "history", "git", "packs", "overview", "settings"];

// Real elements to animate, found by their own text. Alternatives separated by |.
const TARGETS: Record<string, [string, string]> = {
  run: ["directives", "Authorize this run"],
  agent: [".aiscan block", "Run OK"],
  files: ["package.json", "AGENT_FRAMES"],
  search: ["Regex", "148 scanned"],
  memory: ["Pinned", "Real components first"],
  tasks: ["Studio page scenes", "Todo"],
  notes: ["Polish list", "Companion story"],
  reviews: ["Findings", "patched|Patched|waived|Waived"],
  library: ["commit-messages", "Starter kit"],
  history: ["History", "revert|Revert|Restore|restore"],
  git: ["main", "feat(video)"],
  packs: ["Packs", "chunk|Chunk|tokens|Tokens"],
  overview: ["Overview", "Token session"],
  settings: ["Context Cadence", "Next pack"],
};

const ClickRing: React.FC<{ at: number; x: string; y: string }> = ({ at, x, y }) => {
  const frame = useCurrentFrame();
  const t = interpolate(frame, [at, at + 14], [0, 1], clamp);
  if (frame < at || frame > at + 14) return null;
  return (
    <div style={{
      position: "absolute", left: x, top: y, width: 84, height: 84,
      transform: "translate(-50%,-50%) scale(" + (0.35 + t * 0.85) + ")",
      borderRadius: "50%", border: "4px solid #7ee2a8", opacity: 1 - t, pointerEvents: "none",
    }} />
  );
};

const RunCursor: React.FC = () => {
  const frame = useCurrentFrame();
  const cx = interpolate(frame, [132, 144, 154, 168, 178, 205], [40, 13.7, 13.7, 19.3, 19.3, 26], clamp);
  const cy = interpolate(frame, [132, 144, 154, 168, 178, 205], [62, 92.3, 92.3, 85.7, 85.7, 78], clamp);
  const show = interpolate(frame, [130, 140], [0, 1], clamp);
  if (frame < 130) return null;
  return (
    <div style={{ position: "absolute", inset: 0, pointerEvents: "none", opacity: show }}>
      <ClickRing at={147} x="13.7%" y="92.3%" />
      <ClickRing at={171} x="19.3%" y="85.7%" />
      <div style={{
        position: "absolute", left: cx + "%", top: cy + "%", width: 34, height: 46,
        backgroundColor: "#f2f0ff",
        clipPath: "polygon(0 0, 100% 55%, 58% 62%, 74% 100%, 55% 100%, 40% 66%, 0 92%)",
        filter: "drop-shadow(0 6px 14px rgba(9,9,24,0.85))",
      }} />
    </div>
  );
};

const RealPage: React.FC<{ view: string; caption: string; duration?: number; anim?: boolean; children: React.ReactNode }> = ({ view, caption, duration = 120, anim = false, children }) => {
  const frame = useCurrentFrame();
  const [handle] = useState(() => delayRender("real-page-settle-" + view));
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const elsRef = useRef<Array<HTMLElement | null>>([null, null]);
  const navRef = useRef<HTMLElement | null>(null);
  const [centers, setCenters] = useState<Array<{ x: number; y: number }>>([{ x: 0, y: 0 }, { x: 0, y: 0 }]);
  useEffect(() => {
    let inner = 0;
    const outer = requestAnimationFrame(() => {
      inner = requestAnimationFrame(() => continueRender(handle));
    });
    return () => {
      cancelAnimationFrame(outer);
      if (inner) cancelAnimationFrame(inner);
    };
  }, [handle]);

  // Find the real elements once the page settles.
  useEffect(() => {
    const find = () => {
      const wrap = wrapRef.current;
      const targets = TARGETS[view];
      if (!wrap || !targets) return;
      const wr = wrap.getBoundingClientRect();
      const els = Array.from(wrap.querySelectorAll("*"));
      elsRef.current = targets.map((target) => {
        const alternatives = target.split("|");
        let best: HTMLElement | null = null;
        let bestArea = Infinity;
        for (const el of els) {
          const text = el.textContent || "";
          if (!alternatives.some((alt) => text.includes(alt))) continue;
          if (el.closest(".studio-sidebar")) continue;
          const r = el.getBoundingClientRect();
          if (r.width < 36 || r.height < 13) continue;
          if (r.width > wr.width * 0.92 || r.height > wr.height * 0.8) continue;
          const area = r.width * r.height;
          if (area < bestArea) {
            bestArea = area;
            let node: Element = el;
            let nr = r;
            while (node.parentElement && node.parentElement !== wrap) {
              if (nr.width >= 170 || nr.height >= 52) break;
              const parent = node.parentElement;
              if (parent.closest(".studio-sidebar")) break;
              const pr = parent.getBoundingClientRect();
              if (pr.width > wr.width * 0.36 || pr.height > wr.height * 0.32) break;
              if (pr.width * pr.height > nr.width * nr.height * 7) break;
              node = parent;
              nr = pr;
            }
            best = node as HTMLElement;
          }
        }
        return best;
      });
      setCenters(elsRef.current.map((el) => {
        if (!el) return { x: 0, y: 0 };
        const r = el.getBoundingClientRect();
        return {
          x: (r.left + r.width / 2 - wr.left) / wr.width - 0.5,
          y: (r.top + r.height / 2 - wr.top) / wr.height - 0.5,
        };
      }));
      const label = view.charAt(0).toUpperCase() + view.slice(1);
      let navBest: HTMLElement | null = null;
      let navArea = Infinity;
      for (const el of els) {
        if (!el.closest(".studio-sidebar")) continue;
        const text = (el.textContent || "").trim();
        if (!text.includes(label) || text.length > label.length + 14) continue;
        const r = el.getBoundingClientRect();
        if (r.width < 60 || r.height < 18) continue;
        const area = r.width * r.height;
        if (area < navArea) { navArea = area; navBest = el as HTMLElement; }
      }
      navRef.current = navBest;
    };
    const a = setTimeout(find, 250);
    const b = setTimeout(find, 700);
    return () => { clearTimeout(a); clearTimeout(b); };
  }, [view]);

  // Animate the elements themselves, frame driven, done by frame 88.
  // useLayoutEffect: these style writes must land before paint, otherwise a
  // captured frame can still show the previous frame's opacity/transform/boxShadow
  // (useEffect runs post-paint and therefore lags one frame).
  useLayoutEffect(() => {
    const wrap = wrapRef.current;
    if (wrap && frame < 96) {
      const items = Array.from(wrap.querySelectorAll(".studio-main section, .studio-main article, .studio-main li, .studio-main button")).slice(0, 28) as HTMLElement[];
      items.forEach((el, i) => {
        if (elsRef.current.includes(el)) return;
        const delay = 4 + (i % 14) * 2;
        const p = interpolate(frame, [delay, delay + 14], [0, 1], clamp);
        el.style.opacity = String(0.25 + p * 0.75);
        el.style.transform = "translateY(" + (1 - p) * 16 + "px)";
      });
    }
    if (view === "agent" && wrap) {
      const timeline = wrap.querySelector(".agent-timeline") as HTMLElement | null;
      if (timeline) {
        const max = Math.max(0, timeline.scrollHeight - timeline.clientHeight);
        const p = interpolate(frame, [100, 142], [0, 1], clamp);
        timeline.scrollTop = max * p * p * (3 - 2 * p);
        const userCard = wrap.querySelector(".agent-card-user") as HTMLElement | null;
        const log = wrap.querySelector(".agent-float-log") as HTMLElement | null;
        if (userCard && log) {
          const wr = wrap.getBoundingClientRect();
          const ur = userCard.getBoundingClientRect();
          const top = (ur.bottom - wr.top) / 1.08 + timeline.scrollTop + 12;
          log.style.setProperty("top", top + "px", "important");
        }
      }
    }
    if (view === "overview" && wrap) {
      const candidates = Array.from(wrap.querySelectorAll("*")) as HTMLElement[];
      const scroller = candidates
        .filter((el) => (el.textContent || "").includes("Working Tree") && el.scrollHeight > el.clientHeight + 80 && ["auto", "scroll"].includes(getComputedStyle(el).overflowY))
        .sort((a, b) => a.clientHeight - b.clientHeight)[0];
      if (scroller) {
        const max = Math.max(0, scroller.scrollHeight - scroller.clientHeight);
        const p = interpolate(frame, [72, 132], [0, 1], clamp);
        scroller.scrollTop = max * p * p * (3 - 2 * p);
      }
    }
    const nav = navRef.current;
    if (nav) {
      const p = interpolate(frame, [8, 26], [0, 1], clamp);
      nav.style.transformOrigin = "center";
      nav.style.transform = "translateX(" + p * 2 + "px) scale(" + (1 + p * 0.018) + ")";
      nav.style.backgroundColor = "rgba(124,108,255," + p * 0.38 + ")";
      nav.style.boxShadow =
        "0 0 0 1px rgba(201,194,255," + p * 0.8 + ")" +
        ", 0 0 0 4px rgba(124,108,255," + p * 0.26 + ")" +
        ", 0 0 24px rgba(124,108,255," + p * 0.42 + ")" +
        ", 0 10px 26px rgba(0,0,0," + p * 0.35 + ")" +
        ", inset 0 1px 0 rgba(255,255,255," + p * 0.20 + ")";
      nav.style.borderRadius = "14px";
      nav.style.filter = "brightness(" + (1 + p * 0.14) + ") saturate(" + (1 + p * 0.16) + ")";
    }
    const spans = view === "agent" ? [[16, 52], [58, 94]] : anim ? [[20, 66], [76, 122]] : [[16, 50], [54, 88]];
    elsRef.current.forEach((el, i) => {
      if (!el) return;
      const start = spans[i][0];
      const end = spans[i][1];
      const p = interpolate(frame, [start, start + 10, end - 10, end], [0, 1, 1, 0], clamp);
      const lift = interpolate(frame, [start, start + 10, end - 10, end], [0, -4, -4, 0], clamp);
      el.style.transformOrigin = "center";
      el.style.transform = "translateY(" + lift + "px) scale(" + (1 + p * 0.025) + ")";
      const measured = (el as HTMLElement & { __studioHeight?: number }).__studioHeight;
      const height = measured ?? el.offsetHeight;
      (el as HTMLElement & { __studioHeight?: number }).__studioHeight = height;
      el.style.borderRadius = height < 52 ? "999px" : "18px";
      el.style.boxShadow = p > 0.01
        ? "0 0 0 1px rgba(201,194,255," + p * 0.95 + ")" +
          ", 0 0 0 5px rgba(126,226,168," + p * 0.30 + ")" +
          ", 0 0 34px rgba(126,226,168," + p * 0.38 + ")" +
          ", 0 20px 48px rgba(124,108,255," + p * 0.52 + ")" +
          ", inset 0 1px 0 rgba(255,255,255," + p * 0.22 + ")" +
          ", inset 0 0 42px rgba(124,108,255," + p * 0.14 + ")"
        : "";
      el.style.filter = p > 0.01
        ? "brightness(" + (1 + p * 0.13) + ") saturate(" + (1 + p * 0.18) + ")"
        : "";
      el.style.position = "relative";
      el.style.zIndex = p > 0.01 ? "30" : "";
    });
  }, [frame, anim]);

  const fade = interpolate(frame, [0, 6, duration - 6, duration], [0.38, 0, 0, 0.38], clamp);
  const enter = interpolate(frame, [0, 16], [0, 1], clamp);
  const drift = interpolate(frame, [0, 90], [1, 1.01], clamp);
  const tilt = interpolate(frame, [0, 90], [-0.8, 0.4], clamp);
  const sweep = interpolate(frame, [14, 52], [-70, 280], clamp);
  const capIn = interpolate(frame, [6, 18], [0, 1], clamp);
  const exit = interpolate(frame, [duration - 16, duration], [0, 1], clamp);
  const orbX = interpolate(frame, [0, 90], [-5, 3], clamp);
  const glow = 0.36 + Math.sin(frame / 16) * 0.07;
  const heroSpans = view === "agent" ? [[16, 52], [58, 94]] : anim ? [[20, 66], [76, 122]] : [[16, 50], [54, 88]];
  const heroP = heroSpans.map(([s, e]) => interpolate(frame, [s, s + 10, e - 10, e], [0, 1, 1, 0], clamp));
  const tiltY = tilt + (centers[0].x * heroP[0] + centers[1].x * heroP[1]) * 2.6;
  const tiltX = (1 - enter) * 4 - (centers[0].y * heroP[0] + centers[1].y * heroP[1]) * 1.8;
  return (
    <AbsoluteFill style={{
      backgroundColor: "#090918", fontFamily: "Inter, system-ui, sans-serif", overflow: "hidden",
      backgroundImage: "radial-gradient(1100px 640px at 8% 0%, rgba(124,108,255,0.46), transparent 62%), radial-gradient(980px 600px at 96% 104%, rgba(159,216,201,0.28), transparent 62%), radial-gradient(700px 420px at 84% 6%, rgba(255,207,135,0.15), transparent 60%)",
    }}>
      <style>{SKIN}</style>
      <div style={{
        position: "absolute", left: orbX + "%", top: "-24%", width: 780, height: 780, borderRadius: "50%",
        transform: "translateX(" + interpolate(frame, [0, 90], [0, 90], clamp) + "px)",
        background: "radial-gradient(circle, rgba(124,108,255,0.55), transparent 65%)", filter: "blur(48px)",
      }} />
      <div style={{
        position: "absolute", right: "-10%", bottom: "-32%", width: 840, height: 840, borderRadius: "50%",
        transform: "translateX(" + interpolate(frame, [0, 90], [0, -70], clamp) + "px)",
        background: "radial-gradient(circle, rgba(126,226,168,0.34), transparent 65%)", filter: "blur(54px)",
      }} />
      {Array.from({ length: 22 }).map((_, i) => {
        const sx = (i * 173) % 1920;
        const sy = ((i * 271) % 1080) - ((frame * (0.25 + (i % 5) * 0.09)) % 1080);
        const top = sy < -20 ? sy + 1120 : sy;
        const tw = 0.25 + Math.abs(Math.sin(frame / 14 + i * 1.7)) * 0.65;
        return (
          <div key={i} style={{
            position: "absolute", left: sx, top, width: i % 4 === 0 ? 7 : 4, height: i % 4 === 0 ? 7 : 4,
            borderRadius: "50%", opacity: tw, pointerEvents: "none",
            backgroundColor: i % 3 === 0 ? "#7ee2a8" : i % 3 === 1 ? "#c9c2ff" : "#ffcf87",
            boxShadow: "0 0 16px rgba(201,194,255,0.9)",
          }} />
        );
      })}
      <div style={{
        position: "absolute", right: interpolate(frame, [0, 90], [-340, -40], clamp), top: -58,
        fontSize: 300, fontWeight: 850, letterSpacing: -8, lineHeight: 1,
        color: "rgba(201,194,255,0.09)", textTransform: "uppercase", whiteSpace: "nowrap",
        pointerEvents: "none", fontFamily: "Inter, system-ui, sans-serif",
      }}>{view}</div>
      <div style={{
        position: "absolute", left: 220, bottom: -70, width: 1480, height: 190, borderRadius: "50%",
        background: "radial-gradient(ellipse, rgba(124,108,255,0.5), rgba(126,226,168,0.18) 55%, transparent 72%)",
        filter: "blur(34px)", opacity: enter * (1 - exit * 0.4),
        transform: "scaleX(" + interpolate(frame, [0, 90], [0.92, 1.04], clamp) + ")",
        pointerEvents: "none",
      }} />
      <div style={{
        position: "absolute", left: 40, top: 32, width: 1840, height: 1016,
        borderRadius: 24, overflow: "hidden",
        border: "1px solid rgba(201,194,255,0.5)",
        boxShadow: "0 50px 140px rgba(0,0,0,0.72), 0 0 110px rgba(124,108,255," + glow + ")",
        opacity: enter * (1 - exit * 0.25),
        transform: "perspective(1800px) rotateX(" + tiltX + "deg) rotateY(" + tiltY + "deg) translateY(" + (1 - enter) * 48 + exit * 22 + "px) scale(" + (0.968 + enter * 0.032) * drift * (1 - exit * 0.012) + ")",
        backgroundColor: "#12122b",
      }}>
        <div style={{ position: "relative", width: 1840, height: 1016, overflow: "hidden" }}>
          <div ref={wrapRef} style={{
            position: "absolute", left: view === "agent" ? 56 : 0, top: 0, width: 1600, height: 884, overflow: "hidden",
            transform: view === "agent" ? "scale(1.08)" : "scale(1.15)", transformOrigin: "top left",
          }}>
            <ThemeProvider>
              <SessionProvider>
                <EventProvider>
                  <ToastProvider>
                    <ClipboardProvider>
                      <CommandProvider>
                        <AppShell activeView={view as any} onViewChange={() => undefined}>
                          <div className="keep-view is-active">{children}</div>
                        </AppShell>
                      </CommandProvider>
                    </ClipboardProvider>
                  </ToastProvider>
                </EventProvider>
              </SessionProvider>
            </ThemeProvider>
          </div>
          <div style={{
            position: "absolute", top: 3, left: 28, right: 28, height: 5, pointerEvents: "none",
            borderRadius: 999, opacity: 0.92,
            boxShadow: "0 0 18px rgba(126,226,168,0.55), 0 0 42px rgba(124,108,255,0.45)",
            background: "linear-gradient(90deg, transparent " + ((frame * 1.4) % 130 - 18) + "%, rgba(126,226,168,0.55) " + ((frame * 1.4) % 130 - 6) + "%, rgba(201,194,255,0.98) " + ((frame * 1.4) % 130 + 4) + "%, rgba(124,108,255,0.85) " + ((frame * 1.4) % 130 + 16) + "%, transparent " + ((frame * 1.4) % 130 + 34) + "%)",
          }} />
          <div style={{
            position: "absolute", top: "-25%", left: 0, width: "34%", height: "150%",
            transform: "translateX(" + sweep + "%) rotate(18deg)",
            background: "linear-gradient(90deg, transparent, rgba(201,194,255,0.13), transparent)",
            pointerEvents: "none",
          }} />
          <div style={{
            position: "absolute", inset: 0, pointerEvents: "none",
            background: "radial-gradient(120% 92% at 50% 42%, transparent 62%, rgba(9,9,24,0.42) 100%)",
          }} />
        </div>
      </div>
      <div style={{
        position: "absolute", left: 72, bottom: 56, opacity: capIn * (1 - exit),
        transform: "translate(" + interpolate(frame, [0, 90], [0, 14], clamp) + "px, " + ((1 - capIn) * 22 + exit * 16) + "px)",
        display: "flex", alignItems: "center", gap: 18,
        padding: "15px 28px", borderRadius: 999,
        backgroundColor: "rgba(9,9,24,0.92)", border: "1px solid rgba(201,194,255,0.45)",
        boxShadow: "0 18px 52px rgba(124,108,255,0.4)",
      }}>
        <div style={{ fontSize: 22, fontWeight: 850, letterSpacing: 2, color: "#c9c2ff", textTransform: "uppercase" }}>
          {view}
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 7 }}>
          {ORDER.map((name) => (
            <div key={name} style={{
              width: name === view ? 34 : 9, height: 9, borderRadius: 999,
              backgroundColor: name === view ? "#7ee2a8" : "rgba(201,194,255,0.35)",
              boxShadow: name === view ? "0 0 18px rgba(126,226,168,0.8)" : "none",
            }} />
          ))}
        </div>
      </div>
      {anim && view === "run" && <RunCursor />}
      <div style={{
        position: "absolute", right: 72, bottom: 56,
        transform: "translateY(" + (1 - capIn) * 22 + exit * 16 + "px)", opacity: capIn * (1 - exit),
        padding: "15px 32px", borderRadius: 999, whiteSpace: "nowrap",
        backgroundColor: "rgba(9,9,24,0.92)", border: "1px solid rgba(201,194,255,0.55)",
        boxShadow: "0 18px 52px rgba(124,108,255,0.45)",
        fontSize: 28, fontWeight: 800, color: "#f2f0ff",
        display: "flex", alignItems: "center", gap: 16,
      }}>
        <span style={{
          width: 13, height: 13, borderRadius: "50%", backgroundColor: "#7ee2a8", flexShrink: 0,
          opacity: 0.55 + Math.abs(Math.sin(frame / 11)) * 0.45,
          boxShadow: "0 0 22px rgba(126,226,168,0.95)",
        }} />
        <span>{caption}</span>
      </div>
      <div style={{ position: "absolute", inset: 0, backgroundColor: "#7c6cff", opacity: fade, pointerEvents: "none" }} />
    </AbsoluteFill>
  );
};

export const RealRunPage: React.FC = () => (
  <RealPage view="run" duration={240} anim caption="Run: authorize first. Nothing executes without you.">
    <RunView active />
  </RealPage>
);
export const RealAgent: React.FC = () => (
  <RealPage view="agent" duration={180} anim caption="Agent: autopilot block, Run OK, then the appended response.">
    <AgentView onNavigate={() => undefined} />
  </RealPage>
);
export const RealFiles: React.FC = () => (
  <RealPage view="files" caption="Files: tree and editor, open anything in place.">
    <FilesView />
  </RealPage>
);
export const RealSearch: React.FC = () => (
  <RealPage view="search" caption="Search: scoped greps with line receipts.">
    <SearchView />
  </RealPage>
);
export const RealMemory: React.FC = () => (
  <RealPage view="memory" caption="Memory: pinned, visible, editable, exportable.">
    <MemoryView active />
  </RealPage>
);
export const RealTasks: React.FC = () => (
  <RealPage view="tasks" caption="Tasks: todo, doing and done, show done on.">
    <TasksView active />
  </RealPage>
);
export const RealNotes: React.FC = () => (
  <RealPage view="notes" caption="Notes: quick captures beside the work.">
    <NotesView />
  </RealPage>
);
export const RealReviews: React.FC = () => (
  <RealPage view="reviews" caption="Reviews: R2 patched, briefs, findings and files.">
    <ReviewsView />
  </RealPage>
);
export const RealLibrary: React.FC = () => (
  <RealPage view="library" caption="Library: 38 skills, starter kit installed, prompts logged.">
    <LibraryView />
  </RealPage>
);
export const RealHistory: React.FC = () => (
  <RealPage view="history" caption="History: 200 of 217, diff and revert any write.">
    <HistoryView />
  </RealPage>
);
export const RealGit: React.FC = () => (
  <RealPage view="git" caption="Git: main, 59 changes, recent commits and diff.">
    <GitView />
  </RealPage>
);
export const RealPacks: React.FC = () => (
  <RealPage view="packs" caption="Packs: 24 context packs, sized and token-counted.">
    <PacksView />
  </RealPage>
);
export const RealOverview: React.FC = () => (
  <RealPage view="overview" duration={180} anim caption="Overview: tasks, working tree and reviews at a glance.">
    <OverviewView onNavigate={() => undefined} />
  </RealPage>
);
export const RealSettings: React.FC = () => (
  <RealPage view="settings" anim caption="Settings: choose what loads, and how often.">
    <SettingsView active />
  </RealPage>
);
