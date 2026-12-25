import sys, pathlib

ROOT = pathlib.Path('/home/omar-smart/Projects/aiscan/studio/src-vite')
css_path = ROOT / 'styles.css'
theme_path = ROOT / 'lib' / 'theme.tsx'

def rep(text, old, new, name):
    n = text.count(old)
    if n != 1:
        print('FAIL', name, 'count=' + str(n))
        sys.exit(1)
    return text.replace(old, new)

s = css_path.read_text()

old_dark = """:root {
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
  --sans: Inter, ui-sans-serif, system-ui, sans-serif;
  --mono: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  --tabbar-h: 40px;
  font-family: var(--sans);
}"""

new_dark = """:root {
  color-scheme: dark;
  --bg: #090918;
  --accent: #7c6cff;
  --accent-strong: #c9c2ff;
  --accent-soft: rgba(124, 108, 255, .28);
  --surface: #15152e;
  --surface-raised: #23234d;
  --pane: #12122b;
  --text: #f2f0ff;
  --muted: #c9c2ff;
  --dim: #a79fe8;
  --line: rgba(124, 108, 255, .45);
  --border-2: rgba(201, 194, 255, .55);
  --hover: rgba(124, 108, 255, .22);
  --sel: rgba(124, 108, 255, .38);
  --shadow: 0 24px 70px rgba(124, 108, 255, .35);
  --ok: #7ee2a8;
  --warn: #ffcf87;
  --err: #ff9a9a;
  --info: #9fd8c9;
  --teal: #9fd8c9;
  --warn-bg: rgba(255, 207, 135, .18);
  --console-bg: #0d0d24;
  --syn-kw: #c9c2ff;
  --syn-str: #ffcf87;
  --syn-num: #ffcf87;
  --syn-com: #8f8ac9;
  --syn-fn: #9fd8c9;
  --syn-type: #9fd8c9;
  --syn-prop: #7ee2a8;
  --syn-tag: #7c6cff;
  --sans: Inter, ui-sans-serif, system-ui, sans-serif;
  --mono: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  --tabbar-h: 40px;
  font-family: var(--sans);
}"""
s = rep(s, old_dark, new_dark, 'dark :root')

s = rep(s, """  --syn-tag: #be123c;
}""", """  --syn-tag: #be123c;
  --bg: #eef0f7;
  --pane: #fff;
  --accent-soft: rgba(139, 124, 255, .2);
  --dim: #7a8598;
  --border-2: rgba(18, 24, 38, .2);
  --hover: rgba(18, 24, 38, .06);
  --sel: rgba(139, 124, 255, .25);
  --teal: #0f766e;
}""", 'light :root')

s = rep(s, """  --console-bg: #000;
}""", """  --console-bg: #000;
  --bg: #000;
  --pane: #111;
  --accent-soft: rgba(255, 212, 59, .3);
  --dim: var(--muted);
  --border-2: #fff;
  --hover: rgba(255, 255, 255, .15);
  --sel: rgba(255, 212, 59, .35);
  --teal: #60a5fa;
}""", 'contrast :root')

s = rep(s, """  --border: var(--line);
  --border-2: color-mix(in srgb, var(--text) 22%, transparent);
  --dim: var(--muted);
  --hover: color-mix(in srgb, var(--text) 7%, transparent);
  --sel: color-mix(in srgb, var(--accent) 30%, transparent);
}""", """  --border: var(--line);
}""", 'legacy aliases')

s = rep(s, "body { min-width: 320px; background: var(--surface); color: var(--text); font-size: 13px; line-height: 1.45; }",
          "body { min-width: 320px; background: var(--bg); color: var(--text); font-size: 13px; line-height: 1.45; }", 'body bg')

s = rep(s, ".studio-shell { display: flex; height: 100dvh; overflow: hidden; background: radial-gradient(circle at 92% -4%, color-mix(in srgb, var(--accent) 11%, transparent), transparent 30rem), var(--surface); }",
          ".studio-shell { display: flex; height: 100dvh; overflow: hidden; background: radial-gradient(900px 520px at 12% 0%, color-mix(in srgb, var(--accent) 34%, transparent), transparent 60%), radial-gradient(820px 500px at 92% 100%, color-mix(in srgb, var(--info) 20%, transparent), transparent 60%), var(--bg); }", 'shell backdrop')

s = rep(s, "background: color-mix(in srgb, var(--surface) 86%, transparent); transition: width .16s ease; }",
          "background: color-mix(in srgb, var(--surface) 94%, transparent); transition: width .16s ease; }", 'sidebar bg')

s = rep(s, "padding: 6px 9px; min-height: 30px;", "padding: 6px 9px; min-height: 32px;", 'nav button height')
s = rep(s, "padding: 4px 11px; min-height: 28px; font-size: 12px;", "padding: 0 12px; min-height: 32px; font-size: 12px;", 'btn')
s = rep(s, ".btn.small { min-height: 24px; padding: 2px 8px; font-size: 11px; }", ".btn.small { min-height: 28px; padding: 0 10px; font-size: 11px; }", 'btn.small')
s = rep(s, "gap: 2px; min-width: 28px; height: 28px; padding: 0 7px;", "gap: 2px; min-width: 32px; height: 32px; padding: 0 8px;", 'ib')
s = rep(s, ".ib.small { min-width: 24px; width: auto; height: 24px; padding: 0 4px; gap: 1px; }", ".ib.small { min-width: 28px; width: auto; height: 28px; padding: 0 6px; gap: 1px; }", 'ib.small')
s = rep(s, ".btn-group { display: inline-flex; align-items: center; gap: 4px; }", ".btn-group { display: inline-flex; align-items: center; gap: 6px; }", 'btn-group gap')
s = rep(s, "padding: 1px 8px; font-size: 11px;", "padding: 0 9px; min-height: 24px; font-size: 11px;", 'chip')
s = rep(s, "background: var(--surface); padding: 4px 9px; min-height: 28px; font-size: 12px;", "background: var(--surface); padding: 4px 10px; min-height: 32px; font-size: 12px;", 'input')
s = rep(s, ".check { display: inline-flex; align-items: center; gap: 6px; font-size: 12px; color: var(--muted); cursor: pointer; }", ".check { display: inline-flex; align-items: center; gap: 6px; min-height: 28px; font-size: 12px; color: var(--muted); cursor: pointer; }", 'check')
s = rep(s, "flex: none; min-height: 28px; margin-left: auto;", "flex: none; min-height: 32px; margin-left: auto;", 'run-status')
s = rep(s, ".actionbar { flex: none; display: grid; gap: 7px; min-width: 0; border: 1px solid var(--line); border-radius: 10px; background: var(--surface-raised); padding: 8px 10px; }",
          ".actionbar { flex: none; display: grid; gap: 6px; min-width: 0; border: 1px solid var(--line); border-radius: 10px; background: var(--surface-raised); padding: 6px 10px; }", 'actionbar')
s = rep(s, ".od-bar { display: flex; align-items: center; gap: 7px; flex-wrap: wrap; min-width: 0; font-size: 11.5px; }",
          ".od-bar { display: flex; align-items: center; gap: 7px; flex-wrap: wrap; min-width: 0; min-height: 28px; font-size: 11.5px; }", 'od-bar')
s = rep(s, "border-top: 1px solid var(--line); padding-top: 7px; font-size: 11.5px; }",
          "border-top: 1px solid var(--line); padding-top: 5px; min-height: 28px; font-size: 11.5px; }", 'ab-opts')
s = rep(s, ".agent-card { border: 1px solid var(--line); border-radius: 12px; padding: 10px 12px; background: var(--surface-raised); max-width: min(820px, 100%); }",
          ".agent-card { border: 1px solid var(--line); border-radius: 16px; padding: 10px 12px; background: var(--surface-raised); max-width: min(820px, 100%); box-shadow: 0 16px 40px rgba(0, 0, 0, .35), inset 0 1px 0 rgba(255, 255, 255, .06); }", 'agent-card')
s = rep(s, ".agent-reply-box { border: 1px solid var(--line); border-radius: 12px; background: var(--surface-raised); padding: 8px; display: grid; gap: 6px; }",
          ".agent-reply-box { border: 1px solid color-mix(in srgb, var(--accent-strong) 45%, transparent); border-radius: 16px; background: color-mix(in srgb, var(--surface-raised) 92%, transparent); padding: 8px; display: grid; gap: 6px; }", 'agent-reply-box')

extras = """
/* ---- vibrant polish extras ---- */
.ib svg, .btn svg, .chip svg { display: block; flex: none; }
.log-head .chip { min-height: 28px; }
"""
if 'vibrant polish extras' not in s:
    s = s.rstrip('\n') + '\n' + extras

css_path.write_text(s)
print('OK styles.css')

t = theme_path.read_text()
old_custom = """export const defaultCustom: CustomTheme = {
  name: 'Aurora', accent: '#8b7cff', accentStrong: '#b4aaff',
  surface: '#10131c', surfaceRaised: '#171b27', text: '#f6f7fb', muted: '#9da6ba',
};"""
new_custom = """export const defaultCustom: CustomTheme = {
  name: 'Aurora', accent: '#7c6cff', accentStrong: '#c9c2ff',
  surface: '#15152e', surfaceRaised: '#23234d', text: '#f2f0ff', muted: '#c9c2ff',
};"""
t = rep(t, old_custom, new_custom, 'theme defaultCustom')
theme_path.write_text(t)
print('OK theme.tsx')
