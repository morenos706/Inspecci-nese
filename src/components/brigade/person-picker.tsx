"use client";

import { useEffect, useRef, useState } from "react";
import { Input } from "@/components/ui/input";

interface Result {
  id: string;
  name: string;
  detail: string;
}

/**
 * Selector de persona con búsqueda en el servidor (escala a miles de personas).
 * Envía `name` con el ID elegido.
 */
export function PersonPicker({ name, initial, invalid }: { name: string; initial?: { id: string; name: string }; invalid?: boolean }) {
  const [query, setQuery] = useState(initial?.name ?? "");
  const [selected, setSelected] = useState(initial ?? null);
  const [results, setResults] = useState<Result[]>([]);
  const [open, setOpen] = useState(false);
  const boxRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (selected && query === selected.name) return;
    if (query.trim().length < 2) return;
    const controller = new AbortController();
    const t = setTimeout(async () => {
      try {
        const res = await fetch(`/api/people/search?q=${encodeURIComponent(query)}`, { signal: controller.signal });
        if (res.ok) {
          setResults(await res.json());
          setOpen(true);
        }
      } catch {
        // búsqueda cancelada o sin conexión
      }
    }, 250);
    return () => {
      clearTimeout(t);
      controller.abort();
    };
  }, [query, selected]);

  useEffect(() => {
    const close = (e: MouseEvent) => {
      if (boxRef.current && !boxRef.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);

  return (
    <div className="relative" ref={boxRef}>
      <input type="hidden" name={name} value={selected?.id ?? ""} />
      <Input
        value={query}
        aria-invalid={invalid || undefined}
        placeholder="Escribe nombre, documento o correo"
        autoComplete="off"
        role="combobox"
        aria-expanded={open}
        aria-controls={`${name}-results`}
        onChange={(e) => {
          setQuery(e.target.value);
          setSelected(null);
        }}
        onFocus={() => results.length && setOpen(true)}
      />
      {open && (
        <ul id={`${name}-results`} role="listbox" className="absolute z-20 mt-1 max-h-72 w-full overflow-auto rounded-lg border border-border bg-surface shadow-lg">
          {results.length === 0 ? (
            <li className="px-3 py-2 text-sm text-subtle">Sin resultados. Registra primero la persona en Personas.</li>
          ) : (
            results.map((r) => (
              <li key={r.id} role="option" aria-selected={selected?.id === r.id}>
                <button
                  type="button"
                  className="block w-full px-3 py-2 text-left text-sm hover:bg-surface-muted"
                  onClick={() => {
                    setSelected({ id: r.id, name: r.name });
                    setQuery(r.name);
                    setOpen(false);
                  }}
                >
                  <span className="font-medium">{r.name}</span>
                  {r.detail && <span className="block text-xs text-subtle">{r.detail}</span>}
                </button>
              </li>
            ))
          )}
        </ul>
      )}
    </div>
  );
}
