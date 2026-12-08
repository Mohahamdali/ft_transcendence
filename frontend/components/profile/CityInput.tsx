"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { inputClass } from "@/components/ui";
import { useI18n } from "@/lib/i18n";

type City = { label: string; key: string };

// Remove accents and lowercase so "Fès" matches "fe" and "Marrakech" matches "marr".
function normalize(value: string) {
  return value
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .trim();
}

let cache: City[] | null = null;
let pending: Promise<City[]> | null = null;

// /cities.json is sorted by population, so the biggest cities come first.
function loadCities(): Promise<City[]> {
  if (cache) return Promise.resolve(cache);
  pending ??= fetch("/cities.json")
    .then((response) => (response.ok ? response.json() : []))
    .then((rows: [string, string][]) => {
      cache = rows.map(([name, country]) => ({
        label: `${name}, ${country}`,
        key: normalize(name),
      }));
      return cache;
    })
    .catch(() => {
      pending = null;
      return [];
    });
  return pending;
}

export default function CityInput({
  id,
  value,
  onChange,
  maxLength = 100,
}: {
  id: string;
  value: string;
  onChange: (value: string) => void;
  maxLength?: number;
}) {
  const { t } = useI18n();
  const listId = useId();
  const wrapperRef = useRef<HTMLDivElement>(null);
  const [cities, setCities] = useState<City[]>([]);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);

  useEffect(() => {
    void loadCities().then(setCities);
  }, []);

  useEffect(() => {
    function onPointerDown(event: MouseEvent) {
      if (!wrapperRef.current?.contains(event.target as Node)) setOpen(false);
    }
    document.addEventListener("mousedown", onPointerDown);
    return () => document.removeEventListener("mousedown", onPointerDown);
  }, []);

  // Match on the part before the comma so "Khou" or "Khouribga, Mo" both work.
  const suggestions = useMemo(() => {
    const query = normalize(value.split(",")[0]);
    if (!query) return [];
    const result: City[] = [];
    for (const city of cities) {
      if (city.key.startsWith(query)) result.push(city);
      if (result.length === 8) break;
    }
    return result;
  }, [value, cities]);

  const showList = open && suggestions.length > 0 && !suggestions.some((c) => c.label === value);

  function select(city: City) {
    onChange(city.label);
    setOpen(false);
  }

  function onKeyDown(event: React.KeyboardEvent<HTMLInputElement>) {
    if (!showList) return;
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setActive((i) => (i + 1) % suggestions.length);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setActive((i) => (i - 1 + suggestions.length) % suggestions.length);
    } else if (event.key === "Enter") {
      event.preventDefault();
      select(suggestions[active] ?? suggestions[0]);
    } else if (event.key === "Escape") {
      setOpen(false);
    }
  }

  return (
    <div ref={wrapperRef} className="relative">
      <input
        id={id}
        type="text"
        value={value}
        maxLength={maxLength}
        autoComplete="off"
        placeholder={t("profile.cityPlaceholder")}
        role="combobox"
        aria-expanded={showList}
        aria-controls={listId}
        aria-autocomplete="list"
        onChange={(e) => {
          onChange(e.target.value);
          setActive(0);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onKeyDown={onKeyDown}
        className={inputClass}
      />

      {showList && (
        <ul
          id={listId}
          role="listbox"
          className="absolute z-20 mt-1 max-h-64 w-full overflow-auto rounded-xl border border-slate-200 bg-white py-1 shadow-lg"
        >
          {suggestions.map((city, index) => (
            <li
              key={city.label + index}
              role="option"
              aria-selected={index === active}
              onMouseDown={(e) => {
                e.preventDefault();
                select(city);
              }}
              onMouseEnter={() => setActive(index)}
              className={`cursor-pointer px-4 py-2 text-sm ${
                index === active ? "bg-brand-50 text-brand-700" : "text-brand-900"
              }`}
            >
              {city.label}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
