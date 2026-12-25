import { FormEvent, useEffect, useRef, useState } from 'react';
import { AlertCircle, FileSearch, Loader2, Search as SearchIcon, WrapText } from 'lucide-react';
import { get, StudioApiError } from '../lib/api';

interface SearchResult {
  path: string;
  line: number;
  text: string;
  start: number;
  end: number;
}

interface SearchResponse {
  results: SearchResult[];
  scanned: number;
  truncated?: boolean;
}

function errorText(error: unknown): string {
  return error instanceof StudioApiError ? `${error.message}${error.hint ? ` — ${error.hint}` : ''}` : 'Search failed.';
}

function highlight(result: SearchResult) {
  const before = result.text.slice(0, result.start);
  const match = result.text.slice(result.start, result.end);
  const after = result.text.slice(result.end);
  return <><span>{before}</span><mark className="rounded bg-[color-mix(in_srgb,var(--accent)_32%,transparent)] px-0.5 text-[var(--text)]">{match}</mark><span>{after}</span></>;
}

export function SearchView() {
  const [query, setQuery] = useState('agent');
  const [glob, setGlob] = useState('src/**/*.tsx');
  const [regex, setRegex] = useState(false);
  const [matchCase, setMatchCase] = useState(false);
  const [includeAi, setIncludeAi] = useState(false);
  const [wrap, setWrap] = useState(true);
  const [response, setResponse] = useState<SearchResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  const openFile = (path: string, line?: number) => {
    window.dispatchEvent(new CustomEvent('studio:open-file', { detail: { path, line } }));
  };

  const runSearch = async (event?: FormEvent) => {
    event?.preventDefault();
    const text = query.trim();
    if (!text) {
      inputRef.current?.focus();
      return;
    }
    setLoading(true);
    setError('');
    try {
      const params = new URLSearchParams({
        q: text,
        regex: regex ? '1' : '',
        case: matchCase ? '1' : '',
        ai: includeAi ? '1' : '',
        glob: glob.trim(),
      });
      const result = await get<SearchResponse>(`/api/search?${params.toString()}`);
      setResponse(result);
    } catch (cause) {
      setResponse(null);
      setError(errorText(cause));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { void runSearch(); }, []);
  const grouped = new Map<string, SearchResult[]>();
  for (const result of response?.results || []) {
    const rows = grouped.get(result.path) || [];
    if (rows.length < 50) rows.push(result);
    grouped.set(result.path, rows);
  }

  return <section className="mx-auto max-w-[1500px]" aria-labelledby="search-title">
    <div className="mb-3 flex items-center justify-between gap-3">
      <h1 id="search-title" className="text-base font-semibold tracking-[-.01em] text-[var(--text)]">Search</h1>
      <button className="rounded-lg border border-[var(--line)] p-2 text-[var(--muted)] transition hover:bg-white/10" onClick={() => inputRef.current?.focus()} aria-label="Focus search input"><SearchIcon size={16} /></button>
    </div>

    <form className="mt-3 rounded-2xl border border-[var(--line)] bg-[var(--surface-raised)] p-4 sm:p-5" onSubmit={runSearch}>
      <div className="flex flex-col gap-2 sm:flex-row">
        <label className="relative min-w-0 flex-1">
          <SearchIcon size={16} className="pointer-events-none absolute left-3 top-3 text-[var(--muted)]" />
          <input ref={inputRef} className="w-full rounded-lg border border-[var(--line)] bg-[var(--surface)] px-3 py-2.5 pl-9 text-[var(--text)] outline-none transition focus:border-[var(--accent)] focus:ring-4 focus:ring-[color-mix(in_srgb,var(--accent)_17%,transparent)]" type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search the project…" autoFocus aria-label="Search the project" />
        </label>
        <input className="rounded-lg border border-[var(--line)] bg-[var(--surface)] px-3 py-2.5 text-[var(--text)] outline-none transition focus:border-[var(--accent)] focus:ring-4 focus:ring-[color-mix(in_srgb,var(--accent)_17%,transparent)] sm:w-48" value={glob} onChange={(event) => setGlob(event.target.value)} placeholder="file glob, e.g. *.py" aria-label="File glob" />
        <button className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-[var(--accent)] px-4 text-sm font-semibold text-black transition hover:bg-[var(--accent-strong)] disabled:cursor-not-allowed disabled:opacity-50" type="submit" disabled={loading || !query.trim()}>{loading ? <Loader2 size={16} className="animate-spin" /> : <SearchIcon size={16} />}Search</button>
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-[var(--muted)]">
        <label className="inline-flex items-center gap-2"><input type="checkbox" checked={regex} onChange={(event) => setRegex(event.target.checked)} />Regex</label>
        <label className="inline-flex items-center gap-2"><input type="checkbox" checked={matchCase} onChange={(event) => setMatchCase(event.target.checked)} />Match case</label>
        <label className="inline-flex items-center gap-2" title="Also search ai/rules, ai/skills and profile rules/specs/skills"><input type="checkbox" checked={includeAi} onChange={(event) => setIncludeAi(event.target.checked)} />Include ai/ rules &amp; skills</label>
        <button type="button" className="ml-auto inline-flex items-center gap-1.5 rounded-md px-2 py-1.5 text-xs text-[var(--muted)] hover:bg-white/10" onClick={() => setWrap((value) => !value)} aria-pressed={wrap}><WrapText size={14} />{wrap ? 'Wrap lines' : 'No wrap'}</button>
      </div>
    </form>

    {error && <div className="mt-4 flex items-center gap-2 rounded-lg border border-pink-400/40 bg-pink-400/10 px-3 py-2.5 text-sm text-pink-200" role="alert"><AlertCircle size={16} />{error}</div>}

    <div className="mt-4 overflow-hidden rounded-2xl border border-[var(--line)] bg-[var(--surface-raised)]">
      {loading ? <div className="flex items-center gap-2 p-8 text-sm text-[var(--muted)]" aria-live="polite"><Loader2 size={17} className="animate-spin" />Searching…</div> : response ? <div>
        <div className="flex flex-wrap items-center gap-2 border-b border-[var(--line)] px-4 py-3 text-xs text-[var(--muted)]"><FileSearch size={15} /><span>{response.results.length} match{response.results.length === 1 ? '' : 'es'} in {grouped.size} file{grouped.size === 1 ? '' : 's'}, {response.scanned} scanned</span>{response.truncated && <span className="rounded-full bg-amber-400/15 px-2 py-1 text-amber-200">Results truncated</span>}</div>
        {grouped.size ? <div className="divide-y divide-[var(--line)]">{[...grouped].map(([path, rows]) => <section key={path} className="p-4"><button className="mb-2 text-left font-mono text-sm font-semibold text-[var(--accent-strong)] hover:underline" onClick={() => openFile(path)}>{path} <span className="font-sans text-xs text-[var(--muted)]">({rows.length})</span></button><div className="grid gap-1.5">{rows.map((result, index) => <button key={`${result.path}:${result.line}:${index}`} className={`flex min-w-0 gap-3 rounded-md px-2 py-1.5 text-left font-mono text-xs text-[var(--muted)] hover:bg-white/10 ${wrap ? 'whitespace-pre-wrap break-words' : 'overflow-x-auto whitespace-pre'}`} onClick={() => openFile(result.path, result.line)}><span className="w-10 shrink-0 text-right text-[var(--accent-strong)]">{result.line}</span><span className="min-w-0">{highlight(result)}</span></button>)}</div></section>)}</div> : <div className="grid place-items-center gap-2 p-10 text-center text-sm text-[var(--muted)]"><FileSearch size={24} />No matches.</div>}
      </div> : <div className="grid place-items-center gap-2 p-10 text-center text-sm text-[var(--muted)]"><SearchIcon size={24} />Results appear here. Search honors .aiignore, .gitignore, and secret patterns.</div>}
    </div>
  </section>;
}
