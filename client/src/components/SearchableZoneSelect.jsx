import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Building2, ChevronDown, Search, X } from 'lucide-react';

export default function SearchableZoneSelect({
  value,
  onChange,
  groups = [],
  placeholder = 'Search Panchayat / Town / Block (EN or தமிழ்)...',
  fallbackLabel = '-- Select Panchayat / Zone --',
  variant = 'form', // 'form' | 'amber-pill' | 'orange-pill'
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const wrapperRef = useRef(null);
  const inputRef = useRef(null);

  useEffect(() => {
    function handleClickOutside(e) {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target)) {
        setOpen(false);
      }
    }
    function handleKeyDown(e) {
      if (e.key === 'Escape') setOpen(false);
    }
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  useEffect(() => {
    if (open) {
      setTimeout(() => inputRef.current?.focus(), 20);
    } else {
      setQuery('');
    }
  }, [open]);

  const selectedOption = useMemo(() => {
    for (const g of groups) {
      const found = (g.options || []).find((o) => o.zoneId === value);
      if (found) return found;
    }
    return null;
  }, [groups, value]);

  const filteredGroups = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return groups;
    return groups
      .map((g) => ({
        ...g,
        options: (g.options || []).filter((o) => {
          const hay = `${o.name || ''} ${o.subLabel || ''} ${o.searchText || ''}`.toLowerCase();
          return hay.includes(q) || (o.name || '').includes(query.trim());
        }),
      }))
      .filter((g) => g.options.length > 0);
  }, [groups, query]);

  const buttonStyles =
    variant === 'orange-pill'
      ? 'w-full sm:w-auto sm:max-w-[280px] bg-[#fbf4ee] border-[#e4ccb9] text-[#4b3425] px-3 py-2 rounded-xl text-xs font-semibold'
      : variant === 'amber-pill'
      ? 'w-full sm:w-auto sm:max-w-[260px] bg-[#faf6ee] border-[#e6d7be] text-[#4b3425] px-3 py-2 rounded-xl text-xs font-semibold'
      : 'w-full px-3 py-2 rounded-xl border-[#d9d1c3] bg-white text-sm font-medium text-[#1a1917]';

  const dropdownAlign =
    variant === 'form'
      ? 'left-0 right-0 w-full'
      : 'left-0 w-[min(92vw,340px)]';

  return (
    <div ref={wrapperRef} className={`relative ${variant === 'form' ? 'w-full' : 'w-full sm:w-auto max-w-full'}`}>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className={`border flex items-center justify-between gap-2 text-left transition hover:border-teal-400 focus:outline-none focus:ring-2 focus:ring-teal-500/30 ${buttonStyles}`}
      >
        <span className="flex items-center gap-1.5 min-w-0 truncate">
          {variant !== 'form' && (
            <Building2
              className={`w-3.5 h-3.5 shrink-0 ${
                variant === 'amber-pill' ? 'text-amber-700' : 'text-orange-700'
              }`}
            />
          )}
          <span className="truncate">{selectedOption?.name || fallbackLabel}</span>
        </span>
        <ChevronDown
          className={`w-4 h-4 shrink-0 opacity-70 transition-transform ${open ? 'rotate-180' : ''}`}
        />
      </button>

      {open && (
        <div
          className={`absolute z-50 mt-1.5 bg-white rounded-2xl border border-slate-200 shadow-xl overflow-hidden ${dropdownAlign}`}
        >
          <div className="p-2 border-b border-slate-100 bg-slate-50 flex items-center gap-2">
            <Search className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            <input
              ref={inputRef}
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={placeholder}
              className="w-full min-w-0 bg-transparent text-xs text-slate-900 placeholder-slate-400 focus:outline-none"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                className="p-0.5 text-slate-400 hover:text-slate-700"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="max-h-64 overflow-y-auto divide-y divide-slate-100">
            {filteredGroups.length === 0 ? (
              <div className="p-4 text-center text-xs text-slate-500">
                No matching Panchayat found for &quot;{query}&quot;
              </div>
            ) : (
              filteredGroups.map((group) => (
                <div key={group.label} className="py-1">
                  <div className="px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-slate-500 bg-slate-50/80 sticky top-0">
                    {group.label}
                  </div>
                  {group.options.map((opt) => {
                    const active = opt.zoneId === value;
                    return (
                      <button
                        key={opt.zoneId}
                        type="button"
                        onClick={() => {
                          onChange(opt.zoneId, opt.name);
                          setOpen(false);
                        }}
                        className={`w-full text-left px-3 py-2 text-xs flex flex-col gap-0.5 transition ${
                          active
                            ? 'bg-teal-50 text-teal-900 font-bold'
                            : 'text-slate-800 hover:bg-slate-50'
                        }`}
                      >
                        <span className="break-words">{opt.name}</span>
                        {opt.subLabel && (
                          <span className="text-[10px] text-slate-500 font-normal">
                            {opt.subLabel}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
