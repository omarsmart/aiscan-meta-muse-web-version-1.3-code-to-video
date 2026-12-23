import React from "react";
import { font, mono, t } from "./tokens";

const NAV: ReadonlyArray<{ label: string; icon: string }> = [
  { label: "Run", icon: "▷" },
  { label: "Agent", icon: "◎" },
  { label: "Files", icon: "▤" },
  { label: "Search", icon: "⌕" },
  { label: "Memory", icon: "◍" },
  { label: "Tasks", icon: "☑" },
  { label: "Notes", icon: "✎" },
  { label: "Reviews", icon: "⛨" },
  { label: "Library", icon: "▦" },
  { label: "History", icon: "↺" },
  { label: "Git", icon: "⑂" },
  { label: "Packs", icon: "⬡" },
  { label: "Overview", icon: "⊞" },
  { label: "Settings", icon: "⚙" },
];

const Pill: React.FC<{ active?: boolean; children: React.ReactNode }> = ({
  active,
  children,
}) => (
  <div
    style={{
      padding: "8px 18px",
      borderRadius: 999,
      backgroundColor: active ? t.activeNav : t.pill,
      color: active ? t.text : t.muted,
      fontSize: 19,
      fontWeight: active ? 700 : 500,
      whiteSpace: "nowrap",
    }}
  >
    {children}
  </div>
);

export const StudioShell: React.FC<{
  active: string;
  workspace: string;
  statusLeft: string;
  children: React.ReactNode;
}> = ({ active, workspace, statusLeft, children }) => {
  return (
    <div
      style={{
        flex: 1,
        display: "flex",
        minHeight: 0,
        fontFamily: font,
        color: t.text,
      }}
    >
      <div
        style={{
          width: 300,
          flexShrink: 0,
          backgroundColor: t.sidebar,
          borderRight: `1px solid ${t.borderSoft}`,
          display: "flex",
          flexDirection: "column",
          padding: "26px 18px 20px",
          boxSizing: "border-box",
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 14,
            padding: "0 10px 26px",
          }}
        >
          <div
            style={{
              width: 42,
              height: 42,
              borderRadius: 11,
              background: `linear-gradient(135deg, ${t.accentBright}, ${t.accent})`,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontSize: 24,
              fontWeight: 800,
              color: "#ffffff",
              flexShrink: 0,
            }}
          >
            A
          </div>
          <div style={{ fontSize: 25, fontWeight: 700, whiteSpace: "nowrap" }}>
            AiScan Studio
          </div>
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
          {NAV.map((item) => {
            const isActive = item.label === active;
            return (
              <div
                key={item.label}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 16,
                  padding: "11px 16px",
                  borderRadius: 12,
                  backgroundColor: isActive ? t.activeNav : "transparent",
                  color: isActive ? t.text : t.muted,
                  fontSize: 22,
                  fontWeight: isActive ? 700 : 500,
                }}
              >
                <span
                  style={{
                    width: 26,
                    textAlign: "center",
                    fontSize: 21,
                    color: isActive ? t.accentBright : t.faint,
                    flexShrink: 0,
                  }}
                >
                  {item.icon}
                </span>
                {item.label}
              </div>
            );
          })}
        </div>
        <div style={{ flex: 1 }} />
        <div style={{ padding: "10px 16px", color: t.muted, fontSize: 21 }}>
          Customize
        </div>
        <div style={{ padding: "6px 16px", color: t.muted, fontSize: 21 }}>
          {"<< Collapse"}
        </div>
      </div>
      <div
        style={{
          flex: 1,
          minWidth: 0,
          display: "flex",
          flexDirection: "column",
          backgroundColor: t.window,
        }}
      >
        <div
          style={{
            height: 72,
            flexShrink: 0,
            display: "flex",
            alignItems: "center",
            gap: 22,
            padding: "0 32px",
            borderBottom: `1px solid ${t.borderSoft}`,
            boxSizing: "border-box",
          }}
        >
          <div
            style={{
              color: t.accentBright,
              fontSize: 19,
              fontWeight: 800,
              letterSpacing: 3,
            }}
          >
            WORKSPACE
          </div>
          <div style={{ fontSize: 22, fontWeight: 700 }}>{active}</div>
          <div style={{ flex: 1 }} />
          <Pill>{workspace}</Pill>
          <Pill active>main</Pill>
          <Pill>
            LSP <span style={{ color: t.green }}>●</span>
          </Pill>
          <Pill>Ctrl+K</Pill>
        </div>
        <div
          style={{
            flex: 1,
            minHeight: 0,
            display: "flex",
            flexDirection: "column",
            padding: "26px 32px 22px",
            boxSizing: "border-box",
          }}
        >
          {children}
        </div>
        <div
          style={{
            height: 40,
            flexShrink: 0,
            display: "flex",
            alignItems: "center",
            padding: "0 32px",
            borderTop: `1px solid ${t.borderSoft}`,
            fontFamily: mono,
            fontSize: 17,
            color: t.faint,
            boxSizing: "border-box",
          }}
        >
          <div style={{ whiteSpace: "nowrap", overflow: "hidden" }}>
            {statusLeft}
          </div>
          <div style={{ flex: 1 }} />
          <div style={{ color: t.green, whiteSpace: "nowrap" }}>● live</div>
        </div>
      </div>
    </div>
  );
};
