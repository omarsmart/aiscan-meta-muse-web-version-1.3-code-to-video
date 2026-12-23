import { Video } from "@remotion/media";
import { ThreeCanvas } from "@remotion/three";
import React, { useMemo } from "react";
import { AbsoluteFill, useVideoConfig } from "remotion";
import { MediabunnyMetadata } from "../helpers/get-media-metadata";
import { getPhoneLayout } from "../helpers/layout";
import {
  Device,
  FadeUp,
  TextureInvalidator,
  useScreenTexture,
} from "./Intro";
import { font, mono, t } from "./tokens";

export const Outro: React.FC<{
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
          "radial-gradient(900px 600px at 88% 0%, rgba(124,108,255,0.28), transparent 60%), radial-gradient(900px 700px at 0% 100%, rgba(20,120,110,0.22), transparent 60%), radial-gradient(circle, rgba(255,255,255,0.13) 1.5px, transparent 1.6px)",
        backgroundSize: "auto, auto, 56px 56px",
        fontFamily: font,
      }}
    >
      <Video src={videoSrc} onVideoFrame={onVideoFrame} headless muted />
      <ThreeCanvas linear width={width} height={height}>
        <ambientLight intensity={1.5} color={0xffffff} />
        <pointLight position={[-10, 10, 0]} />
        <pointLight position={[6, 4, 6]} color="#7c6cff" />
        <TextureInvalidator />
        <Device layout={layout} texture={texture} side="left" />
      </ThreeCanvas>
      <div
        style={{
          position: "absolute",
          left: 1170,
          top: 0,
          height: "100%",
          width: 640,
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
              marginBottom: 20,
            }}
          >
            BUILT BY
          </div>
        </FadeUp>
        <FadeUp delay={18}>
          <div
            style={{
              fontSize: 88,
              fontWeight: 800,
              lineHeight: 1.05,
              letterSpacing: -1,
              color: t.text,
              whiteSpace: "nowrap",
            }}
          >
            Omar Smart
          </div>
        </FadeUp>
        <FadeUp delay={28}>
          <div
            style={{
              marginTop: 16,
              fontSize: 36,
              fontWeight: 700,
              color: t.accentBright,
            }}
          >
            Founder of AmadeTech
          </div>
        </FadeUp>
        <FadeUp delay={38}>
          <div
            style={{
              marginTop: 26,
              alignSelf: "flex-start",
              padding: "12px 24px",
              borderRadius: 999,
              border: `1px solid ${t.cardBorder}`,
              backgroundColor: t.pill,
              fontFamily: mono,
              fontSize: 24,
              color: t.text,
              whiteSpace: "nowrap",
            }}
          >
            https://amadetech.kesug.com
          </div>
        </FadeUp>
        <FadeUp delay={52}>
          <div
            style={{
              marginTop: 44,
              maxWidth: 620,
              boxSizing: "border-box",
              border: `1px solid ${t.cardBorder}`,
              borderRadius: 18,
              backgroundColor: "rgba(10,10,28,0.85)",
              padding: "20px 26px",
            }}
          >
            <div
              style={{
                fontSize: 25,
                fontWeight: 700,
                color: t.text,
                lineHeight: 1.35,
              }}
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
        <FadeUp delay={66}>
          <div
            style={{
              marginTop: 30,
              width: 600,
              fontSize: 23,
              lineHeight: 1.45,
              color: t.faint,
            }}
          >
            AiScan Studio: memory, tasks, reviews, library, bridge. One
            workspace that remembers.
          </div>
        </FadeUp>
      </div>
    </AbsoluteFill>
  );
};
