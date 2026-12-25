import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Check, Clipboard, Loader2, Pin, Plus, RefreshCw, Search, Trash2, X } from 'lucide-react';
import { del, get, patch, post, StudioApiError } from '../lib/api';
import { useStudioTopic } from '../lib/events';
import { useClipboard } from '../lib/clipboard';

type NoteScope = 'project' | 'global';
interface Note { id: string; scope: NoteScope; title: string; content: string; pinned?: boolean; created?: string; updated?: string; }
interface NotesResponse { notes: Note[]; }

const MAX_TITLE = 200;
const MAX_BODY = 50000;
const inputClass = 'w-full rounded-lg border border-[var(--line)] bg-[var(--surface-raised)] px-3 py-2.5 text-[var(--text)] outline-none transition focus:border-[var(--accent)] focus:ring-4 focus:ring-[color-mix(in_srgb,var(--accent)_17%,transparent)]';

function errorText(error: unknown): string {
  return error instanceof StudioApiError ? `${error.message}${error.hint ? ` — ${error.hint}` : ''}` : 'Unable to update notes.';
}

export function NotesView() {
  const [scope, setScope] = useState<NoteScope>('project');
  const [notes, setNotes] = useState<Note[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [filter, setFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState<'saved' | 'unsaved' | 'error'>('saved');
  const [error, setError] = useState('');
  const [mobileEditing, setMobileEditing] = useState(false);
  const { copyWithFallback } = useClipboard();
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const selected = notes.find((note) => note.id === selectedId) || null;

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const response = await get<NotesResponse>(`/api/notes?scope=${scope}`);
      setNotes(response.notes || []);
      setSelectedId((current) => current && response.notes.some((note) => note.id === current) ? current : null);
    } catch (cause) {
      setError(errorText(cause));
    } finally {
      setLoading(false);
    }
  }, [scope]);

  useEffect(() => { void load(); }, [load]);
  useStudioTopic(['notes', 'profile'], () => {
    if (status !== 'unsaved') void load();
  });

  const shownNotes = useMemo(() => {
    const query = filter.trim().toLowerCase();
    return query ? notes.filter((note) => `${note.title} ${note.content}`.toLowerCase().includes(query)) : notes;
  }, [filter, notes]);

  const save = useCallback(async (note: Note, nextTitle: string, nextContent: string) => {
    if (nextTitle.length > MAX_TITLE || nextContent.length > MAX_BODY) {
      setStatus('error');
      setError(nextTitle.length > MAX_TITLE ? `Titles must be ${MAX_TITLE} characters or fewer.` : `Note content must be ${MAX_BODY.toLocaleString()} characters or fewer.`);
      return;
    }
    setSaving(true);
    setStatus('unsaved');
    try {
      const saved = await patch<Note>(`/api/notes/${note.id}`, { scope, title: nextTitle, content: nextContent });
      setNotes((current) => current.map((item) => item.id === note.id ? { ...item, ...saved } : item));
      setStatus('saved');
      setError('');
    } catch (cause) {
      setStatus('error');
      setError(errorText(cause));
    } finally {
      setSaving(false);
    }
  }, [scope]);

  const scheduleSave = useCallback((nextTitle: string, nextContent: string) => {
    if (!selected) return;
    setStatus('unsaved');
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(() => { void save(selected, nextTitle, nextContent); }, 800);
  }, [save, selected]);

  useEffect(() => () => { if (saveTimer.current) clearTimeout(saveTimer.current); }, []);

  const selectNote = (note: Note) => {
    if (saveTimer.current) clearTimeout(saveTimer.current);
    setSelectedId(note.id);
    setTitle(note.title || '');
    setContent(note.content || '');
    setStatus('saved');
    setError('');
    setMobileEditing(true);
  };

  const createNote = async () => {
    setError('');
    try {
      const note = await post<Note>('/api/notes', { scope, title: '', content: '' });
      setNotes((current) => [note, ...current]);
      selectNote(note);
      setTitle('');
      setContent('');
    } catch (cause) {
      setError(errorText(cause));
    }
  };

  const deleteNote = async () => {
    if (!selected || !window.confirm(`Delete "${selected.title || 'Untitled'}" permanently?`)) return;
    if (saveTimer.current) clearTimeout(saveTimer.current);
    try {
      await del(`/api/notes/${selected.id}?scope=${scope}`);
      setNotes((current) => current.filter((note) => note.id !== selected.id));
      setSelectedId(null);
      setTitle('');
      setContent('');
      setMobileEditing(false);
    } catch (cause) {
      setError(errorText(cause));
    }
  };

  const togglePin = async () => {
    if (!selected) return;
    const pinned = !selected.pinned;
    setNotes((current) => current.map((note) => note.id === selected.id ? { ...note, pinned } : note));
    try {
      const saved = await patch<Note>(`/api/notes/${selected.id}`, { scope, pinned });
      setNotes((current) => current.map((note) => note.id === selected.id ? { ...note, ...saved } : note));
    } catch (cause) {
      setNotes((current) => current.map((note) => note.id === selected.id ? { ...note, pinned: !pinned } : note));
      setError(errorText(cause));
    }
  };

  const copyNote = async () => {
    if (!selected) return;
    if (!content.trim()) {
      setError('This note is empty — nothing to copy.');
      return;
    }
    setError('');
    const ok = await copyWithFallback(content, 'Note copied to clipboard');
    if (!ok) setError('Unable to copy this note to the clipboard.');
  };

  const statusLabel = status === 'saved' ? 'Saved' : status === 'unsaved' ? 'Unsaved' : 'Save failed';
  const displayTitle = selected ? title : '';
  const displayContent = selected ? content : '';

  return <section className="flex h-full min-h-0 flex-col" aria-labelledby="notes-title">
    <h1 id="notes-title" className="sr-only">Notes</h1>

    {error && <div className="mb-3 flex items-center gap-2 rounded-lg border border-pink-400/40 bg-pink-400/10 px-3 py-2.5 text-sm text-pink-200" role="alert"><X size={16} />{error}</div>}

    <div className="grid flex-1 min-h-0 overflow-hidden rounded-2xl border border-[var(--line)] bg-[var(--surface-raised)] lg:grid-cols-[280px_minmax(0,1fr)]">
      <aside className={`${mobileEditing ? 'hidden lg:flex' : 'flex'} min-h-0 min-w-0 flex-col border-b border-[var(--line)] lg:border-b-0 lg:border-r`} aria-label="Notes list">
        <div className="flex items-center gap-1 border-b border-[var(--line)] p-3">
          {(['project', 'global'] as NoteScope[]).map((value) => <button key={value} className={`flex-1 rounded-md px-2 py-2 text-xs font-semibold capitalize transition ${scope === value ? 'bg-[color-mix(in_srgb,var(--accent)_16%,transparent)] text-[var(--accent-strong)]' : 'text-[var(--muted)] hover:bg-white/10'}`} aria-pressed={scope === value} onClick={() => { setScope(value); setSelectedId(null); setMobileEditing(false); }}>{value}</button>)}
          <button className="ml-1 shrink-0 rounded-md border border-[var(--line)] p-2 text-[var(--muted)] transition hover:bg-white/10 disabled:opacity-50" onClick={() => void load()} aria-label="Refresh notes" disabled={loading}><RefreshCw size={15} className={loading ? 'animate-spin' : ''} /></button>
        </div>
        <div className="flex gap-2 border-b border-[var(--line)] p-3">
          <button className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-[var(--accent)] px-2.5 py-2 text-xs font-semibold text-black hover:bg-[var(--accent-strong)]" onClick={() => void createNote()}><Plus size={15} />New note</button>
        </div>
        <label className="relative m-3 mt-0 block">
          <Search size={15} className="pointer-events-none absolute left-3 top-2.5 text-[var(--muted)]" />
          <input className={`${inputClass} pl-9 text-xs`} type="search" value={filter} onChange={(event) => setFilter(event.target.value)} placeholder="Search notes…" aria-label="Search notes" />
        </label>
        <div className="grid gap-1 overflow-y-auto px-2 pb-3" role="list" aria-label="Notes">
          {loading ? <div className="flex items-center gap-2 p-3 text-xs text-[var(--muted)]"><Loader2 size={14} className="animate-spin" />Loading…</div> : shownNotes.length ? shownNotes.map((note) => <button key={note.id} role="listitem" aria-current={note.id === selectedId} onClick={() => selectNote(note)} className={`grid gap-1 rounded-lg p-3 text-left transition ${note.id === selectedId ? 'bg-[color-mix(in_srgb,var(--accent)_14%,transparent)]' : 'hover:bg-white/10'}`}><span className="flex items-center gap-1.5 truncate text-sm font-semibold text-[var(--text)]">{note.pinned && <Pin size={12} className="shrink-0 text-[var(--accent-strong)]" />}{note.title || 'Untitled'}</span><span className="line-clamp-2 text-xs text-[var(--muted)]">{note.content.replace(/\s+/g, ' ').trim() || 'Empty note'}</span></button>) : <div className="p-4 text-center text-xs text-[var(--muted)]">{filter ? 'No notes match your search.' : 'No notes yet.'}</div>}
        </div>
      </aside>

      <main className={`${mobileEditing ? 'flex' : 'hidden lg:flex'} min-w-0 flex-col`}>
        {selected ? <><div className="flex items-center gap-2 border-b border-[var(--line)] p-3"><button className="rounded-lg border border-[var(--line)] px-2.5 py-1.5 text-xs text-[var(--muted)] hover:bg-white/10 lg:hidden" onClick={() => setMobileEditing(false)}>← Notes</button><input className="min-w-0 flex-1 bg-transparent px-1 text-lg font-semibold text-[var(--text)] outline-none" value={displayTitle} maxLength={MAX_TITLE} onChange={(event) => { const value = event.target.value; setTitle(value); scheduleSave(value, displayContent); }} aria-label="Note title" placeholder="Note title" /><span className={`shrink-0 text-xs ${status === 'error' ? 'text-pink-200' : 'text-[var(--muted)]'}`} role="status" aria-live="polite">{saving && <Loader2 size={13} className="mr-1 inline animate-spin" />}{statusLabel}</span></div><div className="flex flex-wrap items-center gap-2 border-b border-[var(--line)] p-3"><button type="button" className="inline-flex items-center gap-1.5 rounded-md border border-[var(--line)] px-2.5 py-1.5 text-xs text-[var(--muted)] hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-50" disabled={!displayContent.trim()} title="Copy note content" onClick={() => void copyNote()}><Clipboard size={14} />Copy</button><button className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs hover:bg-white/10 ${selected.pinned ? 'border-[var(--accent)]/40 text-[var(--accent-strong)]' : 'border-[var(--line)] text-[var(--muted)]'}`} onClick={() => void togglePin()}><Pin size={14} />{selected.pinned ? 'Unpin' : 'Pin'}</button><button className="ml-auto inline-flex items-center gap-1.5 rounded-md border border-pink-400/30 px-2.5 py-1.5 text-xs text-pink-200 hover:bg-pink-400/10" onClick={() => void deleteNote()}><Trash2 size={14} />Delete</button></div><textarea className="flex-1 min-h-0 resize-none bg-transparent p-4 font-mono text-sm leading-relaxed text-[var(--text)] outline-none placeholder:text-[var(--muted)]" value={displayContent} maxLength={MAX_BODY} onChange={(event) => { const value = event.target.value; setContent(value); scheduleSave(displayTitle, value); }} placeholder="Write in plain text or Markdown…" aria-label="Note content" /></> : <div className="grid flex-1 place-items-center p-8 text-center"><div><h2 className="text-base font-semibold text-[var(--text)]">No note selected.</h2><p className="mt-1 text-sm text-[var(--muted)]">Pick a note from the list, or create a new one.</p><button className="mt-4 inline-flex items-center gap-2 rounded-lg bg-[var(--accent)] px-3 py-2 text-sm font-semibold text-black hover:bg-[var(--accent-strong)]" onClick={() => void createNote()}><Plus size={16} />New note</button></div></div>}
      </main>
    </div>
  </section>;
}
