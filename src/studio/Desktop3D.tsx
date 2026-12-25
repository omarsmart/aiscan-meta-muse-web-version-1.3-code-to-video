import { useThree } from "@react-three/fiber";
import { ThreeCanvas } from "@remotion/three";
import React, { useEffect, useMemo, useState } from "react";
import {
  AbsoluteFill,
  continueRender,
  delayRender,
  interpolate,
  spring,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import { Color, Texture, TextureLoader } from "three";
import {
  CAMERA_DISTANCE,
  PHONE_CURVE_SEGMENTS,
  PHONE_SHININESS,
  PhoneLayout,
  getPhoneLayout,
} from "../helpers/layout";
import { roundedRect } from "../helpers/rounded-rectangle";
import { RoundedBox } from "../RoundedBox";

// Recovered from the deleted draft intro (commit 63593eb): true Three.js
// device, rounded-box body, live screen texture, spring entrance from an
// angle, then balancing with a gentle sine float. Adapted centered and
// larger, carrying the real Run page as its screen.
const TextureInvalidator: React.FC = () => {
  const frame = useCurrentFrame();
  const { invalidate } = useThree();
  useEffect(() => {
    invalidate();
  }, [frame, invalidate]);
  return null;
};

const Device: React.FC<{ layout: PhoneLayout; texture: Texture }> = ({
  layout,
  texture,
}) => {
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
  const x = interpolate(enter, [0, 1], [2.9, 0]);
  const scale = interpolate(enter, [0, 1], [0.88, 1]);
  const rotateBase = interpolate(enter, [0, 1], [-0.92, -0.16]);
  const rotateY = rotateBase + Math.sin(frame / 26) * 0.045;
  const rotateX =
    interpolate(enter, [0, 1], [0.22, 0.03]) + Math.sin(frame / 30) * 0.015;
  const floatY = Math.sin(frame / 22) * 0.045;
  const y = -0.52 + floatY + interpolate(enter, [0, 1], [-0.28, 0]);
  const screenGeometry = useMemo(() => {
    return roundedRect({
      width: layout.screen.width,
      height: layout.screen.height,
      radius: layout.screen.radius,
    });
  }, [layout.screen.height, layout.screen.radius, layout.screen.width]);
  return (
    <group position={[x, y, 0]} rotation={[rotateX, rotateY, 0]} scale={scale}>
      <RoundedBox
        radius={layout.phone.radius}
        depth={layout.phone.thickness}
        curveSegments={PHONE_CURVE_SEGMENTS}
        position={layout.phone.position}
        width={layout.phone.width}
        height={layout.phone.height}
      >
        <meshPhongMaterial color="#3a3a78" shininess={PHONE_SHININESS} />
      </RoundedBox>
      <mesh position={layout.screen.position}>
        <shapeGeometry args={[screenGeometry]} />
        <meshBasicMaterial color={new Color(1.45, 1.45, 1.45)} toneMapped={false} map={texture} />
      </mesh>
    </group>
  );
};

export const Desktop3D: React.FC = () => {
  const { width, height } = useVideoConfig();
  const layout = useMemo(() => getPhoneLayout(16 / 9, 2.0), []);
  const [texture, setTexture] = useState<Texture | null>(null);
  const [handle] = useState(() => delayRender("run-screen-texture"));
  useEffect(() => {
    new TextureLoader().load(
      staticFile("run-screen-bright.png"),
      (tex) => {
        tex.anisotropy = 8;
        tex.repeat.y = 1 / layout.screen.height;
        tex.repeat.x = 1 / layout.screen.width;
        tex.needsUpdate = true;
        setTexture(tex);
        continueRender(handle);
      },
      undefined,
      () => continueRender(handle),
    );
  }, [handle, layout.screen.height, layout.screen.width]);
  return (
    <AbsoluteFill style={{ pointerEvents: "none" }}>
      {texture ? (
        <ThreeCanvas linear width={width} height={height}>
          <ambientLight intensity={1.5} color={0xffffff} />
          <pointLight position={[10, 10, 0]} />
          <pointLight position={[-6, 4, 6]} color="#7c6cff" />
          <TextureInvalidator />
          <Device layout={layout} texture={texture} />
        </ThreeCanvas>
      ) : null}
    </AbsoluteFill>
  );
};
