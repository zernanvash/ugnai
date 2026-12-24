"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Search, SlidersHorizontal } from "lucide-react";

export default function DictionaryFilters({ query, categories, tags, pilot }: {
  query: string; categories: string[]; tags: string[]; pilot: boolean;
}) {
  const [ready, setReady] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const router = useRouter();
  const params = new URLSearchParams(query);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => {
    setReady(true);
    return () => clearTimeout(timer.current);
  }, []);
  useEffect(() => {
    if (input.current && input.current !== document.activeElement)
      input.current.value = new URLSearchParams(query).get("q") ?? "";
    if (location.hash) document.getElementById(location.hash.slice(1))?.focus();
  }, [query]);

  function update(form: HTMLFormElement, delay = 0) {
    clearTimeout(timer.current);
    const next = new URLSearchParams();
    for (const [key, value] of new FormData(form)) {
      if (typeof value === "string" && value.trim()) next.set(key, value.trim());
    }
    timer.current = setTimeout(() => {
      router.replace("/dictionary" + (next.size ? "?" + next : ""), { scroll: false });
    }, delay);
  }

  return <form role="search" action="/dictionary" className="browse-tools"
    onSubmit={e => { e.preventDefault(); update(e.currentTarget); }}>
    {["fixture", "place", "view"].map(key => params.has(key) &&
      <input key={key} type="hidden" name={key} value={params.get(key)!} />)}
    <div className="search-box">
      <Search size={20} aria-hidden />
      <input ref={input} type="search" id="search-vocabulary" name="q" aria-label="Search in English or Filipino"
        placeholder="Search in English or Filipino" defaultValue={params.get("q") ?? ""}
        onChange={e => update(e.currentTarget.form!, 250)} />
    </div>
    <button type="button" className="filter-toggle" disabled={!ready} aria-expanded={expanded}
      aria-controls="filters" onClick={() => setExpanded(!expanded)}><SlidersHorizontal size={17} aria-hidden />Filters</button>
    <div className="browse-filters" id="filters" hidden={!expanded}>
        {(["category", "tag"] as const).map(key =>
          <label key={key}>{key === "tag" ? "Tag" : "Category"}
            <select key={params.get(key) ?? ""} name={key} defaultValue={params.get(key) ?? ""} onChange={e => update(e.currentTarget.form!)}>
              <option value="">{key === "tag" ? "All tags" : "All categories"}</option>
              {(key === "tag" ? tags : categories).map(value => <option key={value}>{value}</option>)}
            </select>
          </label>)}
        {pilot && <label className="pilot-check"><input key={params.get("practiceOnly") ?? ""} type="checkbox" name="practiceOnly" value="1"
          defaultChecked={params.get("practiceOnly") === "1"} onChange={e => update(e.currentTarget.form!)} />
          Camera pilot only</label>}
    </div>
  </form>;
}
