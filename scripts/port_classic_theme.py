import sys, pathlib

ROOT = pathlib.Path('/home/omar-smart/Projects/aiscan/studio/src-vite')
css_path = ROOT / 'styles.css'
theme_path = ROOT / 'lib' / 'theme.tsx'
settings_path = ROOT / 'views' / 'settings.tsx'
shell_path = ROOT / 'components' / 'app-shell.tsx'

def rep(text, old, new, name):
    n = text.count(old)
    if n != 1:
        print('FAIL', name, 'count=' + str(n))
        sys.exit(1)
    return text.replace(old, new)

# ---------- theme.tsx ----------
t = theme_path.read_text()
t = rep(t, "export type BuiltInTheme = 'dark' | 'light' | 'contrast';",
           "export type BuiltInTheme = 'dark' | 'classic' | 'light' | 'contrast';", 'BuiltInTheme')
t = rep(t,
    "const validChoice: ThemeChoice = parsed.choice === 'dark' || parsed.choice === 'light' || parsed.choice === 'contrast' || parsed.choice === 'custom'",
    "const validChoice: ThemeChoice = parsed.choice === 'dark' || parsed.choice === 'classic' || parsed.choice === 'light' || parsed.choice === 'contrast' || parsed.choice === 'custom'",
    'validChoice')
t = rep(t,
    "      root.style.setProperty('--shadow', light ? '0 24px 70px rgba(54,67,97,.14)' : '0 24px 70px rgba(0,0,0,.28)');\n",
    "      root.style.setProperty('--shadow', light ? '0 24px 70px rgba(54,67,97,.14)' : '0 24px 70px rgba(0,0,0,.28)');\n"
    "      root.style.setProperty('--bg', surface);\n"
    "      root.style.setProperty('--pane', safeHex(custom.surfaceRaised, defaultCustom.surfaceRaised));\n"
    "      root.style.setProperty('--dim', safeHex(custom.muted, defaultCustom.muted));\n"
    "      root.style.setProperty('--accent-soft', light ? 'rgba(18,24,38,.08)' : 'rgba(255,255,255,.12)');\n"
    "      root.style.setProperty('--border-2', light ? 'rgba(18,24,38,.2)' : 'rgba(255,255,255,.22)');\n"
    "      root.style.setProperty('--hover', light ? 'rgba(18,24,38,.06)' : 'rgba(255,255,255,.07)');\n"
    "      root.style.setProperty('--sel', light ? 'rgba(18,24,38,.16)' : 'rgba(255,255,255,.18)');\n"
    "      root.style.setProperty('--teal', light ? '#0f766e' : '#9fd8c9');\n",
    'custom new vars')
theme_path.write_text(t)
print('OK theme.tsx')

# ---------- styles.css ----------
s = css_path.read_text()
s = rep(s,
"""  --teal: #60a5fa;
}
/* Legacy-token aliases (editor/lsp/diff ports use these names). */""",
"""  --teal: #60a5fa;
}
:root[data-theme="classic"] {
  color-scheme: dark;
  --accent: #8b7cff;
  --accent-strong: #b4aaff;
  --surface: #0b0e15;
  --surface-raised: #121722;
  --text: #f6f7fb;
  --muted: #9da6ba;
  --line: rgba(255, 255, 255, .09);
  --shadow: 0 24px 70px rgba(0, 0, 0, .28);
  --ok: #34d399;
  --warn: #fbbf24;
  --err: #fb7185;
  --info: #38bdf8;
  --warn-bg: rgba(251, 191, 36, .16);
  --console-bg: #07090f;
  --syn-kw: #c4b5fd;
  --syn-str: #86efac;
  --syn-num: #fcd34d;
  --syn-com: #6b7280;
  --syn-fn: #7dd3fc;
  --syn-type: #f9a8d4;
  --syn-prop: #a5b4fc;
  --syn-tag: #fda4af;
  --bg: #0b0e15;
  --pane: #121722;
  --accent-soft: rgba(139, 124, 255, .28);
  --dim: #9da6ba;
  --border-2: rgba(255, 255, 255, .22);
  --hover: rgba(255, 255, 255, .07);
  --sel: rgba(139, 124, 255, .3);
  --teal: #38bdf8;
}
:root[data-theme="classic"] .studio-shell {
  background: radial-gradient(circle at 92% -4%, color-mix(in srgb, var(--accent) 11%, transparent), transparent 30rem), var(--surface);
}
:root[data-theme="classic"] .studio-sidebar {
  background: color-mix(in srgb, var(--surface) 86%, transparent);
}
:root[data-theme="classic"] .agent-card {
  border-radius: 12px;
  box-shadow: none;
}
:root[data-theme="classic"] .agent-reply-box {
  border-radius: 12px;
  border-color: var(--line);
  background: var(--surface-raised);
}
/* Legacy-token aliases (editor/lsp/diff ports use these names). */""", 'classic theme block')

s = rep(s,
    ".check { display: inline-flex; align-items: center; gap: 6px; min-height: 28px; font-size: 12px; color: var(--muted); cursor: pointer; }",
    ".check { display: inline-flex; align-items: center; gap: 6px; min-height: 28px; font-size: 12px; color: var(--muted); cursor: pointer; }\n.check input { margin: 0; flex: none; }",
    'check input')
css_path.write_text(s)
print('OK styles.css')

# ---------- settings.tsx ----------
st = settings_path.read_text()
st = rep(st,
"""const BUILT_IN_THEMES: Array<{ id: BuiltInTheme; label: string; description: string; swatches: [string, string, string] }> = [
  { id: 'dark', label: 'Dark', description: 'Balanced low-glare studio slate', swatches: ['#0b0e15', '#121722', '#8b7cff'] },
  { id: 'light', label: 'Light', description: 'Crisp daylight workspace', swatches: ['#f5f7fb', '#ffffff', '#8b7cff'] },
  { id: 'contrast', label: 'High contrast', description: 'Maximum legibility & sharp edges', swatches: ['#000000', '#111111', '#ffd43b'] },
];""",
"""const BUILT_IN_THEMES: Array<{ id: BuiltInTheme; label: string; description: string; swatches: [string, string, string] }> = [
  { id: 'dark', label: 'Dark', description: 'Vibrant violet studio with soft glow', swatches: ['#090918', '#15152e', '#7c6cff'] },
  { id: 'classic', label: 'Classic dark', description: 'Original low-glare studio slate', swatches: ['#0b0e15', '#121722', '#8b7cff'] },
  { id: 'light', label: 'Light', description: 'Crisp daylight workspace', swatches: ['#f5f7fb', '#ffffff', '#8b7cff'] },
  { id: 'contrast', label: 'High contrast', description: 'Maximum legibility & sharp edges', swatches: ['#000000', '#111111', '#ffd43b'] },
];""", 'builtin themes')
settings_path.write_text(st)
print('OK settings.tsx')

# ---------- app-shell.tsx ----------
sh = shell_path.read_text()
sh = rep(sh,
    "      { id: 'theme:dark', label: 'Theme: Dark', hint: 'Appearance', run: () => { setChoice('dark'); setPaletteOpen(false); } },",
    "      { id: 'theme:dark', label: 'Theme: Dark', hint: 'Appearance', run: () => { setChoice('dark'); setPaletteOpen(false); } },\n"
    "      { id: 'theme:classic', label: 'Theme: Classic dark', hint: 'Appearance', run: () => { setChoice('classic'); setPaletteOpen(false); } },",
    'palette classic')
shell_path.write_text(sh)
print('OK app-shell.tsx')
