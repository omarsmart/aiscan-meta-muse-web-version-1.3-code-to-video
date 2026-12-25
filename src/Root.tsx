import { Composition } from "remotion";
import { HookIntro as Intro } from "./studio/HookIntro";
import { Outro } from "./studio/Outro";
import { RealRun } from "./studio/RealRun";
import { Showcase, SHOWCASE_FRAMES } from "./studio/Showcase";

export const RemotionRoot: React.FC = () => {
  return (
    <>
      <Composition
        id="Intro"
        component={Intro}
        fps={30}
        durationInFrames={210}
        width={1920}
        height={1080}
        defaultProps={{
          mediaMetadata: null,
          videoSrc: null,
        }}
      />
      <Composition
        id="Outro"
        component={Outro}
        fps={30}
        durationInFrames={180}
        width={1920}
        height={1080}
      />
      <Composition
        id="RealRun"
        component={RealRun}
        fps={30}
        durationInFrames={240}
        width={1920}
        height={1080}
      />
      <Composition
        id="RunScreen"
        component={RealRun}
        fps={30}
        durationInFrames={150}
        width={1600}
        height={900}
      />
      <Composition
        id="Showcase"
        component={Showcase}
        fps={30}
        durationInFrames={SHOWCASE_FRAMES}
        width={1920}
        height={1080}
      />
    </>
  );
};
