// @ts-nocheck
// Unified diff rendered as text nodes only (never innerHTML). Port of ui.js renderDiff.
export function DiffText({ text }: { text: string }) {
  if (!text || !text.trim()) {
    return <pre className="diff mono"><span className="muted">(no textual difference)</span></pre>;
  }
  return (
    <pre className="diff mono">
      {text.split('\n').map((ln, i) => {
        let cls = '';
        if (ln.startsWith('+++') || ln.startsWith('---') || ln.startsWith('diff ') || ln.startsWith('index ')) cls = 'd-meta';
        else if (ln.startsWith('@@')) cls = 'd-hunk';
        else if (ln.startsWith('+')) cls = 'd-add';
        else if (ln.startsWith('-')) cls = 'd-del';
        return <div key={i} className={cls}>{ln || '\u00a0'}</div>;
      })}
    </pre>
  );
}
