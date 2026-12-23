import React from "react";
import { AbsoluteFill, interpolate, spring, useCurrentFrame } from "remotion";
import { StudioShell } from "./StudioShell";
import { font, mono, t } from "./tokens";

type MoveIcon = "left" | "right" | "redo";

type Task = {
  id: string;
  pri: string;
  title: string;
  body: string;
  tags: string[];
  move: MoveIcon;
};

type Column = {
  title: string;
  dot: string;
  count: number;
  tasks: Task[];
};

const COLUMNS: Column[] = [
  {
    title: "In progress",
    dot: t.accentBright,
    count: 1,
    tasks: [
      {
        id: "T2",
        pri: "p1",
        title: "Studio shell and Tasks page",
        body: "Port design tokens, sidebar shell, task cards with CSS line-clamp. Tasks is the overflow test page.",
        tags: ["#video", "#remotion", "#pages"],
        move: "left",
      },
    ],
  },
  {
    title: "To do",
    dot: t.accentBright,
    count: 3,
    tasks: [
      {
        id: "T3",
        pri: "p2",
        title: "3D intro and outro",
        body: "Floating phone and tablet, AiScan title, Muse Spark 1.3 web-version credit, agentic mode.",
        tags: ["#video", "#remotion", "#3d"],
        move: "right",
      },
      {
        id: "T4",
        pri: "p2",
        title:
          "Remaining Studio pages: Notes, Reviews, Library, Agent, Files, Search, Memory and Bridge in sidebar order",
        body: "Build every remaining page scene one at a time, verify each still for overflow before moving on, keep headings, previews and body text clamped inside their cards at all times.",
        tags: ["#video", "#remotion", "#pages"],
        move: "right",
      },
    ],
  },
  {
    title: "Done",
    dot: t.green,
    count: 1,
    tasks: [
      {
        id: "T1",
        pri: "p1",
        title: "Verify template renders",
        body: "WebGL context fixed with the angle-egl backend. 3D phone frame rendered and verified.",
        tags: ["#video", "#remotion", "#webgl"],
        move: "redo",
      },
    ],
  },
];

const clamp = (lines: number): React.CSSProperties => ({
  display: "-webkit-box",
  WebkitLineClamp: lines,
  WebkitBoxOrient: "vertical",
  overflow: "hidden",
});

const Icon: React.FC<{ name: MoveIcon | "check" | "pencil" | "trash" }> = ({
  name,
}) => {
  const paths: Record<string, React.ReactNode> = {
    left: <polyline points="14 6 8 12 14 18" />,
    right: <polyline points="10 6 16 12 10 18" />,
    redo: (
      <>
        <path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
        <polyline points="3 3 3 8 8 8" />
      </>
    ),
    check: <polyline points="4 12.5 9.5 18 20 6.5" />,
    pencil: (
      <>
        <path d="M12 20h9" />
        <path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z" />
      </>
    ),
    trash: (
      <>
        <path d="M3 6h18" />
        <path d="M8 6V4h8v2" />
        <path d="M6 6l1 14h10l1-14" />
        <path d="M10 11v6" />
        <path d="M14 11v6" />
      </>
    ),
  };
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {paths[name]}
    </svg>
  );
};

const IconBtn: React.FC<{
  name: MoveIcon | "check" | "pencil" | "trash";
}> = ({ name }) => (
  <div
    style={{
      width: 38,
      height: 38,
      borderRadius: 10,
      border: `1px solid ${t.border}`,
      backgroundColor: t.panel,
      color: t.muted,
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      flexShrink: 0,
    }}
  >
    <Icon name={name} />
  </div>
);

const TaskCard: React.FC<{ task: Task; delay: number }> = ({ task, delay }) => {
  const frame = useCurrentFrame();
  const opacity = interpolate(frame, [delay, delay + 18], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  const y = interpolate(frame, [delay, delay + 18], [26, 0], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  return (
    <div
      style={{
        opacity,
        translate: `0px ${y}px`,
        backgroundColor: t.card,
        border: `1px solid ${t.cardBorder}`,
        borderRadius: 18,
        padding: 20,
        boxSizing: "border-box",
        display: "flex",
        flexDirection: "column",
        gap: 10,
        minWidth: 0,
      }}
    >
      <div style={{ display: "flex", gap: 10 }}>
        <div
          style={{
            padding: "4px 14px",
            borderRadius: 999,
            backgroundColor: t.accentSoft,
            color: t.accentBright,
            fontFamily: mono,
            fontSize: 17,
            fontWeight: 700,
          }}
        >
          {task.id}
        </div>
        <div
          style={{
            padding: "4px 14px",
            borderRadius: 999,
            backgroundColor: t.pill,
            color: t.muted,
            fontFamily: mono,
            fontSize: 17,
          }}
        >
          {task.pri}
        </div>
      </div>
      <div
        style={{
          ...clamp(2),
          fontSize: 25,
          fontWeight: 700,
          lineHeight: 1.25,
          color: t.text,
        }}
      >
        {task.title}
      </div>
      <div
        style={{
          ...clamp(3),
          fontSize: 19,
          lineHeight: 1.45,
          color: t.muted,
        }}
      >
        {task.body}
      </div>
      <div
        style={{
          display: "flex",
          gap: 16,
          fontFamily: mono,
          fontSize: 17,
          color: t.tag,
          whiteSpace: "nowrap",
          overflow: "hidden",
        }}
      >
        {task.tags.map((tag) => (
          <span key={tag}>{tag}</span>
        ))}
      </div>
      <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
        <IconBtn name={task.move} />
        <IconBtn name="check" />
        <IconBtn name="pencil" />
        <div style={{ flex: 1 }} />
        <IconBtn name="trash" />
      </div>
    </div>
  );
};

const BoardColumn: React.FC<{ column: Column; baseDelay: number }> = ({
  column,
  baseDelay,
}) => (
  <div
    style={{
      flex: 1,
      minWidth: 0,
      backgroundColor: t.column,
      border: `1px solid ${t.border}`,
      borderRadius: 22,
      padding: 20,
      boxSizing: "border-box",
      display: "flex",
      flexDirection: "column",
      gap: 16,
      overflow: "hidden",
    }}
  >
    <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
      <span style={{ color: column.dot, fontSize: 18 }}>●</span>
      <div style={{ fontSize: 26, fontWeight: 700 }}>{column.title}</div>
      <div style={{ flex: 1 }} />
      <div
        style={{
          minWidth: 34,
          height: 34,
          borderRadius: 999,
          backgroundColor: t.pill,
          color: t.muted,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          fontSize: 18,
          fontWeight: 700,
          padding: "0 10px",
          boxSizing: "border-box",
        }}
      >
        {column.count}
      </div>
      <div style={{ color: t.faint, fontSize: 20 }}>○</div>
    </div>
    {column.tasks.map((task, i) => (
      <TaskCard key={task.id} task={task} delay={baseDelay + i * 10} />
    ))}
  </div>
);

const WindowFrame: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const frame = useCurrentFrame();
  const enter = spring({
    frame,
    fps: 30,
    config: { damping: 200, mass: 0.9 },
  });
  const scale = interpolate(enter, [0, 1], [0.965, 1]);
  const y = interpolate(enter, [0, 1], [30, 0]);
  return (
    <div
      style={{
        opacity: enter,
        scale: `${scale}`,
        translate: `0px ${y}px`,
        height: 940,
        margin: "28px 36px 0",
        borderRadius: 28,
        border: `1px solid ${t.cardBorder}`,
        overflow: "hidden",
        display: "flex",
        boxShadow: "0 40px 120px rgba(0,0,0,0.55)",
        boxSizing: "border-box",
      }}
    >
      {children}
    </div>
  );
};

const Caption: React.FC = () => {
  const frame = useCurrentFrame();
  const opacity = interpolate(frame, [75, 95], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  const y = interpolate(frame, [75, 95], [18, 0], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  return (
    <div
      style={{
        opacity,
        translate: `0px ${y}px`,
        display: "flex",
        justifyContent: "center",
        marginTop: 26,
      }}
    >
      <div
        style={{
          padding: "14px 36px",
          borderRadius: 999,
          border: `1px solid ${t.cardBorder}`,
          backgroundColor: "rgba(10,10,28,0.88)",
          fontFamily: font,
          fontSize: 27,
          fontWeight: 700,
          color: t.text,
          whiteSpace: "nowrap",
        }}
      >
        Tasks: a board the AI actually moves.
      </div>
    </div>
  );
};

export const TasksPage: React.FC = () => {
  return (
    <AbsoluteFill
      style={{
        backgroundColor: t.bg,
        backgroundImage:
          "radial-gradient(900px 600px at 12% 0%, rgba(124,108,255,0.28), transparent 60%), radial-gradient(900px 700px at 100% 100%, rgba(20,120,110,0.22), transparent 60%), radial-gradient(circle, rgba(255,255,255,0.13) 1.5px, transparent 1.6px)",
        backgroundSize: "auto, auto, 56px 56px",
        fontFamily: font,
      }}
    >
      <WindowFrame>
        <StudioShell
          active="Tasks"
          workspace="video-studio"
          statusLeft="Tasks   profile main   vstudio-1   ui BurlPoAs   LSP off"
        >
          <div style={{ display: "flex", alignItems: "center", gap: 18 }}>
            <div style={{ fontSize: 44, fontWeight: 800 }}>Tasks</div>
            <div style={{ flex: 1 }} />
            <div
              style={{
                padding: "11px 22px",
                borderRadius: 13,
                border: `1px solid ${t.border}`,
                backgroundColor: t.panel,
                color: t.text,
                fontSize: 20,
                fontWeight: 600,
                whiteSpace: "nowrap",
              }}
            >
              ◎ View group
            </div>
            <div
              style={{
                width: 48,
                height: 48,
                borderRadius: 999,
                border: `1px solid ${t.border}`,
                backgroundColor: t.panel,
                color: t.muted,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                fontSize: 24,
                flexShrink: 0,
              }}
            >
              ↻
            </div>
          </div>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 16,
              marginTop: 20,
            }}
          >
            <div
              style={{
                flex: 1,
                minWidth: 0,
                height: 60,
                borderRadius: 14,
                border: `1px solid ${t.border}`,
                backgroundColor: t.panel,
                color: t.faint,
                fontSize: 21,
                display: "flex",
                alignItems: "center",
                padding: "0 22px",
                boxSizing: "border-box",
                whiteSpace: "nowrap",
                overflow: "hidden",
              }}
            >
              Add a task and press Enter...
            </div>
            <div
              style={{
                height: 60,
                padding: "0 28px",
                borderRadius: 14,
                background: `linear-gradient(135deg, ${t.accentBright}, ${t.accent})`,
                color: "#ffffff",
                fontSize: 21,
                fontWeight: 700,
                display: "flex",
                alignItems: "center",
                whiteSpace: "nowrap",
                boxSizing: "border-box",
              }}
            >
              + Add task
            </div>
            <div
              style={{
                height: 60,
                padding: "0 24px",
                borderRadius: 14,
                border: `1px solid ${t.border}`,
                backgroundColor: t.panel,
                color: t.text,
                fontSize: 21,
                fontWeight: 600,
                display: "flex",
                alignItems: "center",
                whiteSpace: "nowrap",
                boxSizing: "border-box",
              }}
            >
              + Detailed
            </div>
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: 10,
                color: t.muted,
                fontSize: 20,
                whiteSpace: "nowrap",
              }}
            >
              <span
                style={{
                  width: 26,
                  height: 26,
                  borderRadius: 7,
                  backgroundColor: t.accent,
                  color: "#ffffff",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  fontSize: 17,
                  fontWeight: 800,
                }}
              >
                ✓
              </span>
              Show done
            </div>
          </div>
          <div
            style={{
              flex: 1,
              minHeight: 0,
              display: "flex",
              gap: 22,
              marginTop: 22,
            }}
          >
            {COLUMNS.map((column, i) => (
              <BoardColumn
                key={column.title}
                column={column}
                baseDelay={25 + i * 12}
              />
            ))}
          </div>
        </StudioShell>
      </WindowFrame>
      <Caption />
    </AbsoluteFill>
  );
};
