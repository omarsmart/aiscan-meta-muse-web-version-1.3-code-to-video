import React, { useEffect, useState } from "react";
import { AbsoluteFill, continueRender, delayRender } from "remotion";
import "@fontsource/inter/400.css";
import "@fontsource/inter/500.css";
import "@fontsource/inter/600.css";
import "@fontsource/inter/700.css";
import "@fontsource/inter/800.css";
import "../real/styles.compiled.css";
import { AppShell } from "../real/components/app-shell";
import { ClipboardProvider } from "../real/lib/clipboard";
import { CommandProvider } from "../real/lib/commands";
import { EventProvider } from "../real/lib/events";
import { SessionProvider } from "../real/lib/session";
import { ThemeProvider } from "../real/lib/theme";
import { ToastProvider } from "../real/lib/toast";
import { RunView } from "../real/views/run";

export const RealRun: React.FC = () => {
  const [handle] = useState(() => delayRender("real-run-settle"));
  useEffect(() => {
    const id = setTimeout(() => continueRender(handle), 700);
    return () => clearTimeout(id);
  }, [handle]);

  return (
    <AbsoluteFill style={{ backgroundColor: "#0b0e15" }}>
      <div style={{ width: 1920, height: 1080, overflow: "hidden" }}>
        <ThemeProvider>
          <SessionProvider>
            <EventProvider>
              <ToastProvider>
                <ClipboardProvider>
                  <CommandProvider>
                    <AppShell activeView="run" onViewChange={() => undefined}>
                      <div className="keep-view is-active">
                        <RunView active />
                      </div>
                    </AppShell>
                  </CommandProvider>
                </ClipboardProvider>
              </ToastProvider>
            </EventProvider>
          </SessionProvider>
        </ThemeProvider>
      </div>
    </AbsoluteFill>
  );
};
