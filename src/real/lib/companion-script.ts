// Video stub: the real builder inlines paste-chunk-core as raw text,
// which the Remotion bundler cannot supply. Settings only needs the
// version string and a buildable script body for display.
export const COMPANION_VERSION = "1.6.5";

export function buildCompanionUserScript(..._args: unknown[]): string {
  return [
    "// ==UserScript==",
    "// @name         AiScan Companion",
    "// @version      1.6.5",
    "// @description  Run, pack, paste and apply buttons inside web AI chats.",
    "// ==/UserScript==",
    "",
    "(() => {",
    "  // Companion dock: Run / Pack / Paste log / Agent / Memory / Tasks.",
    "  // Collapses immediately after an action fires.",
    "})();",
    "",
  ].join("\n");
}
