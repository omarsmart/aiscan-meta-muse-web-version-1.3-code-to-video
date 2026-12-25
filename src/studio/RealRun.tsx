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
    // Deterministic settle: wait for web fonts, then two paint frames (wall-clock capped).
    let done = false;
    let raf1 = 0;
    let raf2 = 0;
    const finish = () => {
      if (done) return;
      done = true;
      continueRender(handle);
    };
    const cap = setTimeout(finish, 2000);
    const afterPaint = () => {
      if (done) return;
      raf1 = requestAnimationFrame(() => {
        raf2 = requestAnimationFrame(finish);
      });
    };
    const fonts = document.fonts;
    if (fonts && fonts.ready) {
      fonts.ready.then(afterPaint).catch(afterPaint);
    } else {
      afterPaint();
    }
    return () => {
      done = true;
      clearTimeout(cap);
      if (raf1) cancelAnimationFrame(raf1);
      if (raf2) cancelAnimationFrame(raf2);
    };
  }, [handle]);

  return (
    <AbsoluteFill style={{ backgroundColor: "#090918" }}>
      <style>{`.studio-shell{height:100% !important;width:100% !important}.studio-sidebar{height:100% !important}.studio-main{height:100% !important}.studio-render-root,.studio-render-root *,.studio-render-root *::before,.studio-render-root *::after{animation:none !important;transition:none !important}`}</style>
      <div className="studio-render-root" style={{ width: 1600, height: 900, overflow: "hidden" }}>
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
