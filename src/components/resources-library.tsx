"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { colorOf } from "@/lib/format";

export type LibraryItem = {
  url: string;
  title: string;
  channel: string;
  topic: string;
  kind: string;
  noteId: string;
  noteTitle: string;
  courseCode: string | null;
  courseColor: string | null;
};

export function ResourcesLibrary({ items, topics }: { items: LibraryItem[]; topics: string[] }) {
  const [query, setQuery] = useState("");
  const [topic, setTopic] = useState("all");

  const filtered = useMemo(
    () =>
      items
        .filter((item) => (topic === "all" ? true : item.topic === topic))
        .filter((item) =>
          query.trim()
            ? `${item.title} ${item.channel} ${item.topic} ${item.noteTitle}`.toLowerCase().includes(query.trim().toLowerCase())
            : true,
        ),
    [items, topic, query],
  );

  const grouped = useMemo(() => {
    const map = new Map<string, LibraryItem[]>();
    for (const item of filtered) {
      const list = map.get(item.topic) ?? [];
      list.push(item);
      map.set(item.topic, list);
    }
    return [...map.entries()].sort((a, b) => b[1].length - a[1].length);
  }, [filtered]);

  return (
    <div className="space-y-5">
      <div className="card flex flex-wrap items-center gap-3 p-4">
        <input
          className="input min-w-[200px] flex-1 py-2 text-xs"
          placeholder="Search lessons, channels or topics…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <select className="input w-auto py-2 text-xs" value={topic} onChange={(e) => setTopic(e.target.value)}>
          <option value="all">All topics</option>
          {topics.map((item) => (
            <option key={item} value={item}>
              {item}
            </option>
          ))}
        </select>
        <Link href="/dashboard/notes" className="btn-secondary btn-sm">
          Analyse more notes →
        </Link>
      </div>

      {filtered.length === 0 ? (
        <div className="flex flex-col items-center gap-3 rounded-2xl border border-dashed border-slate-300 bg-white/60 px-6 py-14 text-center">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-rose-100 to-amber-100 text-2xl">▷</div>
          <h3 className="text-base font-semibold text-slate-900">No lessons yet</h3>
          <p className="max-w-sm text-sm text-slate-500">
            Upload a note set and StudyForge matches its topics to curated YouTube explainers and channel searches.
          </p>
          <Link href="/dashboard/notes" className="btn-primary mt-1">
            Upload notes
          </Link>
        </div>
      ) : (
        <div className="space-y-6">
          {grouped.map(([groupName, group]) => (
            <section key={groupName}>
              <div className="flex items-center gap-2">
                <h3 className="text-sm font-bold tracking-tight text-slate-900">{groupName}</h3>
                <span className="badge bg-slate-100 text-slate-500">{group.length}</span>
              </div>
              <div className="mt-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                {group.map((item) => {
                  const palette = colorOf(item.courseColor);
                  return (
                    <a
                      key={`${item.url}-${item.noteId}`}
                      href={item.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="card animate-fade-up group flex gap-3 p-3.5 transition hover:-translate-y-0.5 hover:shadow-lg"
                    >
                      <span className="flex h-16 w-28 shrink-0 flex-col items-center justify-center rounded-lg bg-gradient-to-br from-slate-900 to-slate-700 text-white">
                        <span className="text-xl leading-none transition group-hover:scale-110">▶</span>
                        <span className="mt-1 text-[9px] uppercase tracking-widest opacity-70">Watch</span>
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="line-clamp-2 block text-sm font-semibold leading-snug text-slate-900">{item.title}</span>
                        <span className="mt-1 block truncate text-xs text-slate-500">{item.channel}</span>
                        <span className="mt-2 flex flex-wrap items-center gap-1.5">
                          {item.courseCode ? <span className={`badge ${palette.chip}`}>{item.courseCode}</span> : null}
                          <span className="badge bg-slate-100 text-slate-500">{item.kind === "curated" ? "Curated" : "Search"}</span>
                        </span>
                        <span className="mt-1.5 block truncate text-[11px] text-slate-400">from “{item.noteTitle}”</span>
                      </span>
                    </a>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
