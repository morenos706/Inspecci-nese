"use client";

import { Select } from "@/components/ui/input";

const MONTHS = ["Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio", "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre"];
const pad = (n: number) => String(n).padStart(2, "0");
const lastDay = (y: number, m: number) => new Date(Date.UTC(y, m, 0)).getUTCDate();

/** Año y mes que representan exactamente el rango from–to (o vacío si es un rango personalizado). */
export function periodOf(from: string, to: string, today: string): { year: string; month: string } {
  const y = Number(from.slice(0, 4));
  const yearEnd = `${y}-12-31` < today ? `${y}-12-31` : today;
  if (from === `${y}-01-01` && to === yearEnd) return { year: String(y), month: "" };
  const m = Number(from.slice(5, 7));
  const monthEnd = `${y}-${pad(m)}-${pad(lastDay(y, m))}`;
  if (from === `${y}-${pad(m)}-01` && to === (monthEnd < today ? monthEnd : today)) return { year: String(y), month: String(m) };
  return { year: "", month: "" };
}

/**
 * Selección rápida de año y mes para el dashboard: escribe el rango en los
 * campos Desde / Hasta del mismo formulario y lo envía.
 */
export function PeriodPicker({ from, to, today }: { from: string; to: string; today: string }) {
  const current = periodOf(from, to, today);
  const thisYear = Number(today.slice(0, 4));
  const years = Array.from({ length: 6 }, (_, i) => thisYear - i);

  function apply(form: HTMLFormElement | null, year: string, month: string) {
    if (!form || !year) return;
    const y = Number(year);
    let start = `${y}-01-01`;
    let end = `${y}-12-31`;
    if (month) {
      const m = Number(month);
      start = `${y}-${pad(m)}-01`;
      end = `${y}-${pad(m)}-${pad(lastDay(y, m))}`;
    }
    if (start > today) return;
    if (end > today) end = today;
    (form.elements.namedItem("from") as HTMLInputElement).value = start;
    (form.elements.namedItem("to") as HTMLInputElement).value = end;
    form.requestSubmit();
  }

  return (
    <>
      <Select
        aria-label="Año"
        className="h-10"
        defaultValue={current.year}
        onChange={(e) => apply(e.currentTarget.form, e.currentTarget.value, "")}
      >
        <option value="">Año: {current.year ? "" : "personalizado"}</option>
        {years.map((y) => (
          <option key={y} value={y}>
            Año {y}
          </option>
        ))}
      </Select>
      <Select
        aria-label="Mes"
        className="h-10"
        defaultValue={current.month}
        onChange={(e) => apply(e.currentTarget.form, current.year || String(thisYear), e.currentTarget.value)}
      >
        <option value="">Mes: todo el año</option>
        {MONTHS.map((name, i) => {
          const y = Number(current.year || thisYear);
          const future = `${y}-${pad(i + 1)}-01` > today;
          return (
            <option key={name} value={i + 1} disabled={future}>
              {name}
            </option>
          );
        })}
      </Select>
    </>
  );
}
