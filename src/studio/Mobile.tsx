import React from "react";
import { Img, interpolate, spring, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { ACCENT, ACCENT_STRONG, AMBER, Backdrop, CaptionPill, Header, MONO, MUTED, OK, TEAL, TEXT, clamp } from "./kit";

export const MOBILE_TERMINAL_FRAMES = 120;
export const MOBILE_STUDIO_FRAMES = 210;
export const MOBILE_BRIDGE_FRAMES = 120;
export const MOBILE_FRAMES = MOBILE_TERMINAL_FRAMES + MOBILE_STUDIO_FRAMES + MOBILE_BRIDGE_FRAMES;

const Chip: React.FC<{ color?: string; children: React.ReactNode }> = ({ color = TEAL, children }) => (
  <span style={{
    display: "inline-flex", alignItems: "center", padding: "8px 18px", borderRadius: 999,
    border: "1px solid " + color, color, fontSize: 19, fontWeight: 750, whiteSpace: "nowrap",
    backgroundColor: "rgba(9,9,24,0.55)",
  }}>{children}</span>
);

const Phone: React.FC<{
  file: string; label: string; h: number; delay?: number; rotate?: number;
  focus?: boolean; dim?: boolean;
}> = ({ file, label, h, delay = 0, rotate = 0, focus = false, dim = false }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const enter = spring({ frame: Math.max(0, frame - delay), fps, config: { damping: 200 } });
  const w = Math.round(h * 1080 / 2340);
  const lift = focus ? -16 : 0;
  const scale = focus ? 1.045 : dim ? 0.97 : 1;
  const tiltY = (focus ? -3.5 : rotate * 2.2) * (0.45 + 0.55 * (1 - enter));
  const tiltX = (1 - enter) * 7 + (focus ? 1 : 0.5);
  return (
    <div style={{
      width: w, height: h, flexShrink: 0, position: "relative", boxSizing: "border-box",
      padding: 10, borderRadius: 38, backgroundColor: "#0b0b1c",
      border: "2px solid " + (focus ? TEAL : "rgba(201,194,255,0.45)"),
      boxShadow: focus
        ? "0 34px 90px rgba(0,0,0,0.60), 0 0 0 6px rgba(159,216,201,0.18)"
        : "0 28px 70px rgba(0,0,0,0.55)",
      opacity: enter * (dim ? 0.68 : 1),
      transform: `perspective(1300px) translateY(${(1 - enter) * 56 + lift}px) rotateX(${tiltX}deg) rotateY(${tiltY}deg) rotate(${rotate}deg) scale(${scale})`,
    }}>
      <Img src={staticFile("mobile/" + file)} style={{
        display: "block", width: "100%", height: "100%", objectFit: "cover", borderRadius: 29,
      }} />
      <div style={{
        position: "absolute", inset: 10, borderRadius: 29, pointerEvents: "none",
        backgroundImage: "linear-gradient(115deg, rgba(255,255,255,0.10), transparent 40%)",
      }} />
      <div style={{
        position: "absolute", left: 0, right: 0, bottom: 24, display: "flex", justifyContent: "center",
      }}>
        <span style={{
          padding: "7px 18px", borderRadius: 999, backgroundColor: "rgba(9,9,24,0.88)",
          border: "1px solid rgba(201,194,255,0.45)", color: TEXT,
          fontFamily: MONO, fontSize: 18, fontWeight: 750, letterSpacing: 1, whiteSpace: "nowrap",
        }}>{label}</span>
      </div>
    </div>
  );
};

const TitleBlock: React.FC<{
  kicker: string; title: string; body?: string; chips?: string[]; width?: number;
}> = ({ kicker, title, body, chips = [], width = 640 }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const enter = spring({ frame: Math.max(0, frame - 4), fps, config: { damping: 200 } });
  return (
    <div style={{
      width, opacity: enter, transform: `translateY(${(1 - enter) * 26}px)`,
    }}>
      <div style={{ fontFamily: MONO, fontSize: 19, fontWeight: 700, letterSpacing: 4, color: TEAL }}>{kicker}</div>
      <div style={{ marginTop: 10, fontSize: 62, lineHeight: 1.14, fontWeight: 850, color: TEXT, whiteSpace: "pre-line" }}>{title}</div>
      {body ? (
        <div style={{ marginTop: 20, fontSize: 25, lineHeight: 1.45, color: MUTED }}>{body}</div>
      ) : null}
      {chips.length ? (
        <div style={{ marginTop: 26, display: "flex", flexWrap: "wrap", gap: 12 }}>
          {chips.map((c, i) => (
            <Chip key={c} color={[TEAL, ACCENT_STRONG, AMBER, OK][i % 4]}>{c}</Chip>
          ))}
        </div>
      ) : null}
    </div>
  );
};

export const MobileTerminalsScene: React.FC = () => (
  <Backdrop>
    <Header section="MOBILE · ANDROID" />
    <div style={{ position: "absolute", left: 72, top: 230 }}>
      <TitleBlock
        kicker="MOBILE · ANDROID"
        title={"Android too.\nReal phone,\nreal AiScan"}
        body="AiScan runs in Termux, Acode, UserLAnd, or any Linux environment on the phone."
        chips={["Termux", "Acode", "UserLAnd", "any Linux"]}
      />
    </div>
    <div style={{
      position: "absolute", right: 84, top: 176, display: "flex", gap: 44, alignItems: "flex-start",
    }}>
      <Phone file="acode-terminal.jpg" label="Acode terminal" h={690} delay={14} rotate={-2} />
      <Phone file="termux-terminal.jpg" label="Termux" h={690} delay={26} rotate={2} />
    </div>
    <CaptionPill text="Mobile: AiScan in Acode and Termux on Android." delay={16} />
  </Backdrop>
);

const STUDIO_PHONES: [string, string][] = [
  ["run.jpg", "Run"],
  ["agent.jpg", "Agent"],
  ["files.jpg", "Files"],
  ["memories.jpg", "Memories"],
  ["git.jpg", "Git"],
  ["overview.jpg", "Overview"],
];

export const MobileStudioScene: React.FC = () => {
  const frame = useCurrentFrame();
  const focus = Math.min(
    STUDIO_PHONES.length - 1,
    Math.max(0, Math.floor(interpolate(frame, [18, 198], [0, STUDIO_PHONES.length], clamp))),
  );
  return (
    <Backdrop>
      <Header section="MOBILE · STUDIO" />
      <div style={{ position: "absolute", left: 72, top: 112 }}>
        <TitleBlock
          kicker="STUDIO ON PHONE"
          title="The whole Studio, in your pocket"
          width={1200}
        />
      </div>
      <div style={{
        position: "absolute", left: 0, right: 0, top: 292,
        display: "flex", justifyContent: "center", gap: 18, alignItems: "flex-start",
      }}>
        {STUDIO_PHONES.map(([file, label], i) => (
          <Phone
            key={file} file={file} label={label} h={590} delay={10 + i * 7}
            focus={i === focus} dim={i !== focus}
          />
        ))}
      </div>
      <CaptionPill text={`Studio on phone: ${STUDIO_PHONES[focus][1]} page.`} delay={14} />
    </Backdrop>
  );
};

export const MobileBridgeScene: React.FC = () => (
  <Backdrop>
    <Header section="MOBILE · BRIDGE" />
    <div style={{ position: "absolute", left: 72, top: 226 }}>
      <TitleBlock
        kicker="BRIDGE · MOBILE"
        title={"Bridge buttons,\ninside Qwen\non the phone"}
        body="The companion lives where the AI already is, now in your pocket too."
        chips={["web AI chat", "companion buttons", "no copy-paste"]}
        width={700}
      />
    </div>
    <div style={{ position: "absolute", right: 300, top: 168 }}>
      <Phone file="bridge-in-web-ai-qwen.jpg" label="Bridge in Qwen" h={716} delay={14} rotate={1.5} focus />
    </div>
    <CaptionPill text="Bridge on mobile: companion buttons inside Qwen web AI." delay={16} />
  </Backdrop>
);
