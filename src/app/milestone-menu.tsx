"use client";

import { type KeyboardEvent, type ReactNode, useId, useLayoutEffect, useRef, useState } from "react";
import { type MenuPosition, menuKeyTarget, menuPosition } from "@/lib/action-menu-ui";
import type { MilestoneEntry, MilestoneId } from "@/lib/milestones";

export type MilestoneMenuProps = {
  /** The stage step's dot and label, shown inside the trigger. */
  content: ReactNode;
  label: string;
  entries: readonly MilestoneEntry[];
  onSelect: (id: MilestoneId) => void;
};

/** "none": opened by hover or focus — show the card without moving focus into it. */
type InitialFocus = "first" | "last" | "none";

function menuItems(menu: HTMLElement | null): HTMLButtonElement[] {
  return [...(menu?.querySelectorAll<HTMLButtonElement>('[role="menuitem"]') ?? [])];
}

export function MilestoneMenu({ content, label, entries, onSelect }: MilestoneMenuProps) {
  const [openWith, setOpenWith] = useState<InitialFocus | null>(null);
  const [position, setPosition] = useState<MenuPosition | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const baseId = useId();
  const menuId = `${baseId}-menu`;
  const open = openWith !== null;
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const done = entries.filter((entry) => entry.done);
  const currentId = done.at(-1)?.id;

  useLayoutEffect(() => {
    if (!openWith) return;
    const place = () => {
      const menu = menuRef.current;
      const trigger = triggerRef.current;
      if (!menu || !trigger) return;
      const root = document.documentElement;
      setPosition(
        menuPosition(
          trigger.getBoundingClientRect(),
          { width: menu.offsetWidth, height: menu.scrollHeight + menu.offsetHeight - menu.clientHeight },
          { width: root.clientWidth, height: root.clientHeight },
        ),
      );
    };
    const closeIfOutside = (event: Event) => {
      if (event.target instanceof Node && !rootRef.current?.contains(event.target)) setOpenWith(null);
    };
    place();
    if (openWith !== "none") {
      const items = menuItems(menuRef.current);
      items[openWith === "last" ? items.length - 1 : 0]?.focus({ preventScroll: true });
    }
    window.addEventListener("resize", place);
    document.addEventListener("scroll", place, { capture: true, passive: true });
    document.addEventListener("pointerdown", closeIfOutside);
    document.addEventListener("focusin", closeIfOutside);
    return () => {
      window.removeEventListener("resize", place);
      document.removeEventListener("scroll", place, { capture: true });
      document.removeEventListener("pointerdown", closeIfOutside);
      document.removeEventListener("focusin", closeIfOutside);
    };
  }, [openWith]);

  function cancelClose() {
    if (closeTimer.current) clearTimeout(closeTimer.current);
    closeTimer.current = null;
  }

  function peek() {
    cancelClose();
    if (!open) setOpenWith("none");
  }

  function closeSoon() {
    cancelClose();
    if (openWith === "none") closeTimer.current = setTimeout(() => setOpenWith(null), 150);
  }

  function close(returnFocus: boolean) {
    cancelClose();
    setOpenWith(null);
    if (returnFocus) triggerRef.current?.focus();
  }

  function choose(id: MilestoneId) {
    close(true);
    onSelect(id);
  }

  function onTriggerKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
    if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
    event.preventDefault();
    setOpenWith(event.key === "ArrowUp" ? "last" : "first");
  }

  function onMenuKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === "Escape") {
      event.preventDefault();
      close(true);
      return;
    }
    if (event.key === "Tab") {
      triggerRef.current?.focus();
      return;
    }
    const items = menuItems(menuRef.current);
    const target = menuKeyTarget(event.key, items.indexOf(document.activeElement as HTMLButtonElement), items.length);
    if (target === null) return;
    event.preventDefault();
    items[target]?.focus();
  }

  return (
    <div className="milestone-menu" ref={rootRef} onPointerEnter={peek} onPointerLeave={closeSoon}>
      <button
        ref={triggerRef}
        className="stage-link milestone-trigger"
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        aria-label={`${label}, what you've done so far`}
        onClick={() => (open && openWith !== "none" ? close(true) : setOpenWith("first"))}
        onFocus={peek}
        onKeyDown={onTriggerKeyDown}
      >
        {content}
      </button>
      {open && (
        <div
          ref={menuRef}
          id={menuId}
          className="action-menu-list milestone-list"
          role="menu"
          aria-label="What you've done so far"
          data-side={position?.side}
          style={position ? { top: position.top, left: position.left, maxHeight: position.maxHeight } : undefined}
          onKeyDown={onMenuKeyDown}
        >
          {done.map((entry) => (
            <button
              key={entry.id}
              className="action-menu-item milestone-item"
              type="button"
              role="menuitem"
              tabIndex={-1}
              data-done={entry.done}
              data-current={entry.id === currentId || undefined}
              aria-labelledby={`${baseId}-${entry.id}-label`}
              aria-describedby={`${baseId}-${entry.id}-detail`}
              onClick={() => choose(entry.id)}
            >
              <span className="milestone-mark" aria-hidden="true">
                {entry.id === currentId ? "●" : "✓"}
              </span>
              <span className="milestone-text">
                <span className="action-menu-item-label" id={`${baseId}-${entry.id}-label`}>
                  {entry.label}
                  {entry.id === currentId && <span className="milestone-now"> · now</span>}
                </span>
                <span className="action-menu-item-description" id={`${baseId}-${entry.id}-detail`}>
                  {entry.detail}
                  {entry.outOfDate && <span className="milestone-stale"> · out of date</span>}
                </span>
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
