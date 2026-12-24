import { Composition, staticFile } from "remotion";
import { Scene, myCompSchema } from "./Scene";
import { TasksPage } from "./studio/TasksPage";
import { Intro } from "./studio/Intro";
import { Outro } from "./studio/Outro";
import { RunPage } from "./studio/RunPage";
import { RealRun } from "./studio/RealRun";
import { getMediaMetadata } from "./helpers/get-media-metadata";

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
      <Composition
        id="Scene"
        component={Scene}
        fps={30}
        durationInFrames={300}
        width={1280}
        height={720}
        schema={myCompSchema}
        defaultProps={{
          deviceType: "phone",
          phoneColor: "rgb(110, 152, 191)" as const,
          baseScale: 1,
          mediaMetadata: null,
          videoSrc: null,
        }}
        calculateMetadata={async ({ props }) => {
          const videoSrc =
            props.deviceType === "phone"
              ? staticFile("phone.mp4")
              : staticFile("tablet.mp4");

          const mediaMetadata = await getMediaMetadata(videoSrc);

          return {
            props: {
              ...props,
              mediaMetadata,
              videoSrc,
            },
          };
        }}
      />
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
        calculateMetadata={async ({ props }) => {
          const videoSrc = staticFile("tasks-screen.mp4");
          const mediaMetadata = await getMediaMetadata(videoSrc);
          return {
            props: {
              ...props,
              mediaMetadata,
              videoSrc,
            },
          };
        }}
      />
      <Composition
        id="Outro"
        component={Outro}
        fps={30}
        durationInFrames={180}
        width={1920}
        height={1080}
        defaultProps={{
          mediaMetadata: null,
          videoSrc: null,
        }}
        calculateMetadata={async ({ props }) => {
          const videoSrc = staticFile("tasks-screen.mp4");
          const mediaMetadata = await getMediaMetadata(videoSrc);
          return {
            props: {
              ...props,
              mediaMetadata,
              videoSrc,
            },
          };
        }}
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
    </>
  );
};
