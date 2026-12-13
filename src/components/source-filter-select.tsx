"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import {
  MAX_SELECTED_SOURCES, filterSourceOptions, formatSourceStats, readPinnedSources,
  toggleSource, type SourceOption,
} from "@/lib/source-selection";
import styles from "./source-filter-select.module.css";

export type { SourceOption } from "@/lib/source-selection";

const PIN_KEY = "techgotgan:pinned-sources:v1";
const ALL_LABEL = "전체 블로그";

type Props = {
  sources: SourceOption[];
  current: string;
  onChange: (value: string) => void;
};

export function SourceFilterSelect({ sources, current, onChange }: Props) {
  const [open, setOpen] = useState(false);
  const ids = new Set(current.split(","));
  const selected = sources.filter(({ id }) => ids.has(id));
  const label = selected.length > 1 ? `블로그 ${selected.length}곳` : selected[0]?.label ?? ALL_LABEL;

  return (
    <>
      <span className={`source-filter-trigger ${styles.trigger}`}>
        <button
          type="button"
          className={styles.open}
          onClick={() => setOpen(true)}
          aria-label={selected.length ? `선택된 블로그: ${label}, 필터 변경` : "블로그 선택"}
          aria-haspopup="dialog"
          aria-expanded={open}
        >
          <span className="source-filter-trigger-label">{label}</span>
          {!selected.length && <span aria-hidden="true">⌄</span>}
        </button>
        {current !== "all" && (
          <button type="button" className={styles.clear} aria-label="블로그 필터 해제" onClick={() => onChange("all")}>✕</button>
        )}
      </span>
      {open && (
        <SourceDialog
          sources={sources}
          initialIds={selected.map(({ id }) => id)}
          onApply={onChange}
          onClose={() => setOpen(false)}
        />
      )}
    </>
  );
}

function SourceDialog({ sources, initialIds, onApply, onClose }: {
  sources: SourceOption[];
  initialIds: string[];
  onApply: (value: string) => void;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [draft, setDraft] = useState(initialIds);
  const [search, setSearch] = useState("");
  const [pinned, setPinned] = useState(() => {
    try {
      return readPinnedSources(localStorage.getItem(PIN_KEY), sources);
    } catch {
      return [];
    }
  });
  const [storageError, setStorageError] = useState(false);
  const options = filterSourceOptions(sources, pinned, search);
  const atLimit = draft.length >= MAX_SELECTED_SOURCES;

  useEffect(() => {
    const element = dialog.current!;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    element.showModal();
    return () => {
      element.close();
      document.body.style.overflow = overflow;
    };
  }, []);

  function pin(id: string) {
    const next = toggleSource(pinned, id);
    setPinned(next);
    try {
      localStorage.setItem(PIN_KEY, JSON.stringify(next));
      setStorageError(false);
    } catch {
      setStorageError(true);
    }
  }

  return (
    <dialog
      className={styles.dialog}
      ref={dialog}
      aria-label="블로그 선택"
      onCancel={onClose}
      onClick={(event) => { if (event.target === event.currentTarget) onClose(); }}
    >
      <div className={styles.sheet}>
        <header className={styles.header}>
          <h2>블로그 선택</h2>
          <button type="button" aria-label="닫기" onClick={onClose}>✕</button>
        </header>
        <input
          className={styles.search}
          type="search"
          aria-label="블로그 이름 검색"
          placeholder="블로그 이름 검색"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
        />
        <p className={styles.hint} role="status">
          {storageError ? "이 브라우저에서 고정을 저장할 수 없어요." :
            atLimit ? `최대 ${MAX_SELECTED_SOURCES}곳까지 선택할 수 있어요.` :
              "여러 곳을 함께 볼 수 있어요. ☆를 누르면 맨 위에 고정돼요."}
        </p>
        <div className={styles.list}>
          {options.map((source) => {
            const checked = draft.includes(source.id);
            const fixed = pinned.includes(source.id);
            return (
              <div key={source.id} className={styles.row}>
                <label>
                  <input
                    type="checkbox"
                    checked={checked}
                    disabled={!checked && atLimit}
                    onChange={() => setDraft(toggleSource(draft, source.id))}
                  />
                  {source.faviconUrl && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img alt="" width={16} height={16} src={source.faviconUrl} loading="lazy" decoding="async" />
                  )}
                  <span>
                    <span className={styles.name}>
                      {source.active === false && <strong>보관</strong>}
                      {source.label}
                    </span>
                    {source.stats && <small>{formatSourceStats(source.stats)}</small>}
                  </span>
                </label>
                <button
                  type="button"
                  aria-label={`${source.label} 상단 고정`}
                  aria-pressed={fixed}
                  onClick={() => pin(source.id)}
                >
                  <span aria-hidden="true">{fixed ? "★" : "☆"}</span>
                </button>
              </div>
            );
          })}
          {options.length === 0 && <p className={styles.hint}>검색 결과와 일치하는 블로그가 없어요.</p>}
          <Link className={styles.suggest} href="/suggest" onClick={onClose}>
            찾는 블로그가 없나요? 블로그 추천하기 →
          </Link>
        </div>
        <footer className={styles.actions}>
          <button type="button" onClick={() => setDraft([])}>선택 초기화</button>
          <button
            type="button"
            onClick={() => {
              onApply(draft.join(",") || "all");
              onClose();
            }}
          >
            {draft.length ? `${draft.length}곳 적용` : "전체 블로그 보기"}
          </button>
        </footer>
      </div>
    </dialog>
  );
}
