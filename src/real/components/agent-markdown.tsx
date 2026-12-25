import type { ReactNode } from 'react';
import { Copy } from 'lucide-react';
import { useClipboard } from '../lib/clipboard';

// Minimal, zero-dependency, XSS-safe React markdown renderer for agent prose.
// Never uses dangerouslySetInnerHTML; allows only http(s) links.

function safeHref(url: string): string | null {
  const u = url.trim();
  if (u.startsWith('https://') || u.startsWith('http://')) return u;
  return null;
}

function renderInline(text: string, keyPrefix: string): ReactNode[] {
  const out: ReactNode[] = [];
  const pattern = /(`[^`]+`|\*\*[^*]+\*\*|\*[^*]+\*|\[[^\]]+\]\([^)]+\))/g;
  let last = 0;
  let idx = 0;
  let m: RegExpExecArray | null;
  while ((m = pattern.exec(text)) !== null) {
    if (m.index > last) out.push(text.slice(last, m.index));
    const tok = m[0];
    const key = `${keyPrefix}-${idx++}`;
    if (tok.startsWith('`') && tok.endsWith('`')) {
      out.push(<code key={key} className="agent-md-code">{tok.slice(1, -1)}</code>);
    } else if (tok.startsWith('**') && tok.endsWith('**')) {
      out.push(<strong key={key}>{tok.slice(2, -2)}</strong>);
    } else if (tok.startsWith('*') && tok.endsWith('*')) {
      out.push(<em key={key}>{tok.slice(1, -1)}</em>);
    } else if (tok.startsWith('[')) {
      const split = tok.indexOf('](');
      const label = tok.slice(1, split);
      const rawUrl = tok.slice(split + 2, -1);
      const href = safeHref(rawUrl);
      if (href) {
        out.push(
          <a key={key} href={href} target="_blank" rel="noopener noreferrer" className="agent-md-link">
            {label}
          </a>,
        );
      } else {
        out.push(label);
      }
    }
    last = m.index + tok.length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

function CodeFence({ lang, code }: { lang: string; code: string }) {
  const { copyWithFallback } = useClipboard();
  return (
    <div className="agent-md-fence">
      <div className="agent-md-fence-head">
        <span className="mono">{lang || 'text'}</span>
        <button type="button" className="btn small ghost" aria-label="Copy code"
          onClick={() => void copyWithFallback(code, 'Code copied')}>
          <Copy size={12} />Copy
        </button>
      </div>
      <pre className="agent-block-pre">{code}</pre>
    </div>
  );
}

export function AgentMarkdown({ text }: { text: string }) {
  const lines = text.replace(/\r\n/g, '\n').split('\n');
  const nodes: ReactNode[] = [];
  let i = 0;
  let k = 0;

  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();

    if (!trimmed) {
      i += 1;
      continue;
    }

    if (trimmed.startsWith('```')) {
      const lang = trimmed.slice(3).trim();
      const buf: string[] = [];
      i += 1;
      while (i < lines.length && !lines[i].trim().startsWith('```')) {
        buf.push(lines[i]);
        i += 1;
      }
      if (i < lines.length) i += 1;
      nodes.push(<CodeFence key={`b-${k++}`} lang={lang} code={buf.join('\n')} />);
      continue;
    }

    if (/^-{3,}$/.test(trimmed) || /^\*{3,}$/.test(trimmed)) {
      nodes.push(<hr key={`b-${k++}`} className="agent-md-hr" />);
      i += 1;
      continue;
    }

    const hm = /^(#{1,4})\s+(.*)$/.exec(trimmed);
    if (hm) {
      const level = hm[1].length;
      const content = renderInline(hm[2], `h-${k}`);
      if (level === 1) nodes.push(<h3 key={`b-${k++}`} className="agent-md-h">{content}</h3>);
      else if (level === 2) nodes.push(<h4 key={`b-${k++}`} className="agent-md-h">{content}</h4>);
      else nodes.push(<h5 key={`b-${k++}`} className="agent-md-h">{content}</h5>);
      i += 1;
      continue;
    }

    if (trimmed.startsWith('> ')) {
      const buf: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith('> ')) {
        buf.push(lines[i].trim().slice(2));
        i += 1;
      }
      nodes.push(
        <blockquote key={`b-${k++}`} className="agent-md-quote">
          {renderInline(buf.join(' '), `q-${k}`)}
        </blockquote>,
      );
      continue;
    }

    if (/^[-*]\s+/.test(trimmed)) {
      const items: ReactNode[] = [];
      while (i < lines.length && /^[-*]\s+/.test(lines[i].trim())) {
        items.push(<li key={`li-${k}-${items.length}`}>{renderInline(lines[i].trim().replace(/^[-*]\s+/, ''), `ul-${k}-${items.length}`)}</li>);
        i += 1;
      }
      nodes.push(<ul key={`b-${k++}`} className="agent-md-list">{items}</ul>);
      continue;
    }

    if (/^\d+\.\s+/.test(trimmed)) {
      const items: ReactNode[] = [];
      while (i < lines.length && /^\d+\.\s+/.test(lines[i].trim())) {
        items.push(<li key={`li-${k}-${items.length}`}>{renderInline(lines[i].trim().replace(/^\d+\.\s+/, ''), `ol-${k}-${items.length}`)}</li>);
        i += 1;
      }
      nodes.push(<ol key={`b-${k++}`} className="agent-md-list agent-md-ol">{items}</ol>);
      continue;
    }

    const pBuf: string[] = [];
    while (
      i < lines.length &&
      lines[i].trim() &&
      !lines[i].trim().startsWith('```') &&
      !/^(#{1,4})\s+/.test(lines[i].trim()) &&
      !/^[-*]\s+/.test(lines[i].trim()) &&
      !/^\d+\.\s+/.test(lines[i].trim()) &&
      !lines[i].trim().startsWith('> ') &&
      !/^-{3,}$/.test(lines[i].trim())
    ) {
      pBuf.push(lines[i].trim());
      i += 1;
    }
    nodes.push(<p key={`b-${k++}`} className="agent-md-p">{renderInline(pBuf.join(' '), `p-${k}`)}</p>);
  }

  return <div className="agent-md">{nodes}</div>;
}
