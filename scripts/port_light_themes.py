import sys, pathlib

ROOT = pathlib.Path('/home/omar-smart/Projects/aiscan/studio/src-vite')
css_path = ROOT / 'styles.css'
theme_path = ROOT / 'lib' / 'theme.tsx'
settings_path = ROOT / 'views' / 'settings.tsx'
shell_path = ROOT / 'components' / 'app-shell.tsx'
companion_path = ROOT / 'lib' / 'companion-script.ts'

def rep(text, old, new, name):
    n = text.count(old)
    if n != 1:
        print('FAIL', name, 'count=' + str(n))
        sys.exit(1)
    return text.replace(old, new)

# ---------- styles.css ----------
css = css_path.read_text()

old_light = """:root[data-theme="light"] {
  color-scheme: light;
  --surface: #f5f7fb;
  --surface-raised: #fff;
  --text: #161a24;
  --muted: #657084;
  --line: rgba(18, 24, 38, .12);
  --shadow: 0 24px 70px rgba(54, 67, 97, .14);
  --ok: #059669;
  --warn: #b45309;
  --err: #e11d48;
  --info: #0284c7;
  --console-bg: #eef1f7;
  --syn-kw: #7c3aed;
  --syn-str: #15803d;
  --syn-num: #b45309;
  --syn-com: #94a3b8;
  --syn-fn: #0369a1;
  --syn-type: #be185d;
  --syn-prop: #4f46e5;
  --syn-tag: #be123c;
  --bg: #eef0f7;
  --pane: #fff;
  --accent-soft: rgba(139, 124, 255, .2);
  --dim: #7a8598;
  --border-2: rgba(18, 24, 38, .2);
  --hover: rgba(18, 24, 38, .06);
  --sel: rgba(139, 124, 255, .25);
  --teal: #0f766e;
}"""

new_light = """:root[data-theme="light"] {
  color-scheme: light;
  --bg: #f4f0e8;
  --accent: #6d5ce6;
  --accent-strong: #5543c9;
  --accent-soft: rgba(109, 92, 230, .16);
  --surface: #faf6ee;
  --surface-raised: #fffcf4;
  --pane: #fdf9f1;
  --text: #2b2620;
  --muted: #6c6458;
  --dim: #8b8274;
  --line: rgba(64, 52, 40, .16);
  --border-2: rgba(64, 52, 40, .26);
  --hover: rgba(64, 52, 40, .06);
  --sel: rgba(109, 92, 230, .18);
  --shadow: 0 24px 70px rgba(64, 52, 40, .14);
  --ok: #2f7d5c;
  --warn: #9a5b13;
  --err: #b3364a;
  --info: #1f6f9e;
  --teal: #0f766e;
  --warn-bg: rgba(154, 91, 19, .12);
  --console-bg: #f2ede3;
  --syn-kw: #6d4fc4;
  --syn-str: #2f7d5c;
  --syn-num: #9a5b13;
  --syn-com: #8b8274;
  --syn-fn: #1f6f9e;
  --syn-type: #9b3f6a;
  --syn-prop: #4f46a8;
  --syn-tag: #a33d4e;
}
:root[data-theme="mist"] {
  color-scheme: light;
  --bg: #eef2f6;
  --accent: #5b7fe6;
  --accent-strong: #3f62c8;
  --accent-soft: rgba(91, 127, 230, .16);
  --surface: #f6f9fc;
  --surface-raised: #fbfdff;
  --pane: #f4f8fc;
  --text: #1f2a35;
  --muted: #5c6b7a;
  --dim: #7c8997;
  --line: rgba(40, 60, 80, .14);
  --border-2: rgba(40, 60, 80, .24);
  --hover: rgba(40, 60, 80, .06);
  --sel: rgba(91, 127, 230, .18);
  --shadow: 0 24px 70px rgba(40, 60, 80, .14);
  --ok: #24785e;
  --warn: #8a5a16;
  --err: #b3364a;
  --info: #1f6f9e;
  --teal: #0f766e;
  --warn-bg: rgba(138, 90, 22, .12);
  --console-bg: #e9eef4;
  --syn-kw: #5b4fc4;
  --syn-str: #24785e;
  --syn-num: #8a5a16;
  --syn-com: #7c8997;
  --syn-fn: #1f6f9e;
  --syn-type: #9b3f6a;
  --syn-prop: #4f46a8;
  --syn-tag: #a33d4e;
}"""
css = rep(css, old_light, new_light, 'light + mist blocks')

old_anchor = """:root[data-theme="classic"] .agent-reply-box {
  border-radius: 12px;
  border-color: var(--line);
  background: var(--surface-raised);
}
/* Legacy-token aliases (editor/lsp/diff ports use these names). */"""

new_anchor = """:root[data-theme="classic"] .agent-reply-box {
  border-radius: 12px;
  border-color: var(--line);
  background: var(--surface-raised);
}
:root[data-theme="light"] .studio-shell,
:root[data-theme="mist"] .studio-shell {
  background: radial-gradient(900px 520px at 12% 0%, color-mix(in srgb, var(--accent) 12%, transparent), transparent 60%), radial-gradient(820px 500px at 92% 100%, color-mix(in srgb, var(--info) 8%, transparent), transparent 60%), var(--bg);
}
:root[data-theme="light"] .studio-sidebar,
:root[data-theme="mist"] .studio-sidebar {
  background: color-mix(in srgb, var(--surface) 88%, transparent);
}
:root[data-theme="light"] .agent-card {
  box-shadow: 0 12px 32px rgba(64, 52, 40, .10), inset 0 1px 0 rgba(255, 255, 255, .55);
}
:root[data-theme="mist"] .agent-card {
  box-shadow: 0 12px 32px rgba(40, 60, 80, .10), inset 0 1px 0 rgba(255, 255, 255, .65);
}
:root[data-theme="light"] .agent-reply-box,
:root[data-theme="mist"] .agent-reply-box {
  border-color: color-mix(in srgb, var(--accent-strong) 35%, transparent);
  background: color-mix(in srgb, var(--surface-raised) 92%, transparent);
}
/* Legacy-token aliases (editor/lsp/diff ports use these names). */"""
css = rep(css, old_anchor, new_anchor, 'light overrides')

# ---------- theme.tsx ----------
th = theme_path.read_text()
th = rep(th, "export type BuiltInTheme = 'dark' | 'classic' | 'light' | 'contrast';",
         "export type BuiltInTheme = 'dark' | 'classic' | 'light' | 'mist' | 'contrast';", 'BuiltInTheme')
th = rep(th,
    "const validChoice: ThemeChoice = parsed.choice === 'dark' || parsed.choice === 'classic' || parsed.choice === 'light' || parsed.choice === 'contrast' || parsed.choice === 'custom'",
    "const validChoice: ThemeChoice = parsed.choice === 'dark' || parsed.choice === 'classic' || parsed.choice === 'light' || parsed.choice === 'mist' || parsed.choice === 'contrast' || parsed.choice === 'custom'",
    'validChoice')

old_custom = """      root.style.setProperty('--line', light ? 'rgba(18,24,38,.12)' : 'rgba(255,255,255,.1)');
      root.style.setProperty('--shadow', light ? '0 24px 70px rgba(54,67,97,.14)' : '0 24px 70px rgba(0,0,0,.28)');
      root.style.setProperty('--bg', surface);
      root.style.setProperty('--pane', safeHex(custom.surfaceRaised, defaultCustom.surfaceRaised));
      root.style.setProperty('--dim', safeHex(custom.muted, defaultCustom.muted));
      root.style.setProperty('--accent-soft', light ? 'rgba(18,24,38,.08)' : 'rgba(255,255,255,.12)');
      root.style.setProperty('--border-2', light ? 'rgba(18,24,38,.2)' : 'rgba(255,255,255,.22)');
      root.style.setProperty('--hover', light ? 'rgba(18,24,38,.06)' : 'rgba(255,255,255,.07)');
      root.style.setProperty('--sel', light ? 'rgba(18,24,38,.16)' : 'rgba(255,255,255,.18)');
      root.style.setProperty('--teal', light ? '#0f766e' : '#9fd8c9');"""

new_custom = """      root.style.setProperty('--line', light ? 'rgba(60,50,40,.14)' : 'rgba(255,255,255,.1)');
      root.style.setProperty('--shadow', light ? '0 24px 70px rgba(64,52,40,.14)' : '0 24px 70px rgba(0,0,0,.28)');
      root.style.setProperty('--bg', surface);
      root.style.setProperty('--pane', safeHex(custom.surfaceRaised, defaultCustom.surfaceRaised));
      root.style.setProperty('--dim', safeHex(custom.muted, defaultCustom.muted));
      root.style.setProperty('--accent-soft', light ? 'rgba(109,92,230,.16)' : 'rgba(255,255,255,.12)');
      root.style.setProperty('--border-2', light ? 'rgba(60,50,40,.24)' : 'rgba(255,255,255,.22)');
      root.style.setProperty('--hover', light ? 'rgba(60,50,40,.06)' : 'rgba(255,255,255,.07)');
      root.style.setProperty('--sel', light ? 'rgba(109,92,230,.18)' : 'rgba(255,255,255,.18)');
      root.style.setProperty('--teal', light ? '#0f766e' : '#9fd8c9');"""
th = rep(th, old_custom, new_custom, 'custom light vars')

# ---------- settings.tsx ----------
st = settings_path.read_text()
old_builtin = """const BUILT_IN_THEMES: Array<{ id: BuiltInTheme; label: string; description: string; swatches: [string, string, string] }> = [
  { id: 'dark', label: 'Dark', description: 'Vibrant violet studio with soft glow', swatches: ['#090918', '#15152e', '#7c6cff'] },
  { id: 'classic', label: 'Classic dark', description: 'Original low-glare studio slate', swatches: ['#0b0e15', '#121722', '#8b7cff'] },
  { id: 'light', label: 'Light', description: 'Crisp daylight workspace', swatches: ['#f5f7fb', '#ffffff', '#8b7cff'] },
  { id: 'contrast', label: 'High contrast', description: 'Maximum legibility & sharp edges', swatches: ['#000000', '#111111', '#ffd43b'] },
];"""
new_builtin = """const BUILT_IN_THEMES: Array<{ id: BuiltInTheme; label: string; description: string; swatches: [string, string, string] }> = [
  { id: 'dark', label: 'Dark', description: 'Vibrant violet studio with soft glow', swatches: ['#090918', '#15152e', '#7c6cff'] },
  { id: 'classic', label: 'Classic dark', description: 'Original low-glare studio slate', swatches: ['#0b0e15', '#121722', '#8b7cff'] },
  { id: 'light', label: 'Paper', description: 'Warm low-glare paper', swatches: ['#f4f0e8', '#fffcf4', '#6d5ce6'] },
  { id: 'mist', label: 'Mist', description: 'Cool soft daylight', swatches: ['#eef2f6', '#fbfdff', '#5b7fe6'] },
  { id: 'contrast', label: 'High contrast', description: 'Maximum legibility & sharp edges', swatches: ['#000000', '#111111', '#ffd43b'] },
];"""
st = rep(st, old_builtin, new_builtin, 'settings builtin themes')

# ---------- app-shell.tsx ----------
sh = shell_path.read_text()
sh = rep(sh,
    "        label: choice === 'light' ? 'Switch to Dark theme' : 'Switch to Light theme',",
    "        label: (choice === 'light' || choice === 'mist') ? 'Switch to Dark theme' : 'Switch to Light theme',",
    'toggle label')
sh = rep(sh,
    "        run: () => { setChoice(choice === 'light' ? 'dark' : 'light'); setPaletteOpen(false); },",
    "        run: () => { setChoice((choice === 'light' || choice === 'mist') ? 'dark' : 'light'); setPaletteOpen(false); },",
    'toggle run')
sh = rep(sh,
    "      { id: 'theme:light', label: 'Theme: Light', hint: 'Appearance', run: () => { setChoice('light'); setPaletteOpen(false); } },",
    "      { id: 'theme:light', label: 'Theme: Paper', hint: 'Appearance', run: () => { setChoice('light'); setPaletteOpen(false); } },\n"
    "      { id: 'theme:mist', label: 'Theme: Mist', hint: 'Appearance', run: () => { setChoice('mist'); setPaletteOpen(false); } },",
    'palette mist')

# ---------- companion-script.ts ----------
cp = companion_path.read_text()
cp = rep(cp,
    "    return (v === 'dark' || v === 'light' || v === 'contrast') ? v : 'auto';",
    "    return (v === 'dark' || v === 'light' || v === 'mist' || v === 'contrast') ? v : 'auto';",
    'companion valid theme')
old_css_line = """      + '.as-root[data-as-theme="light"]{--as-surface:#f5f7fb;--as-raised:#fff;--as-text:#161a24;--as-muted:#657084;--as-line:rgba(18,24,38,.14);--as-accent:#6d5ce6;--as-accent-strong:#5b4bd4;--as-on-accent:#fff;--as-ok:#059669;--as-warn:#b45309;--as-err:#e11d48;--as-info:#0284c7;--as-hover:rgba(18,24,38,.06);--as-sel:rgba(109,92,230,.16);--as-shadow:0 12px 32px rgba(54,67,97,.18);color-scheme:light}'"""
new_css_line = """      + '.as-root[data-as-theme="light"]{--as-surface:#faf6ee;--as-raised:#fffcf4;--as-text:#2b2620;--as-muted:#6c6458;--as-line:rgba(64,52,40,.16);--as-accent:#6d5ce6;--as-accent-strong:#5543c9;--as-on-accent:#fff;--as-ok:#2f7d5c;--as-warn:#9a5b13;--as-err:#b3364a;--as-info:#1f6f9e;--as-hover:rgba(64,52,40,.06);--as-sel:rgba(109,92,230,.18);--as-shadow:0 12px 32px rgba(64,52,40,.14);color-scheme:light}'
      + '.as-root[data-as-theme="mist"]{--as-surface:#f6f9fc;--as-raised:#fbfdff;--as-text:#1f2a35;--as-muted:#5c6b7a;--as-line:rgba(40,60,80,.14);--as-accent:#5b7fe6;--as-accent-strong:#3f62c8;--as-on-accent:#fff;--as-ok:#24785e;--as-warn:#8a5a16;--as-err:#b3364a;--as-info:#1f6f9e;--as-hover:rgba(40,60,80,.06);--as-sel:rgba(91,127,230,.18);--as-shadow:0 12px 32px rgba(40,60,80,.14);color-scheme:light}'"""
cp = rep(cp, old_css_line, new_css_line, 'companion light css')
cp = rep(cp,
    "    [['auto', 'Auto'], ['dark', 'Dark'], ['light', 'Light'], ['contrast', 'Contrast']].forEach(function (pair) {",
    "    [['auto', 'Auto'], ['dark', 'Dark'], ['light', 'Paper'], ['mist', 'Mist'], ['contrast', 'Contrast']].forEach(function (pair) {",
    'companion theme labels')

# write all after every anchor passed
css_path.write_text(css)
theme_path.write_text(th)
settings_path.write_text(st)
shell_path.write_text(sh)
companion_path.write_text(cp)
print('OK styles.css, theme.tsx, settings.tsx, app-shell.tsx, companion-script.ts')
