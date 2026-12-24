import React from "react";
import { AbsoluteFill, interpolate, useCurrentFrame } from "remotion";
import { Icon, IconName } from "./icons";
import { font, mono, t } from "./tokens";

const panel = "#101024";
const panel2 = "#15152e";
const border = "rgba(255,255,255,0.09)";

const Reveal: React.FC<{
  delay: number;
  children: React.ReactNode;
  style?: React.CSSProperties;
}> = ({ delay, children, style }) => {
  const frame = useCurrentFrame();
  const opacity = interpolate(frame, [delay, delay + 16], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  const y = interpolate(frame, [delay, delay + 16], [14, 0], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  return (
    <div style={{ opacity, translate: `0px ${y}px`, ...style }}>
      {children}
    </div>
  );
};

const Pill: React.FC<{ children: React.ReactNode; accent?: boolean }> = ({
  children,
  accent,
}) => (
  <div
    style={{
      padding: "7px 16px",
      borderRadius: 999,
      border: `1px solid ${accent ? "rgba(124,108,255,0.65)" : border}`,
      backgroundColor: accent ? "rgba(124,108,255,0.18)" : panel2,
      color: accent ? t.accentBright : t.muted,
      fontSize: 17,
      fontWeight: 600,
      whiteSpace: "nowrap",
      display: "flex",
      alignItems: "center",
      gap: 8,
    }}
  >
    {children}
  </div>
);

const IconBtn: React.FC<{ name: IconName; active?: boolean }> = ({
  name,
  active,
}) => (
  <div
    style={{
      width: 46,
      height: 46,
      borderRadius: 13,
      border: `1px solid ${active ? "rgba(124,108,255,0.65)" : border}`,
      backgroundColor: active ? "rgba(124,108,255,0.2)" : panel2,
      color: active ? t.accentBright : t.muted,
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
    }}
  >
    <Icon name={name} size={22} />
  </div>
);

const Checkbox: React.FC = () => (
  <span
    style={{
      width: 22,
      height: 22,
      borderRadius: 6,
      backgroundColor: t.accent,
      color: "#fff",
      display: "inline-flex",
      alignItems: "center",
      justifyContent: "center",
      flexShrink: 0,
    }}
  >
    <Icon name="check" size={15} strokeWidth={3} />
  </span>
);

const nav: Array<[IconName, string]> = [
  ["play", "Run"],
  ["bot", "Agent"],
  ["folder", "Files"],
  ["search", "Search"],
  ["database", "Memory"],
  ["check-square", "Tasks"],
  ["file-text", "Notes"],
  ["shield", "Reviews"],
  ["book", "Library"],
  ["history", "History"],
  ["git-branch", "Git"],
  ["package", "Packs"],
  ["grid", "Overview"],
  ["settings", "Settings"],
];

const editorLines: Array<[string, string]> = [
  ["--no-tree", t.muted],
  ["--shell-timeout 600", t.muted],
  ["overwrite src/studio/Intro.tsx <<INTROEOF", "#c9c2ff"],
  ['import { useThree } from "@react-three/fiber";', "#9fd8c9"],
  ['import { Video } from "@remotion/media";', "#9fd8c9"],
  ['import { ThreeCanvas } from "@remotion/three";', "#9fd8c9"],
  [
    'import React, { useCallback, useEffect, useMemo, useState } from "react";',
    "#9fd8c9",
  ],
  ["import {", "#e8e8f4"],
  ["  AbsoluteFill,", "#e8e8f4"],
  ["  interpolate,", "#e8e8f4"],
  ["  spring,", "#e8e8f4"],
];

const directives = [
  ["#1", "overwrite src/studio/Intro.tsx"],
  ["#2", "overwrite src/studio/Outro.tsx"],
  ["#3", "mem add [gotcha] [remotion,r3f,video]"],
  ["#4", "shell --every grep, render, typecheck, commit"],
];

const logLines: Array<[string, string]> = [
  ["$ run #13   [authorized]", "#7ee2a8"],
  ["  ✓ Gate 1 syntax: validated src/studio/Intro.tsx (tsx)", "#7ee2a8"],
  ["  ✓ Gate 1 syntax: validated src/studio/Outro.tsx (tsx)", "#7ee2a8"],
  ["Processing 2 file directive(s)…", "#c9c9dc"],
  ["  [OK  ] overwrite: src/studio/Intro.tsx (8434 chars, backed up)", "#c9c9dc"],
  ["  [OK  ] overwrite: src/studio/Outro.tsx (5022 chars, backed up)", "#c9c9dc"],
  ["Processing 1 shell directive(s)…", "#c9c9dc"],
  ["INTRO_OK   OUTRO_OK   TSC_OK", "#7ee2a8"],
];

export const RunPage: React.FC = () => {
  const frame = useCurrentFrame();
  const runGlow = interpolate(frame, [52, 68, 86], [0, 1, 0.35], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  const captionIn = interpolate(frame, [178, 198], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  return (
    <AbsoluteFill
      style={{ backgroundColor: t.bg, fontFamily: font, overflow: "hidden" }}
    >
      <div
        style={{
          position: "absolute",
          left: 0,
          top: 0,
          bottom: 0,
          width: 300,
          boxSizing: "border-box",
          backgroundColor: "#0b0b1d",
          borderRight: `1px solid ${border}`,
          padding: "24px 18px",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 14, marginBottom: 34 }}>
          <div
            style={{
              width: 42,
              height: 42,
              borderRadius: 11,
              background: `linear-gradient(135deg, ${t.accentBright}, ${t.accent})`,
              color: "#fff",
              fontSize: 24,
              fontWeight: 800,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            A
          </div>
          <div style={{ color: t.text, fontSize: 24, fontWeight: 750 }}>
            AiScan Studio
          </div>
        </div>
        {nav.map(([icon, label]) => (
          <div
            key={label}
            style={{
              display: "flex",
              alignItems: "center",
              gap: 16,
              height: 46,
              padding: "0 16px",
              borderRadius: 12,
              marginBottom: 4,
              backgroundColor:
                label === "Run" ? "rgba(124,108,255,0.28)" : "transparent",
              color: label === "Run" ? "#fff" : t.muted,
              fontSize: 21,
              fontWeight: label === "Run" ? 700 : 550,
            }}
          >
            <Icon name={icon} size={22} />
            {label}
          </div>
        ))}
        <div style={{ position: "absolute", left: 34, bottom: 82, color: t.faint, fontSize: 19 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 14, height: 38 }}>
            <Icon name="sliders" size={20} /> Customize
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 14, height: 38 }}>
            <Icon name="chevrons-left" size={20} /> Collapse
          </div>
        </div>
        <div style={{ position: "absolute", left: 18, bottom: 44, color: t.faint, fontSize: 15, fontFamily: mono }}>
          ui BurlPoAs
        </div>
      </div>

      <div style={{ position: "absolute", left: 300, right: 0, top: 0, bottom: 36, padding: "0 28px", boxSizing: "border-box" }}>
        <div style={{ height: 72, display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <div style={{ display: "flex", gap: 18, alignItems: "baseline" }}>
            <span style={{ color: t.accentBright, fontSize: 19, fontWeight: 800, letterSpacing: 3 }}>
              WORKSPACE
            </span>
            <span style={{ color: t.text, fontSize: 25, fontWeight: 750 }}>Run</span>
          </div>
          <div style={{ display: "flex", gap: 12 }}>
            <Pill>video-studio</Pill>
            <Pill accent>main</Pill>
            <Pill>
              LSP
              <span style={{ width: 9, height: 9, borderRadius: 999, backgroundColor: "#7ee2a8" }} />
            </Pill>
            <Pill>
              <Icon name="keyboard" size={18} /> Ctrl+K
            </Pill>
          </div>
        </div>

        <div
          style={{
            height: 62,
            borderRadius: 16,
            border: `1px solid ${border}`,
            backgroundColor: panel,
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            padding: "0 14px",
            boxSizing: "border-box",
          }}
        >
          <div style={{ display: "flex", gap: 10 }}>
            <IconBtn name="file-text" />
            <IconBtn name="clipboard" />
            <IconBtn name="history" />
            <IconBtn name="sparkles" />
            <IconBtn name="refresh" />
            <IconBtn name="terminal" />
            <IconBtn name="package" />
          </div>
          <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
            <IconBtn name="keyboard" />
            <IconBtn name="list" active />
            <Pill>
              <span style={{ width: 9, height: 9, borderRadius: 999, backgroundColor: t.faint }} />
              idle
            </Pill>
          </div>
        </div>

        <div style={{ display: "flex", gap: 18, marginTop: 14, height: 424 }}>
          <div
            style={{
              flex: 1,
              minWidth: 0,
              borderRadius: 16,
              border: `1px solid ${border}`,
              backgroundColor: "#0d0d20",
              padding: "18px 0",
              boxSizing: "border-box",
              overflow: "hidden",
              fontFamily: mono,
            }}
          >
            {editorLines.map(([text, color], i) => (
              <Reveal key={i} delay={8 + i * 5}>
                <div style={{ display: "flex", height: 34, alignItems: "center" }}>
                  <div style={{ width: 58, textAlign: "right", paddingRight: 18, color: t.faint, fontSize: 17, boxSizing: "border-box" }}>
                    {i + 1}
                  </div>
                  <div
                    style={{
                      color,
                      fontSize: 20,
                      whiteSpace: "nowrap",
                      overflow: "hidden",
                      textOverflow: "ellipsis",
                    }}
                  >
                    {text}
                  </div>
                </div>
              </Reveal>
            ))}
          </div>

          <div
            style={{
              width: 432,
              flexShrink: 0,
              borderRadius: 16,
              border: `1px solid ${border}`,
              backgroundColor: panel,
              padding: 20,
              boxSizing: "border-box",
              overflow: "hidden",
            }}
          >
            <div style={{ display: "flex", flexWrap: "wrap", gap: 10 }}>
              <Pill accent>4 directive(s)</Pill>
              <Pill>2 files</Pill>
              <Pill>1 shell</Pill>
              <Pill>1 mem</Pill>
            </div>
            <div
              style={{
                marginTop: 16,
                display: "inline-block",
                padding: "7px 16px",
                borderRadius: 999,
                border: "1px solid rgba(255,190,80,0.55)",
                backgroundColor: "rgba(255,170,40,0.13)",
                color: "#ffcf87",
                fontSize: 17,
                fontWeight: 650,
              }}
            >
              needs confirm key
            </div>
            <div style={{ marginTop: 24, display: "flex", flexDirection: "column", gap: 22 }}>
              {directives.map(([id, text], i) => (
                <Reveal key={id} delay={30 + i * 10}>
                  <div style={{ display: "flex", gap: 14, alignItems: "center" }}>
                    <span style={{ color: t.accentBright, fontFamily: mono, fontSize: 19, fontWeight: 700 }}>
                      {id}
                    </span>
                    <span
                      style={{
                        flex: 1,
                        minWidth: 0,
                        color: t.text,
                        fontFamily: mono,
                        fontSize: 18,
                        lineHeight: 1.35,
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                        whiteSpace: "nowrap",
                      }}
                    >
                      {text}
                    </span>
                    <span style={{ color: "#7ee2a8", opacity: frame > 132 + i * 12 ? 1 : 0 }}>
                      <Icon name="check" size={20} strokeWidth={2.6} />
                    </span>
                  </div>
                </Reveal>
              ))}
            </div>
          </div>
        </div>

        <div
          style={{
            marginTop: 16,
            height: 238,
            borderRadius: 16,
            border: `1px solid ${border}`,
            backgroundColor: "#090918",
            padding: "16px 22px",
            boxSizing: "border-box",
            overflow: "hidden",
          }}
        >
          <div style={{ display: "flex", gap: 14, alignItems: "center", marginBottom: 12 }}>
            <span style={{ color: t.text, fontSize: 20, fontWeight: 750 }}>Log</span>
            <Pill>Idle</Pill>
          </div>
          <div style={{ fontFamily: mono, fontSize: 19, lineHeight: 1.5 }}>
            {logLines.map(([text, color], i) => (
              <Reveal key={i} delay={76 + i * 11}>
                <div
                  style={{
                    color,
                    whiteSpace: "nowrap",
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                  }}
                >
                  {text}
                </div>
              </Reveal>
            ))}
          </div>
        </div>

        <div
          style={{
            marginTop: 16,
            height: 142,
            borderRadius: 16,
            border: `1px solid ${border}`,
            backgroundColor: panel,
            padding: "16px 20px",
            boxSizing: "border-box",
            overflow: "hidden",
          }}
        >
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <div style={{ display: "flex", gap: 18, alignItems: "center" }}>
              <Pill>
                <Icon name="plus" size={17} /> Add context
              </Pill>
              <span style={{ color: t.faint, fontSize: 17 }}>No one-time context staged</span>
            </div>
            <div style={{ display: "flex", gap: 14, alignItems: "center" }}>
              <span style={{ color: t.muted, fontSize: 17, display: "flex", gap: 9, alignItems: "center" }}>
                <Checkbox /> Auto-clear
              </span>
              <Pill>Cadence…</Pill>
            </div>
          </div>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: 16 }}>
            <div style={{ display: "flex", gap: 12, alignItems: "center" }}>
              <div
                style={{
                  padding: "13px 32px",
                  borderRadius: 13,
                  background: `linear-gradient(135deg, ${t.accentBright}, ${t.accent})`,
                  color: "#fff",
                  fontSize: 21,
                  fontWeight: 800,
                  display: "flex",
                  alignItems: "center",
                  gap: 10,
                  boxShadow: `0 0 ${Math.round(42 * runGlow)}px rgba(124,108,255,${0.75 * runGlow})`,
                }}
              >
                <Icon name="play" size={20} strokeWidth={2.4} /> Run
              </div>
              <IconBtn name="bot" />
              <IconBtn name="flask" />
              <IconBtn name="clipboard" />
              <IconBtn name="trash" />
              <span style={{ color: t.muted, fontSize: 18, marginLeft: 8, display: "flex", gap: 9, alignItems: "center" }}>
                <Checkbox /> Authorize this run
              </span>
              <Pill>
                Cap: No cap <Icon name="chevron-down" size={16} />
              </Pill>
            </div>
            <div style={{ color: t.faint, fontFamily: mono, fontSize: 16, textAlign: "right", lineHeight: 1.45 }}>
              2026-12-24 00:48:56
              <br />
              9.3 KB · ~2,375 tok
            </div>
          </div>
        </div>
      </div>

      <div
        style={{
          position: "absolute",
          left: 0,
          right: 0,
          bottom: 0,
          height: 36,
          borderTop: `1px solid ${border}`,
          backgroundColor: "#0b0b1d",
          color: t.faint,
          fontFamily: mono,
          fontSize: 15,
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          padding: "0 22px 0 330px",
          boxSizing: "border-box",
        }}
      >
        <span>Run&nbsp;&nbsp;profile main&nbsp;&nbsp;vstudio-1&nbsp;&nbsp;ui BurlPoAs&nbsp;&nbsp;LSP off</span>
        <span style={{ color: "#7ee2a8", display: "flex", alignItems: "center", gap: 8 }}>
          <span style={{ width: 9, height: 9, borderRadius: 999, backgroundColor: "#7ee2a8" }} />
          live
        </span>
      </div>

      <div
        style={{
          position: "absolute",
          left: "50%",
          bottom: 52,
          translate: "-50% 0px",
          opacity: captionIn,
          padding: "14px 30px",
          borderRadius: 999,
          border: `1px solid ${border}`,
          backgroundColor: "rgba(5,5,18,0.88)",
          color: "#fff",
          fontSize: 25,
          fontWeight: 700,
          whiteSpace: "nowrap",
        }}
      >
        Paste one block. Gate 1 validates before anything touches disk.
      </div>
    </AbsoluteFill>
  );
};
