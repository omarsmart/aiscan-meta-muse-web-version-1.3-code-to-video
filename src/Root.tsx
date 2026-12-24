import { Composition } from "remotion";
import { TasksPage } from "./studio/TasksPage";
import { HookIntro as Intro } from "./studio/HookIntro";
import { Outro } from "./studio/Outro";
import { RunPage } from "./studio/RunPage";
import { RealRun } from "./studio/RealRun";
import { Showcase } from "./studio/Showcase";

// Welcome to the Remotion Three Starter Kit!
// Two compositions have been created, showing how to use
// the `ThreeCanvas` component and the `useVideoTexture` hook.

// You can play around with the example or delete everything inside the canvas.

// Remotion Docs:
// https://remotion.dev/docs

// @remotion/three Docs:
// https://remotion.dev/docs/three

// React Three Fiber Docs:
// https://docs.pmnd.rs/react-three-fiber/getting-started/introduction

export const RemotionRoot: React.FC = () => {
  return (
    <>
            {/* Starter Scene removed: preview error surface */}
      <Composition
        id="StudioTasks"
        component={TasksPage}
        fps={30}
        durationInFrames={240}
        width={1920}
        height={1080}
      />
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
        id="StudioRun"
        component={RunPage}
        fps={30}
        durationInFrames={240}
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
        id="Showcase"
        component={Showcase}
        fps={30}
        durationInFrames={1050}
        width={1920}
        height={1080}
      />
    </>
  );
};
