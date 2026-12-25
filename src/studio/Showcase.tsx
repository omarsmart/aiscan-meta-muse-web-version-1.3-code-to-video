import React from "react";
import { AbsoluteFill, Audio, Sequence, staticFile, useCurrentFrame } from "remotion";
import { Outro } from "./Outro";
import { TitleScene, ProblemScene, TITLE_FRAMES, PROBLEM_FRAMES } from "./TitleProblem";
import { ContextScene, SafeScene, CONTEXT_FRAMES, SAFE_FRAMES } from "./ContextSafe";
import { ProgressBar } from "./kit";
import { MemoryScene, ModesScene, MEMORY_FRAMES, MODES_FRAMES } from "./MemoryModes";
import { ProofScene, FeatureWallScene } from "./Finale";
import { BridgeRealScene as BridgeScene } from "./BridgeReal";
import {
  MobileBridgeScene, MobileStudioScene, MobileTerminalsScene,
  MOBILE_BRIDGE_FRAMES, MOBILE_FRAMES, MOBILE_STUDIO_FRAMES, MOBILE_TERMINAL_FRAMES,
} from "./Mobile";
import {
  DirectivesScene, ExportScene, InstallCliScene, LspScene, ProfilesScene,
  ProjectModesScene, RemoteScene, TokenScene,
} from "./MissingPages";
import {
  RealAgent, RealFiles, RealGit, RealHistory, RealLibrary, RealMemory, RealNotes,
  RealOverview, RealPacks, RealReviews, RealRunPage, RealSearch, RealSettings, RealTasks,
} from "./RealPage";

const VOICE: [number, string][] = [
  [4, "voice/01-title.mp3"], [274, "voice/03-install.mp3"],
  [394, "voice/04-run.mp3"], [634, "voice/05-directives.mp3"],
  [754, "voice/06-context.mp3"], [904, "voice/07-safe.mp3"],
  [1054, "voice/08-lsp.mp3"], [1174, "voice/09-profiles.mp3"],
  [1294, "voice/10-token.mp3"], [1414, "voice/11-memory.mp3"],
  [1564, "voice/12-modes.mp3"], [1714, "voice/13-project-modes.mp3"],
  [1834, "voice/14-agent.mp3"], [2014, "voice/15-files-search-memory.mp3"],
  [2374, "voice/16-tasks-notes-reviews.mp3"],
  [2734, "voice/17-library-history-git-packs.mp3"],
  [3214, "voice/18-overview-settings.mp3"], [3514, "voice/19-remote-export.mp3"],
  [3754, "voice/20-bridge.mp3"], [3964, "voice/21-mobile-terminals.mp3"],
  [4084, "voice/22-mobile-studio.mp3"], [4294, "voice/23-mobile-bridge.mp3"],
  [4414, "voice/24-proof.mp3"], [4564, "voice/25-wall.mp3"],
  [4714, "voice/26-outro.mp3"],
];
const PAGE_FRAMES = 120;
const AGENT_FRAMES = 180;
export const RUN_FRAMES = 240;
const OutroAny = Outro as React.FC<any>;

export const SHOWCASE_FRAMES =
  TITLE_FRAMES + PROBLEM_FRAMES + RUN_FRAMES + CONTEXT_FRAMES + SAFE_FRAMES +
  MEMORY_FRAMES + MODES_FRAMES + PAGE_FRAMES * 11 + AGENT_FRAMES + 180 + 210 + 150 + 150 + 180 +
  PAGE_FRAMES * 8 + MOBILE_FRAMES;

export const Showcase: React.FC = () => {
  const frame = useCurrentFrame();
  let at = 0;
  const take = (frames: number) => {
    const from = at;
    at += frames;
    return { from, durationInFrames: frames };
  };
  return (
    <AbsoluteFill style={{ backgroundColor: "#000" }}>
      <Sequence {...take(TITLE_FRAMES)}>
        <TitleScene />
      </Sequence>
      <Sequence {...take(PROBLEM_FRAMES)}>
        <ProblemScene />
      </Sequence>
      <Sequence {...take(PAGE_FRAMES)}>
        <InstallCliScene />
      </Sequence>
      <Sequence {...take(RUN_FRAMES)}>
        <RealRunPage />
      </Sequence>
      <Sequence {...take(PAGE_FRAMES)}>
        <DirectivesScene />
      </Sequence>
      <Sequence {...take(CONTEXT_FRAMES)}>
        <ContextScene />
      </Sequence>
      <Sequence {...take(SAFE_FRAMES)}>
        <SafeScene />
      </Sequence>
      <Sequence {...take(PAGE_FRAMES)}>
        <LspScene />
      </Sequence>
      <Sequence {...take(PAGE_FRAMES)}>
        <ProfilesScene />
      </Sequence>
      <Sequence {...take(PAGE_FRAMES)}>
        <TokenScene />
      </Sequence>
      <Sequence {...take(MEMORY_FRAMES)}>
        <MemoryScene />
      </Sequence>
      <Sequence {...take(MODES_FRAMES)}>
        <ModesScene />
      </Sequence>
      <Sequence {...take(PAGE_FRAMES)}>
        <ProjectModesScene />
      </Sequence>
      <Sequence {...take(AGENT_FRAMES)}>
        <RealAgent />
      </Sequence>
      <Sequence {...take(PAGE_FRAMES)}>
        <RealFiles />
      </Sequence>
      <Sequence {...take(PAGE_FRAMES)}>
        <RealSearch />
      </Sequence>
      <Sequence {...take(PAGE_FRAMES)}>
        <RealMemory />
      </Sequence>
      <Sequence {...take(PAGE_FRAMES)}>
        <RealTasks />
      </Sequence>
      <Sequence {...take(PAGE_FRAMES)}>
        <RealNotes />
      </Sequence>
      <Sequence {...take(PAGE_FRAMES)}>
        <RealReviews />
      </Sequence>
      <Sequence {...take(PAGE_FRAMES)}>
        <RealLibrary />
      </Sequence>
      <Sequence {...take(PAGE_FRAMES)}>
        <RealHistory />
      </Sequence>
      <Sequence {...take(PAGE_FRAMES)}>
        <RealGit />
      </Sequence>
      <Sequence {...take(PAGE_FRAMES)}>
        <RealPacks />
      </Sequence>
      <Sequence {...take(180)}>
        <RealOverview />
      </Sequence>
      <Sequence {...take(PAGE_FRAMES)}>
        <RealSettings />
      </Sequence>
      <Sequence {...take(PAGE_FRAMES)}>
        <RemoteScene />
      </Sequence>
      <Sequence {...take(PAGE_FRAMES)}>
        <ExportScene />
      </Sequence>
      <Sequence {...take(210)}>
        <BridgeScene />
      </Sequence>
      <Sequence {...take(MOBILE_TERMINAL_FRAMES)}>
        <MobileTerminalsScene />
      </Sequence>
      <Sequence {...take(MOBILE_STUDIO_FRAMES)}>
        <MobileStudioScene />
      </Sequence>
      <Sequence {...take(MOBILE_BRIDGE_FRAMES)}>
        <MobileBridgeScene />
      </Sequence>
      <Sequence {...take(150)}>
        <ProofScene />
      </Sequence>
      <Sequence {...take(150)}>
        <FeatureWallScene />
      </Sequence>
      <Sequence {...take(180)}>
        <OutroAny />
      </Sequence>
      <Audio src={staticFile("music-bed.mp3")} volume={0.9} />
      {VOICE.map(([from, file]) => (
        <Sequence key={file} from={from}>
          <Audio src={staticFile(file)} />
        </Sequence>
      ))}
      <ProgressBar progress={frame / SHOWCASE_FRAMES} />
    </AbsoluteFill>
  );
};
