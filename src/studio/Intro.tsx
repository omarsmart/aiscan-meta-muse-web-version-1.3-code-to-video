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
import { font, t } from "./tokens";

// The <Video> element must live OUTSIDE <ThreeCanvas>: inside the R3F
// reconciler it is treated as a THREE object and Studio dev throws
// "Video is not part of the THREE namespace". This hook owns the canvas
// texture; the caller renders <Video headless onVideoFrame> as a sibling
// of the canvas and passes the texture into Device.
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
}> = ({ layout, texture, side = "right" }) => {
  const frame = useCurrentFrame();
  const camera = useThree((state) => state.camera);
  useEffect(() => {
    camera.position.set(0, 0, CAMERA_DISTANCE);
    camera.near = 0.2;
    camera.far = Math.max(5000, CAMERA_DISTANCE * 2);
    camera.lookAt(0, 0, 0);
  }, [camera]);

  const enter = spring({
    frame,
    fps: 30,
    config: { damping: 200, mass: 1.2 },
  });
  const dir = side === "left" ? -1 : 1;
  const x = interpolate(enter, [0, 1], [2.3 * dir, 1.32 * dir]);
  const scale = interpolate(enter, [0, 1], [0.9, 1]);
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
    <group
      position={[x, floatY, 0]}
      rotation={[0.03, rotateY, 0]}
      scale={scale}
    >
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

export const Intro: React.FC<{
  mediaMetadata: MediabunnyMetadata | null;
  videoSrc: string | null;
}> = ({ mediaMetadata, videoSrc }) => {
  const { width, height } = useVideoConfig();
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
      <Video src={videoSrc} onVideoFrame={onVideoFrame} headless muted />
      <ThreeCanvas linear width={width} height={height}>
        <ambientLight intensity={1.5} color={0xffffff} />
        <pointLight position={[10, 10, 0]} />
        <pointLight position={[-6, 4, 6]} color="#7c6cff" />
        <TextureInvalidator />
        <Device layout={layout} texture={texture} />
      </ThreeCanvas>
      <div
        style={{
          position: "absolute",
          left: 110,
          top: 0,
          height: "100%",
          width: 660,
          display: "flex",
          flexDirection: "column",
          justifyContent: "center",
          boxSizing: "border-box",
        }}
      >
        <FadeUp delay={10}>
          <div
            style={{
              color: t.accentBright,
              fontSize: 22,
              fontWeight: 800,
              letterSpacing: 5,
              marginBottom: 22,
            }}
          >
            THE AI WORKSPACE
          </div>
        </FadeUp>
        <FadeUp delay={18}>
          <div
            style={{
              fontSize: 118,
              fontWeight: 800,
              lineHeight: 1.02,
              letterSpacing: -1,
              color: t.text,
            }}
          >
            AiScan
            <br />
            <span
              style={{
                background: `linear-gradient(90deg, ${t.accentBright}, ${t.accent})`,
                WebkitBackgroundClip: "text",
                backgroundClip: "text",
                color: "transparent",
              }}
            >
              Studio
            </span>
          </div>
        </FadeUp>
        <FadeUp delay={30}>
          <div
            style={{
              marginTop: 30,
              width: 620,
              fontSize: 30,
              lineHeight: 1.45,
              color: t.muted,
            }}
          >
            An AI that remembers your project, moves your tasks, and builds
            with you in the browser.
          </div>
        </FadeUp>
        <FadeUp delay={55}>
          <div
            style={{
              marginTop: 46,
              maxWidth: 620,
              boxSizing: "border-box",
              border: `1px solid ${t.cardBorder}`,
              borderRadius: 18,
              backgroundColor: "rgba(10,10,28,0.85)",
              padding: "20px 26px",
            }}
          >
            <div
              style={{ fontSize: 25, fontWeight: 700, color: t.text, lineHeight: 1.35 }}
            >
              Made using the web version of Muse Spark 1.3
            </div>
            <div
              style={{
                marginTop: 6,
                fontSize: 22,
                color: t.muted,
                lineHeight: 1.35,
              }}
            >
              AiScan also supports agentic mode (autonomous).
            </div>
          </div>
        </FadeUp>
      </div>
    </AbsoluteFill>
  );
};
