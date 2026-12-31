import { useEffect, useMemo, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Search } from 'lucide-react';
import { apiPage, type Security } from './api';
import { useBasket } from './live';
import { securityLink } from './ui';
import { mergeSuggestions, type Suggestion } from './search';


function useDebounced<T>(value: T, ms: number): T {
  const [state, setState] = useState(value);
  useEffect(() => { const timer = setTimeout(() => setState(value), ms); return () => clearTimeout(timer); }, [value, ms]);
  return state;
}

export function SearchBox() {
  const [term, setTerm] = useState('');
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [picked, setPicked] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const debounced = useDebounced(term.trim(), 250);
  const system = useQuery({ queryKey: ['search', debounced], enabled: debounced.length >= 1, staleTime: 1_800_000, queryFn: ({ signal }) => apiPage<Security>('securities', [], { search: debounced, size: 8 }, signal) });
  const hose = useBasket(open ? 'HOSE' : null); const hnx = useBasket(open ? 'HNX' : null); const upcom = useBasket(open ? 'UPCOM' : null);
  // Results of an older term must neither be listed nor opened while the new one is still loading.
  const settled = debounced === term.trim() && !system.isFetching;
  const items = useMemo(() => mergeSuggestions(term, settled ? system.data?.items || [] : [], { HOSE: hose.data, HNX: hnx.data, UPCOM: upcom.data }), [term, settled, system.data, hose.data, hnx.data, upcom.data]);
  // The same ticker on two exchanges is a choice for the user, not for Enter.
  const ambiguous = items.filter(item => item.symbol === term.trim().toUpperCase()).length > 1;
  const target = settled && (picked || !ambiguous) ? items[active] : undefined;

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement;
      if (event.key === '/' && !['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) { event.preventDefault(); input.current?.focus(); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const go = (item?: Suggestion) => {
    const value = term.trim();
    if (item) window.location.hash = securityLink(item.symbol, item.exchange).slice(1);
    else if (value) window.location.hash = '/securities?search=' + encodeURIComponent(value);
    setOpen(false); setTerm(''); input.current?.blur();
  };

  return <form className="search-box" role="search" onSubmit={event => { event.preventDefault(); go(term.trim() ? target : undefined); }}>
    <Search size={17} />
    <input ref={input} aria-label="Tìm kiếm toàn cục" aria-expanded={open && items.length > 0} aria-controls="search-suggestions" aria-autocomplete="list" aria-activedescendant={open && items[active] ? 'search-option-' + active : undefined} role="combobox" autoComplete="off"
      placeholder="Tìm mã hoặc doanh nghiệp… (phím /)" value={term}
      onChange={event => { setTerm(event.target.value); setOpen(true); setActive(0); setPicked(false); }}
      onFocus={() => setOpen(true)} onBlur={() => setTimeout(() => setOpen(false), 150)}
      onKeyDown={event => {
        if (event.key === 'ArrowDown') { event.preventDefault(); setPicked(true); setActive(i => Math.min(i + 1, Math.max(items.length - 1, 0))); }
        else if (event.key === 'ArrowUp') { event.preventDefault(); setPicked(true); setActive(i => Math.max(i - 1, 0)); }
        else if (event.key === 'Escape') { setOpen(false); input.current?.blur(); }
      }} />
    <button type="submit">Tìm</button>
    {open && term.trim() && <ul id="search-suggestions" className="suggestions" role="listbox">
      {items.length ? items.map((item, i) => <li key={item.exchange + item.symbol} id={'search-option-' + i} role="option" aria-selected={i === active}>
        <button type="button" tabIndex={-1} className={i === active ? 'active' : ''} onMouseDown={event => event.preventDefault()} onClick={() => go(item)} onMouseEnter={() => { setActive(i); setPicked(true); }}>
          <strong>{item.symbol}</strong><span className="exchange">{item.exchange}</span><span className="name">{item.name || (item.inSystem ? '' : 'Chỉ có giá trực tiếp')}</span>
        </button></li>)
        : <li className="empty">{!settled ? 'Đang tìm…' : system.isError ? 'Chưa tìm được trong hệ thống. Kiểm tra kết nối rồi thử lại.' : 'Không có mã phù hợp. Nhấn Enter để tìm theo tên.'}</li>}
    </ul>}
  </form>;
}
