import concurrent.futures, json, os, subprocess

EDGE = os.path.expanduser("~/.venvs/tts/bin/edge-tts")
VOICE = "en-NG-EzinneNeural"
RATE = "+6%"
SEGMENTS = [
    ("01-title", 12, "Any web AI, real codebase, no drift. Long chats drift, decisions vanish, edits break."),
    ("03-install", 282, "One curl, zero pip dependencies."),
    ("04-run", 402, "Paste, run, and the Studio applies it. Buttons first, automation when you want it."),
    ("05-directives", 642, "One AiScan file, every verb accounted for."),
    ("06-context", 762, "Token budgeted packs. Exactly the code that matters."),
    ("07-safe", 912, "Edits are validated before they ever touch disk."),
    ("08-lsp", 1062, "Symbols, refs and diagnostics."),
    ("09-profiles", 1182, "Many brains, one project, no cross talk."),
    ("10-token", 1302, "Tokens counted cumulatively, in every pack header."),
    ("11-memory", 1422, "Memory, tasks and reviews survive every session."),
    ("12-modes", 1572, "Companion driven here. Autonomous when you want."),
    ("13-project-modes", 1722, "Start, continue, review, fixer."),
    ("14-agent", 1842, "The agent page. Timeline, log, every action visible."),
    ("15-files-search-memory", 2022, "Files, search and memory. The whole project, findable, remembered across sessions. Nothing buried, nothing forgotten, nothing re-explained."),
    ("16-tasks-notes-reviews", 2382, "Tasks, notes and reviews keep the work honest. What is doing, what was decided, what still needs fixing."),
    ("17-library-history-git-packs", 2742, "Library, history, Git and packs. Skills on tap, every change tracked, context bundled and ready to send. The full record of the project, always one click away."),
    ("18-overview-settings", 3222, "Overview and settings. The whole Studio at a glance, tuned exactly how you work."),
    ("19-remote-export", 3522, "Q R paired remote, offline on LAN. Export HTML, JSON, zip and history."),
    ("20-bridge", 3762, "Bridge puts companion buttons inside web AI. No copy paste dance."),
    ("21-mobile-terminals", 3972, "On Android, AiScan in Acode and Termux."),
    ("22-mobile-studio", 4092, "The full Studio on your phone, page by page."),
    ("23-mobile-bridge", 4302, "Bridge on mobile, inside Qwen web AI."),
    ("24-proof", 4422, "Not a mockup. Built through AiScan itself."),
    ("25-wall", 4572, "Everything in one file, zero pip dependencies."),
    ("26-outro", 4722, "AiScan, by Omar Smart, founder of Amade Tech. Try it today."),
]

def make(seg):
    name, start, text = seg
    start -= 8
    out = f"public/voice/{name}.mp3"
    subprocess.run([EDGE, "--voice", VOICE, f"--rate={RATE}", "--text", text,
                    "--write-media", out], check=True, capture_output=True, text=True)
    dur = float(subprocess.check_output(
        ["ffprobe", "-v", "error", "-show_entries", "format=duration",
         "-of", "csv=p=0", out], text=True).strip())
    return {"name": name, "from": start, "text": text, "duration": round(dur, 3),
            "endFrame": round(start + dur * 30)}

os.makedirs("public/voice", exist_ok=True)
with concurrent.futures.ThreadPoolExecutor(max_workers=6) as pool:
    results = list(pool.map(make, SEGMENTS))
for i, r in enumerate(results):
    nxt = results[i + 1]["from"] if i + 1 < len(results) else 4890
    flag = "OVERLAP" if r["endFrame"] > nxt else "ok"
    print(r["name"], "from", r["from"], "dur", r["duration"], "end", r["endFrame"], "next", nxt, flag)
with open("public/voice/segments.json", "w") as f:
    json.dump(results, f, indent=2)
print("segments", len(results), "words", sum(len(r["text"].split()) for r in results))
