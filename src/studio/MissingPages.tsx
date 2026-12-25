import React from "react";
import { interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import {
  ACCENT_STRONG, AMBER, Backdrop, CaptionPill, Eyebrow, Header, MONO, MUTED, OK, TEAL, TEXT,
  clamp, fadeEdges,
} from "./kit";

const PAGE = 120;
const CARD_COLORS = [TEAL, ACCENT_STRONG, OK, AMBER];

const PANEL: React.CSSProperties = {
  boxSizing: "border-box",
  overflow: "hidden",
  borderRadius: 24,
  backgroundImage: "linear-gradient(160deg, rgba(32,32,68,0.94), rgba(17,17,42,0.97))",
  border: "1px solid rgba(124,108,255,0.42)",
  boxShadow: "0 30px 80px rgba(0,0,0,0.48), inset 0 1px 0 rgba(255,255,255,0.08)",
};

type Page = {
  section: string;
  title: string;
  sub: string;
  caption: string;
  lines: [string, string][];
  cards: [string, string][];
  chips: string[];
};

const MissingPage: React.FC<{ page: Page }> = ({ page }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const headIn = spring({ frame, fps, config: { damping: 200 } });
  const panelIn = spring({ frame: Math.max(0, frame - 14), fps, config: { damping: 200 } });
  return (
    <Backdrop>
      <Header section={page.section} />
      <div style={{ position: "absolute", left: 140, top: 118, opacity: headIn, transform: `translateY(${(1 - headIn) * 30}px)` }}>
        <Eyebrow>{page.section}</Eyebrow>
        <div style={{ marginTop: 22, fontSize: 68, fontWeight: 800, letterSpacing: -1.5, color: TEXT, whiteSpace: "nowrap" }}>{page.title}</div>
        <div style={{ marginTop: 12, fontSize: 29, color: MUTED, whiteSpace: "nowrap" }}>{page.sub}</div>
      </div>
      <div style={{ ...PANEL, position: "absolute", left: 140, top: 368, width: 760, height: 402, padding: 28, opacity: panelIn, transform: `perspective(1600px) rotateX(${(1 - panelIn) * 6 + 1}deg) rotateY(${4.5 - panelIn * 3}deg) translateY(${(1 - panelIn) * 40}px)` }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <span style={{ width: 13, height: 13, borderRadius: 999, backgroundColor: "#ff9a9a" }} />
          <span style={{ width: 13, height: 13, borderRadius: 999, backgroundColor: AMBER }} />
          <span style={{ width: 13, height: 13, borderRadius: 999, backgroundColor: OK }} />
          <span style={{ marginLeft: 12, fontFamily: MONO, fontSize: 20, fontWeight: 700, letterSpacing: 2, color: MUTED }}>aiscan - terminal</span>
        </div>
        <div style={{ marginTop: 26, display: "flex", flexDirection: "column", gap: 15 }}>
          {page.lines.map(([text, color], i) => (
            <div key={text} style={{ fontFamily: MONO, fontSize: 22, lineHeight: 1.25, color, whiteSpace: "nowrap", overflow: "hidden", opacity: interpolate(frame, [30 + i * 9, 40 + i * 9], [0, 1], clamp) }}>
              {text}
            </div>
          ))}
        </div>
      </div>
      <div style={{ position: "absolute", left: 940, top: 368, width: 840, display: "flex", flexDirection: "column", gap: 14 }}>
        {page.cards.map(([key, val], i) => {
          const enter = spring({ frame: Math.max(0, frame - 36 - i * 11), fps, config: { damping: 200 } });
          const color = CARD_COLORS[i % CARD_COLORS.length];
          return (
            <div key={key} style={{ ...PANEL, height: 88, padding: "16px 26px", borderLeft: `6px solid ${color}`, opacity: enter, transform: `perspective(1200px) rotateX(${(1 - enter) * 8}deg) rotateY(${-3.5 + enter * 2.2}deg) translateX(${(1 - enter) * 38}px)` }}>
              <div style={{ fontFamily: MONO, fontSize: 25, fontWeight: 700, color, whiteSpace: "nowrap", overflow: "hidden" }}>{key}</div>
              <div style={{ marginTop: 4, fontSize: 22, color: MUTED, whiteSpace: "nowrap", overflow: "hidden" }}>{val}</div>
            </div>
          );
        })}
      </div>
      <div style={{ position: "absolute", left: 140, right: 140, top: 800, display: "flex", justifyContent: "center", gap: 12 }}>
        {page.chips.map((chip, i) => (
          <span key={chip} style={{ padding: "8px 22px", borderRadius: 999, border: "1px solid rgba(159,216,201,0.45)", backgroundColor: "rgba(159,216,201,0.10)", color: TEAL, fontSize: 20, fontWeight: 650, whiteSpace: "nowrap", opacity: interpolate(frame, [86 + i * 6, 96 + i * 6], [0, 1], clamp) }}>
            {chip}
          </span>
        ))}
      </div>
      <CaptionPill text={page.caption} delay={14} />
      <div style={{ position: "absolute", inset: 0, backgroundColor: "#000", opacity: fadeEdges(frame, PAGE), pointerEvents: "none" }} />
    </Backdrop>
  );
};

const INSTALL: Page = {
  section: "INSTALL + CLI",
  title: "One command. Zero pip deps.",
  sub: "Standalone aiscan.pyz, SHA-256 verified, Python 3.10+.",
  caption: "Install: one curl, zero required pip dependencies.",
  lines: [
    ["$ curl -fsSL github.com/omarsmart/aiscan", TEXT],
    ["    .../releases/latest/download/install.sh | sh", MUTED],
    ["OK  aiscan.pyz -> ~/.local/share/aiscan/", OK],
    ["$ aiscan init     # starter kit, never overwrites", TEXT],
    ["$ aiscan ui       # Studio in your browser", TEXT],
    ["$ aiscan doctor   # python, PATH, Gate 1, LSP", TEXT],
  ],
  cards: [
    ["aiscan", "build the pack, auto-find the project root"],
    ["aiscan automation", "headless Agent loop, keys outside the repo"],
    ["aiscan update", "self-update from releases, checksum verified"],
    ["aiscan version", "aiscan 1.6.5, printed and done"],
  ],
  chips: ["no sudo, home dir only", "Termux ready", "from source: python -m aiscan"],
};

const DIRECTIVES: Page = {
  section: "THE .AISCAN FILE",
  title: "One file drives everything.",
  sub: "Scope, memory, tasks, patches, shell, git, reviews.",
  caption: "Directives: one .aiscan file, every verb accounted.",
  lines: [
    ["src/app.py:10-80        exact slice", TEAL],
    ['grep -rn "verifyToken" src', TEXT],
    ["mem add [decision] [auth] [imp:5] ...", TEXT],
    ["task doing T9", TEXT],
    ["patch src/auth.ts -- reject non-Bearer", AMBER],
    ["shell --every npm test", TEXT],
  ],
  cards: [
    ["plan", "halts writes until you approve"],
    ["skill load", "pull a skill into the pack"],
    ["always add", "pin files, every N packs"],
    ["review claim", "closed-loop reviewer and fixer"],
  ],
  chips: ["file, append, overwrite", "amend fixes one directive", "confirm key gates writes"],
};

const LSP: Page = {
  section: "LSP BRIDGE",
  title: "Symbols, not string guessing.",
  sub: "Real language servers, auto-detected on PATH.",
  caption: "LSP: symbol, refs, callers, rename, diagnostics.",
  lines: [
    ["symbol src/auth.ts::verifyToken", TEAL],
    ["refs src/auth.ts::verifyToken", TEXT],
    ["callers src/auth.ts::verifyToken", TEXT],
    ["rename src/auth.ts::verifyToken -- checkToken", AMBER],
    ["diagnostics src/auth.ts", TEXT],
    ["@@@AISCAN:SYMBOL@@@  whole-symbol patch", OK],
  ],
  cards: [
    ["symbol", "jump to definition plus signature"],
    ["refs + callers", "full blast radius before a refactor"],
    ["rename", "atomic, multi-file, backed up"],
    ["diagnostics", "type errors on current disk state"],
  ],
  chips: ["pyright, typescript, gopls", "intelephense, pylsp", "grep stays for strings"],
};

const PROFILES: Page = {
  section: "PROFILES",
  title: "Many brains. One project.",
  sub: "Isolated memory, tasks, rules and keys per profile.",
  caption: "Profiles: many brains, one project, no cross-talk.",
  lines: [
    ["ai/profiles/main/        .aiscan, memories/", TEAL],
    ["ai/profiles/mobile-dev/  tasks, reviews, notes", TEXT],
    ["ai/profiles/client-demo/ rules, specs, prompts", TEXT],
    ["$ aiscan --profile mobile-dev", AMBER],
    ["$ aiscan --profile-clone main refactor", TEXT],
    ["  fresh confirm key in the clone", OK],
  ],
  cards: [
    ["main", "default brain, auto-scaffolded"],
    ["rules + specs", "shared general, per-profile overrides"],
    ["clone", "copy a brain, never its key"],
    ["remove", "backed up, refuses active or last"],
  ],
  chips: ["ai/skills shared", "global notes shared", "flag, then active, then main"],
};

const TOKEN: Page = {
  section: "TOKEN TRACKING",
  title: "Never hit the wall blind.",
  sub: "Cumulative pack + .aiscan + assumed reply tokens.",
  caption: "Tokens: cumulative, counted in every pack header.",
  lines: [
    ["# Token session: ~256,239 / 1,000,000 (26%)", TEAL],
    ["  OK - this run ~4,326 - run 43", OK],
    ["$ aiscan --token-status", TEXT],
    ["$ aiscan --token-provider gemini", TEXT],
    ["$ aiscan --token-reset   # fresh chat", AMBER],
    ["  limit, warn % and multiplier kept", MUTED],
  ],
  cards: [
    ["OK", "under your warn threshold"],
    ["CAUTION", "breakdown printed in the header"],
    ["DANGER 85%+", "narrow scope, lean mode"],
    ["OVER WINDOW", "reset and new chat in seconds"],
  ],
  chips: ["claude 200k", "gemini 1M, gpt5 400k", "advisory only, never blocks"],
};

const PROJECT_MODES: Page = {
  section: "PROJECT MODES",
  title: "Start. Continue. Review. Fix.",
  sub: "Structured briefs that wait for your GO.",
  caption: "Project modes: start, continue, review, fixer.",
  lines: [
    ["$ aiscan --project start", TEAL],
    ["  interview, plan milestones, wait for GO", MUTED],
    ["$ aiscan --project continue", TEXT],
    ["  handover + memories + git, wait for GO", MUTED],
    ["$ aiscan --project review", AMBER],
    ["$ aiscan --project fixer", OK],
  ],
  cards: [
    ["start", "brand-new project onboarding"],
    ["continue", "resume in a fresh chat, sharp"],
    ["review", "reviewer brief, findings workflow"],
    ["fixer", "fixer brief, resolve or waive"],
  ],
  chips: ["top 30 memories, 10 with bodies", "custom text preserved", "same briefs in Reviews tab"],
};

const REMOTE: Page = {
  section: "OFFLINE REMOTE",
  title: "Studio on your phone. Offline.",
  sub: "Same Wi-Fi or hotspot. Zero internet required.",
  caption: "Remote: QR-paired Studio, 100% offline on LAN.",
  lines: [
    ["$ aiscan ui --allow-remote", TEAL],
    ["  binds 0.0.0.0, discovers LAN offline", MUTED],
    ["  http://<lan-ip>:8765/?t=<token>", TEXT],
    ["  [ QR code printed in terminal ]", AMBER],
    ["  scan, cookie set, clean URL", OK],
    ["  token + Host + Origin checked", MUTED],
  ],
  cards: [
    ["QR pairing", "scan from the terminal, done"],
    ["127.0.0.1 only", "default, until you opt in"],
    ["mobile nav", "Run, Agent, Files, Memory, More"],
    ["Ctrl/Cmd+K", "command palette, g-key chords"],
  ],
  chips: ["secrets never served", "protected files locked", "SameSite=Lax cookie auth"],
};

const EXPORT_PAGE: Page = {
  section: "EXPORT + SESSIONS",
  title: "Packs you can keep.",
  sub: "HTML viewer, JSON packs, zips and session history.",
  caption: "Export: HTML, JSON, zip and session history.",
  lines: [
    ["$ aiscan --export-html", TEAL],
    ["  ai_context_<ts>.html, offline, searchable", MUTED],
    ["$ aiscan --format json", TEXT],
    ["  sections + files as line arrays", MUTED],
    ["$ aiscan --zip", AMBER],
    ["  this run outputs, one archive", OK],
  ],
  cards: [
    ["HTML export", "TOC, search, copy per section"],
    ["JSON pack", "chunked, machine-readable"],
    ["Sessions", "label + note, tokens + git logged"],
    ["Manifest", "every chunk, sized and counted"],
  ],
  chips: ["light + dark themes", "font size + wrap toggles", "MANIFEST.txt included"],
};

export const InstallCliScene: React.FC = () => <MissingPage page={INSTALL} />;
export const DirectivesScene: React.FC = () => <MissingPage page={DIRECTIVES} />;
export const LspScene: React.FC = () => <MissingPage page={LSP} />;
export const ProfilesScene: React.FC = () => <MissingPage page={PROFILES} />;
export const TokenScene: React.FC = () => <MissingPage page={TOKEN} />;
export const ProjectModesScene: React.FC = () => <MissingPage page={PROJECT_MODES} />;
export const RemoteScene: React.FC = () => <MissingPage page={REMOTE} />;
export const ExportScene: React.FC = () => <MissingPage page={EXPORT_PAGE} />;
