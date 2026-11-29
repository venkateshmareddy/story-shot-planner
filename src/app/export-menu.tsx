"use client";

import { type KeyboardEvent, type Ref, useCallback, useEffect, useId, useImperativeHandle, useRef, useState } from "react";
import { approvalStatus } from "@/lib/approval";
import { buildBlueprint } from "@/lib/blueprint";
import { downloadBlob } from "@/lib/download-file";
import type { StorySession } from "@/lib/session";
import styles from "./export-menu.module.css";

type ExportFormat = "pdf" | "docx";
type ExportOption = { label: string; format: ExportFormat };

function optionsFor(approved: boolean): ExportOption[] {
  const kind = approved ? "approved" : "draft";
  return [
    { label: `Download ${kind} PDF`, format: "pdf" },
    { label: `Download ${kind} Word (.docx)`, format: "docx" },
  ];
}

const MIME: Record<ExportFormat, string> = {
  pdf: "application/pdf",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
};

export type ExportMenuHandle = { open: () => void };

export type ExportMenuProps = {
  session: StorySession;
  /** Called after a file was created and handed to the browser to download. */
  onExported?: (sessionId: string, at: number) => void;
  /** Set while an edit can't be saved (e.g. an empty shot length): no download, show why and go to that field. */
  blocked?: { fieldId: string; message: string } | null;
  ref?: Ref<ExportMenuHandle>;
};

function slug(title: string): string {
  const value = title
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60)
    .replace(/-+$/g, "");
  return value || "project";
}

async function renderFile(session: StorySession, option: ExportOption): Promise<{ blob: Blob; filename: string }> {
  const status = approvalStatus(session);
  const final = status.state === "approved";
  const blueprint = buildBlueprint(session, {
    final,
    date: new Date(status.state === "approved" ? status.approvedAt : Date.now()),
    revision: status.revision,
  });
  const filename = `${slug(blueprint.title)}-blueprint-${final ? `approved-r${status.revision}` : "draft"}.${option.format}`;
  if (option.format === "pdf") {
    const { blueprintToPdf } = await import("@/lib/export/pdf");
    const bytes = await blueprintToPdf(blueprint);
    return { blob: new Blob([new Uint8Array(bytes)], { type: MIME.pdf }), filename };
  }
  const { blueprintToDocx, toDocxBlob } = await import("@/lib/export/docx");
  const blob = await toDocxBlob(blueprintToDocx(blueprint));
  return { blob: blob.type ? blob : new Blob([blob], { type: MIME.docx }), filename };
}

export function ExportMenu({ session, onExported, blocked = null, ref }: ExportMenuProps) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showBlocked, setShowBlocked] = useState(false);
  const blockedNotice = showBlocked ? (blocked?.message ?? null) : null;

  useEffect(() => {
    if (blocked) return;
    setShowBlocked(false);
  }, [blocked]);

  useEffect(() => {
    if (blocked && open) setOpen(false);
  }, [blocked, open]);

  const tryOpen = useCallback(() => {
    if (busy !== null) return;
    if (blocked) {
      setShowBlocked(true);
      document.getElementById(blocked.fieldId)?.focus();
      return;
    }
    setOpen(true);
  }, [busy, blocked]);
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const menuId = useId();
  const status = approvalStatus(session);
  const options = optionsFor(status.state === "approved");

  useImperativeHandle(
    ref,
    () => ({
      open: tryOpen,
    }),
    [tryOpen],
  );

  const close = useCallback((restoreFocus: boolean) => {
    setOpen(false);
    if (restoreFocus) triggerRef.current?.focus();
  }, []);

  useEffect(() => {
    if (!open) return;
    menuRef.current?.querySelector<HTMLButtonElement>("button:not(:disabled)")?.focus();
    const onPointerDown = (event: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) close(false);
    };
    const onKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        close(true);
      }
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open, close]);

  const onMenuKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const items = [...(menuRef.current?.querySelectorAll<HTMLButtonElement>("button:not(:disabled)") ?? [])];
    if (items.length === 0) return;
    const index = items.indexOf(document.activeElement as HTMLButtonElement);
    const target =
      event.key === "ArrowDown"
        ? items[(index + 1) % items.length]
        : event.key === "ArrowUp"
          ? items[(index - 1 + items.length) % items.length]
          : event.key === "Home"
            ? items[0]
            : event.key === "End"
              ? items[items.length - 1]
              : null;
    if (target) {
      event.preventDefault();
      target.focus();
    } else if (event.key === "Tab") {
      close(false);
    }
  };

  const runExport = async (option: ExportOption) => {
    if (busy || blocked) return;
    close(true);
    setError(null);
    setBusy(`Preparing ${option.label}…`);
    const sessionId = session.id;
    try {
      const { blob, filename } = await renderFile(session, option);
      downloadBlob(blob, filename);
      onExported?.(sessionId, Date.now());
    } catch {
      setError(`Couldn't create the ${option.label} file. Please try again.`);
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className={styles.root} ref={rootRef}>
      <button
        ref={triggerRef}
        type="button"
        className={`button secondary ${styles.trigger}`}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        aria-label="Export the filmmaking blueprint"
        disabled={busy !== null}
        aria-disabled={blocked ? true : undefined}
        data-blocked={blocked ? "true" : undefined}
        onClick={() => (open ? close(false) : tryOpen())}
      >
        {busy ? "Exporting…" : "Export"}
      </button>
      {open && (
        <div
          ref={menuRef}
          id={menuId}
          role="menu"
          aria-label="Export options"
          className={styles.menu}
          onKeyDown={onMenuKeyDown}
        >
          <p className={styles.note}>
            {status.state === "approved" ? `Approved revision ${status.revision}` : "Draft — not approved yet. Use Review & approve for the final copy."}
          </p>
          {options.map((option) => (
            <button
              key={option.label}
              type="button"
              role="menuitem"
              className={styles.item}
              onClick={() => void runExport(option)}
            >
              {option.label}
            </button>
          ))}
        </div>
      )}
      <p role="status" className={styles.status}>
        {busy ?? ""}
      </p>
      {(blockedNotice ?? error) && (
        <p role="alert" className={styles.error}>
          {blockedNotice ?? error}
        </p>
      )}
    </div>
  );
}
