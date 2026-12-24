// @ts-nocheck
import {
  Fragment,
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactNode,
} from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown, Search } from 'lucide-react';

export type SelectSize = 'sm' | 'md' | 'lg';

export interface SelectOption {
  value: string;
  label: ReactNode;
  hint?: ReactNode;
  group?: string;
  disabled?: boolean;
}

export interface SelectProps {
  value: string;
  onChange: (value: string) => void;
  options: readonly SelectOption[];
  id?: string;
  placeholder?: string;
  disabled?: boolean;
  searchable?: boolean;
  searchPlaceholder?: string;
  filter?: (option: SelectOption, query: string) => boolean;
  size?: SelectSize;
  className?: string;
  menuClassName?: string;
  title?: string;
  'aria-label'?: string;
  'aria-labelledby'?: string;
  emptyText?: string;
  onOpenChange?: (open: boolean) => void;
  onSearch?: (query: string) => void;
  maxMenuHeight?: number;
}

const TYPEAHEAD_RESET_MS = 600;

function optionText(option: SelectOption): string {
  if (typeof option.label === 'string' || typeof option.label === 'number') return String(option.label);
  return option.value;
}

function defaultFilter(option: SelectOption, query: string): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  if (optionText(option).toLowerCase().includes(q)) return true;
  if (option.value.toLowerCase().includes(q)) return true;
  return typeof option.hint === 'string' && option.hint.toLowerCase().includes(q);
}

export function Select({
  value,
  onChange,
  options,
  id,
  placeholder = 'Select…',
  disabled = false,
  searchable = false,
  searchPlaceholder = 'Search…',
  filter,
  size = 'md',
  className = '',
  menuClassName = '',
  title,
  'aria-label': ariaLabel,
  'aria-labelledby': ariaLabelledBy,
  emptyText = 'No options',
  onOpenChange,
  onSearch,
  maxMenuHeight = 320,
}: SelectProps) {
  const reactId = useId().replace(/:/g, '');
  const triggerId = id || `${reactId}-trigger`;
  const listboxId = `${reactId}-listbox`;
  const optionId = (index: number) => `${reactId}-opt-${index}`;

  const rootRef = useRef<HTMLButtonElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const searchRef = useRef<HTMLInputElement | null>(null);
  const optionRefs = useRef<Array<HTMLLIElement | null>>([]);
  const typeaheadRef = useRef<{ text: string; at: number }>({ text: '', at: 0 });

  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(-1);
  const [menuStyle, setMenuStyle] = useState<CSSProperties>({});

  const selected = useMemo(
    () => options.find((option) => option.value === value),
    [options, value],
  );

  const filtered = useMemo(() => {
    if (!searchable || !query.trim()) return options;
    const matcher = filter || defaultFilter;
    return options.filter((option) => matcher(option, query));
  }, [filter, options, query, searchable]);

  const filteredRef = useRef(filtered);
  filteredRef.current = filtered;
  const valueRef = useRef(value);
  valueRef.current = value;

  const firstEnabledIndex = useCallback(
    (list: readonly SelectOption[], from = 0): number => {
      for (let i = from; i < list.length; i += 1) {
        if (!list[i]?.disabled) return i;
      }
      return -1;
    },
    [],
  );

  const closeMenu = useCallback(
    (refocus: boolean) => {
      setOpen(false);
      setQuery('');
      onOpenChange?.(false);
      if (refocus) rootRef.current?.focus({ preventScroll: true });
    },
    [onOpenChange],
  );

  const openMenu = useCallback(() => {
    if (disabled) return;
    setOpen(true);
    setQuery('');
    onOpenChange?.(true);
  }, [disabled, onOpenChange]);

  const positionMenu = useCallback(() => {
    const trigger = rootRef.current;
    if (!trigger) return;
    const rect = trigger.getBoundingClientRect();
    const gap = 6;
    const viewportH = window.innerHeight;
    const viewportW = window.innerWidth;
    const spaceBelow = viewportH - rect.bottom - gap;
    const spaceAbove = rect.top - gap;
    const openAbove = spaceBelow < 180 && spaceAbove > spaceBelow;
    const height = Math.min(maxMenuHeight, Math.max(140, openAbove ? spaceAbove : spaceBelow));
    const width = Math.min(Math.max(rect.width, 170), Math.max(140, viewportW - 16));
    const left = Math.min(Math.max(8, rect.left), Math.max(8, viewportW - width - 8));
    const style: CSSProperties = {
      position: 'fixed',
      left,
      width,
      maxHeight: height,
      zIndex: 1000,
    };
    if (openAbove) {
      style.bottom = Math.max(8, viewportH - rect.top + gap);
    } else {
      style.top = rect.bottom + gap;
    }
    setMenuStyle(style);
  }, [maxMenuHeight]);

  useLayoutEffect(() => {
    if (open) positionMenu();
  }, [open, positionMenu]);

  useEffect(() => {
    if (!open) return undefined;
    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target as Node | null;
      if (!target) return;
      if (rootRef.current?.contains(target) || menuRef.current?.contains(target)) return;
      closeMenu(false);
    };
    const handleScroll = (event: Event) => {
      const target = event.target as Node | null;
      if (target && menuRef.current?.contains(target)) return;
      positionMenu();
    };
    const handleResize = () => positionMenu();
    document.addEventListener('pointerdown', handlePointerDown, true);
    window.addEventListener('scroll', handleScroll, true);
    window.addEventListener('resize', handleResize);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown, true);
      window.removeEventListener('scroll', handleScroll, true);
      window.removeEventListener('resize', handleResize);
    };
  }, [closeMenu, open, positionMenu]);

  useEffect(() => {
    if (!open) return;
    const list = filteredRef.current;
    const selectedIndex = list.findIndex((option) => option.value === valueRef.current && !option.disabled);
    setActiveIndex(selectedIndex >= 0 ? selectedIndex : firstEnabledIndex(list));
  }, [firstEnabledIndex, open, query]);

  useEffect(() => {
    if (!open || !searchable) return undefined;
    const timer = window.setTimeout(() => searchRef.current?.focus({ preventScroll: true }), 0);
    return () => window.clearTimeout(timer);
  }, [open, searchable]);

  useEffect(() => {
    if (!open) return;
    const el = optionRefs.current[activeIndex];
    if (el) el.scrollIntoView({ block: 'nearest' });
  }, [activeIndex, open]);

  const moveActive = useCallback(
    (delta: 1 | -1) => {
      setActiveIndex((current) => {
        const count = filtered.length;
        if (count === 0) return -1;
        let next = current;
        for (let step = 0; step < count; step += 1) {
          next = (next + delta + count) % count;
          if (!filtered[next]?.disabled) return next;
        }
        return current;
      });
    },
    [filtered],
  );

  const commit = useCallback(
    (index: number) => {
      const option = filtered[index];
      if (!option || option.disabled) return;
      onChange(option.value);
      closeMenu(true);
    },
    [closeMenu, filtered, onChange],
  );

  const handleTypeahead = useCallback(
    (char: string) => {
      const now = Date.now();
      const state = typeaheadRef.current;
      state.text = now - state.at > TYPEAHEAD_RESET_MS ? char : `${state.text}${char}`;
      state.at = now;
      const needle = state.text.toLowerCase();
      const match = filtered.findIndex(
        (option) => !option.disabled && optionText(option).toLowerCase().startsWith(needle),
      );
      if (match >= 0) setActiveIndex(match);
    },
    [filtered],
  );

  const focusEdge = useCallback(
    (edge: 'first' | 'last') => {
      if (filtered.length === 0) return;
      if (edge === 'first') {
        setActiveIndex(firstEnabledIndex(filtered));
        return;
      }
      for (let i = filtered.length - 1; i >= 0; i -= 1) {
        if (!filtered[i]?.disabled) {
          setActiveIndex(i);
          return;
        }
      }
    },
    [filtered, firstEnabledIndex],
  );

  const handleListKeys = useCallback(
    (event: ReactKeyboardEvent<HTMLElement>) => {
      const { key } = event;
      if (key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        closeMenu(true);
        return;
      }
      if (key === 'Tab') {
        closeMenu(false);
        return;
      }
      if (key === 'ArrowDown') {
        event.preventDefault();
        moveActive(1);
        return;
      }
      if (key === 'ArrowUp') {
        event.preventDefault();
        moveActive(-1);
        return;
      }
      if (key === 'Home') {
        event.preventDefault();
        focusEdge('first');
        return;
      }
      if (key === 'End') {
        event.preventDefault();
        focusEdge('last');
        return;
      }
      if (key === 'Enter') {
        event.preventDefault();
        if (activeIndex >= 0) commit(activeIndex);
        return;
      }
      if (key === ' ' && !searchable) {
        event.preventDefault();
        if (activeIndex >= 0) commit(activeIndex);
        return;
      }
      if (key.length === 1 && !searchable && !event.metaKey && !event.ctrlKey && !event.altKey) {
        handleTypeahead(key);
      }
    },
    [activeIndex, closeMenu, commit, focusEdge, handleTypeahead, moveActive, searchable],
  );

  const handleTriggerKeyDown = useCallback(
    (event: ReactKeyboardEvent<HTMLButtonElement>) => {
      if (disabled) return;
      if (open) {
        handleListKeys(event);
        return;
      }
      const { key } = event;
      if (key === 'ArrowDown' || key === 'ArrowUp' || key === 'Enter' || key === ' ') {
        event.preventDefault();
        openMenu();
      }
    },
    [disabled, handleListKeys, open, openMenu],
  );

  const activeOptionId =
    open && activeIndex >= 0 && filtered[activeIndex] ? optionId(activeIndex) : undefined;

  const menu =
    open && typeof document !== 'undefined'
      ? createPortal(
          <div
            ref={menuRef}
            className={`aisc-select-menu ${menuClassName}`.trim()}
            style={menuStyle}
          >
            {searchable && (
              <div className="aisc-select-search">
                <Search size={13} aria-hidden="true" />
                <input
                  ref={searchRef}
                  className="aisc-select-search-input"
                  value={query}
                  placeholder={searchPlaceholder}
                  aria-label={searchPlaceholder}
                  autoComplete="off"
                  spellCheck={false}
                  onChange={(event) => {
                    setQuery(event.target.value);
                    onSearch?.(event.target.value);
                  }}
                  onKeyDown={handleListKeys}
                />
              </div>
            )}
            {filtered.length === 0 ? (
              <div className="aisc-select-empty">{emptyText}</div>
            ) : (
              <ul
                className="aisc-select-list"
                role="listbox"
                id={listboxId}
                aria-label={ariaLabel}
                aria-labelledby={ariaLabelledBy}
              >
                {filtered.map((option, index) => {
                  const previousGroup = index > 0 ? filtered[index - 1]?.group : undefined;
                  const showGroup = Boolean(option.group) && option.group !== previousGroup;
                  const isSelected = option.value === value;
                  const isActive = index === activeIndex;
                  const stateClass = [
                    'aisc-select-option',
                    isActive ? 'is-active' : '',
                    isSelected ? 'is-selected' : '',
                    option.disabled ? 'is-disabled' : '',
                  ]
                    .filter(Boolean)
                    .join(' ');
                  return (
                    <Fragment key={`${option.value}:${index}`}>
                      {showGroup && (
                        <li className="aisc-select-group" role="presentation">
                          {option.group}
                        </li>
                      )}
                      <li
                        ref={(el) => {
                          optionRefs.current[index] = el;
                        }}
                        id={optionId(index)}
                        className={stateClass}
                        role="option"
                        aria-selected={isSelected}
                        aria-disabled={option.disabled || undefined}
                        onPointerMove={() => {
                          if (!option.disabled && index !== activeIndex) setActiveIndex(index);
                        }}
                        onClick={() => commit(index)}
                      >
                        <span className="aisc-select-check-slot" aria-hidden="true">
                          {isSelected ? <Check size={13} /> : null}
                        </span>
                        <span className="aisc-select-option-label">{option.label}</span>
                        {option.hint ? (
                          <span className="aisc-select-option-hint">{option.hint}</span>
                        ) : null}
                      </li>
                    </Fragment>
                  );
                })}
              </ul>
            )}
          </div>,
          document.body,
        )
      : null;

  return (
    <>
      <button
        ref={rootRef}
        type="button"
        id={triggerId}
        className={[
          'aisc-select',
          `aisc-select--${size}`,
          open ? 'is-open' : '',
          className,
        ]
          .filter(Boolean)
          .join(' ')}
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listboxId}
        aria-activedescendant={activeOptionId}
        aria-label={ariaLabel}
        aria-labelledby={ariaLabelledBy}
        title={title}
        disabled={disabled}
        onClick={() => {
          if (open) closeMenu(true);
          else openMenu();
        }}
        onKeyDown={handleTriggerKeyDown}
      >
        <span className={`aisc-select-value ${selected ? '' : 'is-placeholder'}`.trim()}>
          {selected ? selected.label : value ? value : placeholder}
        </span>
        {selected?.hint ? <span className="aisc-select-hint">{selected.hint}</span> : null}
        <ChevronDown size={14} className="aisc-select-chevron" aria-hidden="true" />
      </button>
      {menu}
    </>
  );
}

export default Select;
