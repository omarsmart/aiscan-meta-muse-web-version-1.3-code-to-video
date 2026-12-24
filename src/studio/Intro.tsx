import { useThree } from "@react-three/fiber";
import { Video } from "@remotion/media";
import { ThreeCanvas } from "@remotion/three";
import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  AbsoluteFill,
  interpolate,
  spring,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import { CanvasTexture, Texture } from "three";
import { MediabunnyMetadata } from "../helpers/get-media-metadata";
import {
  CAMERA_DISTANCE,
  PHONE_CURVE_SEGMENTS,
  PHONE_SHININESS,
  PhoneLayout,
  getPhoneLayout,
} from "../helpers/layout";
import { roundedRect } from "../helpers/rounded-rectangle";
import { RoundedBox } from "../RoundedBox";
import { font, mono, t } from "./tokens";

// The <Video> element must live OUTSIDE <ThreeCanvas>: inside the R3F
// reconciler it is treated as a THREE object and Studio dev throws
// "Video is not part of the THREE namespace".
export const useScreenTexture = (
  layout: PhoneLayout,
  mediaMetadata: MediabunnyMetadata,
) => {
  const [canvasTexture] = useState(() => {
    return new OffscreenCanvas(
      mediaMetadata.dimensions.width,
      mediaMetadata.dimensions.height,
    );
  });
  const [context] = useState(() => {
    const ctx = canvasTexture.getContext("2d");
    if (!ctx) {
      throw new Error("Failed to get context");
    }
    return ctx;
  });
  const [texture] = useState<Texture>(() => {
    const tex = new CanvasTexture(canvasTexture);
    tex.repeat.y = 1 / layout.screen.height;
    tex.repeat.x = 1 / layout.screen.width;
    return tex;
  });
  const onVideoFrame = useCallback(
    (videoFrame: CanvasImageSource) => {
      context.drawImage(videoFrame, 0, 0);
      texture.needsUpdate = true;
    },
    [context, texture],
  );
  return { texture, onVideoFrame };
};

export const TextureInvalidator: React.FC = () => {
  const frame = useCurrentFrame();
  const { invalidate } = useThree();
  useEffect(() => {
    invalidate();
  }, [frame, invalidate]);
  return null;
};

export const Device: React.FC<{
  layout: PhoneLayout;
  texture: Texture;
  side?: "left" | "right";
  enterDelay?: number;
}> = ({ layout, texture, side = "right", enterDelay = 0 }) => {
  const frame = useCurrentFrame();
  const camera = useThree((state) => state.camera);
  useEffect(() => {
    camera.position.set(0, 0, CAMERA_DISTANCE);
    camera.near = 0.2;
    camera.far = Math.max(5000, CAMERA_DISTANCE * 2);
    camera.lookAt(0, 0, 0);
  }, [camera]);

  const enter = spring({
    frame: Math.max(0, frame - enterDelay),
    fps: 30,
    config: { damping: 200, mass: 1.2 },
  });
  const dir = side === "left" ? -1 : 1;
  const x = interpolate(enter, [0, 1], [2.3 * dir, 1.32 * dir]);
  const scale = interpolate(enter, [0, 1], [0.88, 1]);
  const rotateBase = interpolate(enter, [0, 1], [-0.75 * dir, -0.18 * dir]);
  const rotateY = rotateBase + Math.sin(frame / 26) * 0.045;
  const floatY = Math.sin(frame / 22) * 0.045;

  const screenGeometry = useMemo(() => {
    return roundedRect({
      width: layout.screen.width,
      height: layout.screen.height,
      radius: layout.screen.radius,
    });
  }, [layout.screen.height, layout.screen.radius, layout.screen.width]);

  return (
    <group position={[x, floatY, 0]} rotation={[0.03, rotateY, 0]} scale={scale}>
      <mesh
        position={[0, 0, -0.3]}
        rotation={[1.22, 0, 0.18]}
        scale={[1.28, 1, 1]}
      >
        <torusGeometry args={[2.02, 0.014, 16, 160]} />
        <meshBasicMaterial
          color="#8f7fff"
          transparent
          opacity={0.55 * enter}
          toneMapped={false}
        />
      </mesh>
      <mesh
        position={[0, 0, -0.34]}
        rotation={[1.22, 0, 0.18]}
        scale={[1.28, 1, 1]}
      >
        <torusGeometry args={[2.22, 0.008, 16, 160]} />
        <meshBasicMaterial
          color="#2dd4bf"
          transparent
          opacity={0.35 * enter}
          toneMapped={false}
        />
      </mesh>
      <RoundedBox
        radius={layout.phone.radius}
        depth={layout.phone.thickness}
        curveSegments={PHONE_CURVE_SEGMENTS}
        position={layout.phone.position}
        width={layout.phone.width}
        height={layout.phone.height}
      >
        <meshPhongMaterial color="#23234a" shininess={PHONE_SHININESS} />
      </RoundedBox>
      <mesh position={layout.screen.position}>
        <shapeGeometry args={[screenGeometry]} />
        <meshBasicMaterial color={0xffffff} toneMapped={false} map={texture} />
      </mesh>
    </group>
  );
};

export const FadeUp: React.FC<{ delay: number; children: React.ReactNode }> = ({
  delay,
  children,
}) => {
  const frame = useCurrentFrame();
  const opacity = interpolate(frame, [delay, delay + 20], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  const y = interpolate(frame, [delay, delay + 20], [28, 0], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  return <div style={{ opacity, translate: `0px ${y}px` }}>{children}</div>;
};

const KineticWord: React.FC<{
  word: string;
  delay: number;
  style?: React.CSSProperties;
}> = ({ word, delay, style }) => {
  const frame = useCurrentFrame();
  return (
    <span style={{ display: "inline-block", ...style }}>
      {word.split("").map((ch, i) => {
        const p = interpolate(
          frame,
          [delay + i * 3, delay + i * 3 + 16],
          [0, 1],
          { extrapolateLeft: "clamp", extrapolateRight: "clamp" },
        );
        return (
          <span
            key={i}
            style={{
              display: "inline-block",
              opacity: p,
              translate: `0px ${(1 - p) * 46}px`,
              rotate: `${(1 - p) * 5}deg`,
            }}
          >
            {ch}
          </span>
        );
      })}
    </span>
  );
};

const Chip: React.FC<{
  label: string;
  delay: number;
  left: number;
  top: number;
  color: string;
}> = ({ label, delay, left, top, color }) => {
  const frame = useCurrentFrame();
  const pop = spring({
    frame: Math.max(0, frame - delay),
    fps: 30,
    config: { damping: 13, mass: 0.7 },
  });
  const float = Math.sin((frame + delay * 3) / 20) * 7;
  return (
    <div
      style={{
        position: "absolute",
        left,
        top,
        translate: `0px ${float}px`,
        scale: `${Math.max(0.001, pop)}`,
        opacity: pop,
        padding: "11px 22px",
        borderRadius: 999,
        border: `1px solid ${color}`,
        backgroundColor: "rgba(8,8,24,0.86)",
        color: "#fff",
        fontSize: 21,
        fontWeight: 700,
        whiteSpace: "nowrap",
        display: "flex",
        alignItems: "center",
        gap: 10,
        boxShadow: "0 18px 44px rgba(0,0,0,0.45)",
      }}
    >
      <span
        style={{ width: 10, height: 10, borderRadius: 999, backgroundColor: color }}
      />
      {label}
    </div>
  );
};

export const Intro: React.FC<{
  mediaMetadata: MediabunnyMetadata | null;
  videoSrc: string | null;
}> = ({ mediaMetadata, videoSrc }) => {
  const { width, height } = useVideoConfig();
  const frame = useCurrentFrame();
  if (!mediaMetadata) {
    throw new Error("Media metadata is not available");
  }
  if (!videoSrc) {
    throw new Error("Video source is not available");
  }
  const aspectRatio =
    mediaMetadata.dimensions.width / mediaMetadata.dimensions.height;
  const layout = useMemo(
    () => getPhoneLayout(aspectRatio, 2.15),
    [aspectRatio],
  );
  const { texture, onVideoFrame } = useScreenTexture(layout, mediaMetadata);

  const hookOut = interpolate(frame, [46, 66], [1, 0], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  const hookY = interpolate(frame, [46, 66], [0, -54], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  const barWidth = interpolate(frame, [92, 122], [0, 340], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  const streakX = interpolate(frame, [30, 190], [-520, 1750], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  const glowX = 14 + Math.sin(frame / 55) * 7;

  return (
    <AbsoluteFill
      style={{
        backgroundColor: t.bg,
        backgroundImage: `radial-gradient(1000px 640px at ${glowX}% 0%, rgba(124,108,255,0.34), transparent 62%), radial-gradient(980px 720px at 102% 102%, rgba(20,150,135,0.26), transparent 62%)`,
        fontFamily: font,
        overflow: "hidden",
      }}
    >
      <div
        style={{
          position: "absolute",
          inset: 0,
          backgroundImage:
            "radial-gradient(circle, rgba(255,255,255,0.12) 1.5px, transparent 1.6px)",
          backgroundSize: "56px 56px",
        }}
      />
      <div
        style={{
          position: "absolute",
          left: streakX,
          top: 90,
          width: 340,
          height: 980,
          rotate: "18deg",
          background:
            "linear-gradient(90deg, transparent, rgba(180,165,255,0.13), transparent)",
          filter: "blur(18px)",
        }}
      />
      <Video src={videoSrc} onVideoFrame={onVideoFrame} headless muted />
      <ThreeCanvas linear width={width} height={height}>
        <ambientLight intensity={1.5} color={0xffffff} />
        <pointLight position={[10, 10, 0]} />
        <pointLight position={[-6, 4, 6]} color="#7c6cff" />
        <TextureInvalidator />
        <Device layout={layout} texture={texture} enterDelay={42} />
      </ThreeCanvas>

      <div
        style={{
          position: "absolute",
          left: 56,
          right: 56,
          top: 42,
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
        }}
      >
        <FadeUp delay={4}>
          <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
            <div
              style={{
                width: 44,
                height: 44,
                borderRadius: 12,
                background: `linear-gradient(135deg, ${t.accentBright}, ${t.accent})`,
                color: "#fff",
                fontSize: 25,
                fontWeight: 800,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              A
            </div>
            <span
              style={{
                color: t.text,
                fontSize: 21,
                fontWeight: 800,
                letterSpacing: 5,
              }}
            >
              AISCAN
            </span>
          </div>
        </FadeUp>
        <FadeUp delay={10}>
          <div
            style={{
              padding: "9px 20px",
              borderRadius: 999,
              border: `1px solid ${t.cardBorder}`,
              backgroundColor: "rgba(10,10,28,0.8)",
              color: t.muted,
              fontFamily: mono,
              fontSize: 18,
              whiteSpace: "nowrap",
            }}
          >
            v1.6.5 · zero pip dependencies
          </div>
        </FadeUp>
      </div>

      <div
        style={{
          position: "absolute",
          left: 110,
          top: 238,
          width: 720,
          opacity: hookOut,
          translate: `0px ${hookY}px`,
        }}
      >
        <FadeUp delay={6}>
          <div
            style={{
              color: "#ffb86b",
              fontSize: 22,
              fontWeight: 800,
              letterSpacing: 5,
              marginBottom: 24,
            }}
          >
            THE PROBLEM
          </div>
        </FadeUp>
        <div
          style={{
            fontSize: 116,
            fontWeight: 850,
            lineHeight: 1.02,
            letterSpacing: -2,
            color: t.text,
          }}
        >
          <KineticWord word="Web" delay={10} />{" "}
          <KineticWord word="AI" delay={18} />
          <br />
          <KineticWord
            word="forgets."
            delay={26}
            style={{ color: "#ffb86b" }}
          />
        </div>
        <FadeUp delay={38}>
          <div
            style={{
              marginTop: 30,
              width: 620,
              fontSize: 29,
              lineHeight: 1.45,
              color: t.muted,
            }}
          >
            Long chats drift. Decisions vanish. Context dies.
          </div>
        </FadeUp>
      </div>

      <div style={{ position: "absolute", left: 110, top: 196, width: 700 }}>
        <FadeUp delay={62}>
          <div
            style={{
              color: "#7ee2a8",
              fontSize: 22,
              fontWeight: 800,
              letterSpacing: 5,
              marginBottom: 22,
            }}
          >
            THE FIX
          </div>
        </FadeUp>
        <div
          style={{
            fontSize: 118,
            fontWeight: 850,
            lineHeight: 1.02,
            letterSpacing: -2,
            color: t.text,
          }}
        >
          <KineticWord word="AiScan" delay={66} />
          <br />
          <KineticWord
            word="Studio"
            delay={84}
            style={{
              background: `linear-gradient(90deg, ${t.accentBright}, #2dd4bf)`,
              WebkitBackgroundClip: "text",
              backgroundClip: "text",
              color: "transparent",
            }}
          />
        </div>
        <div
          style={{
            marginTop: 26,
            width: barWidth,
            height: 6,
            borderRadius: 999,
            background: `linear-gradient(90deg, ${t.accentBright}, #2dd4bf)`,
          }}
        />
        <FadeUp delay={104}>
          <div
            style={{
              marginTop: 26,
              width: 630,
              fontSize: 29,
              lineHeight: 1.45,
              color: t.muted,
            }}
          >
            Context packs, persistent memory, and surgical patches for any
            web AI.
          </div>
        </FadeUp>
        <FadeUp delay={118}>
          <div style={{ display: "flex", gap: 14, marginTop: 32 }}>
            {[
              ["14", "Studio views"],
              ["20+", "Gate 1 languages"],
              ["0", "pip dependencies"],
            ].map(([value, label]) => (
              <div
                key={label}
                style={{
                  width: 196,
                  boxSizing: "border-box",
                  border: `1px solid ${t.cardBorder}`,
                  borderRadius: 16,
                  backgroundColor: "rgba(10,10,28,0.82)",
                  padding: "16px 18px",
                }}
              >
                <div style={{ fontSize: 38, fontWeight: 850, color: t.text }}>
                  {value}
                </div>
                <div style={{ marginTop: 3, fontSize: 18, color: t.muted }}>
                  {label}
                </div>
              </div>
            ))}
          </div>
        </FadeUp>
        <FadeUp delay={140}>
          <div
            style={{
              marginTop: 28,
              maxWidth: 620,
              boxSizing: "border-box",
              border: `1px solid ${t.cardBorder}`,
              borderRadius: 18,
              backgroundColor: "rgba(10,10,28,0.88)",
              padding: "18px 24px",
            }}
          >
            <div
              style={{
                fontSize: 24,
                fontWeight: 700,
                color: t.text,
                lineHeight: 1.35,
              }}
            >
              Made using the web version of Muse Spark 1.3
            </div>
            <div
              style={{
                marginTop: 5,
                fontSize: 21,
                color: t.muted,
                lineHeight: 1.35,
              }}
            >
              AiScan also supports agentic mode (autonomous).
            </div>
          </div>
        </FadeUp>
      </div>

      <Chip label="Context pack" delay={96} left={838} top={168} color="#8f7fff" />
      <Chip label="Memory" delay={108} left={1576} top={138} color="#2dd4bf" />
      <Chip label="Gate 1" delay={120} left={812} top={858} color="#7ee2a8" />
      <Chip label="Tasks" delay={130} left={1618} top={842} color="#ffb86b" />
      <Chip label="Reviews" delay={140} left={1668} top={492} color="#f472b6" />
      <Chip label="Bridge" delay={150} left={790} top={512} color="#60a5fa" />

      <div
        style={{
          position: "absolute",
          left: 0,
          bottom: 0,
          height: 5,
          width: `${(frame / 210) * 100}%`,
          background: `linear-gradient(90deg, ${t.accentBright}, #2dd4bf)`,
        }}
      />
    </AbsoluteFill>
  );
};
