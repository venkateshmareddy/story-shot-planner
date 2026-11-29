"use client";

import { type KeyboardEvent, type ReactNode, useId, useLayoutEffect, useRef, useState } from "react";
import { type MenuPosition, menuKeyTarget, menuPosition } from "@/lib/action-menu-ui";
import type { JumpItem } from "@/lib/stage-nav";

type InitialFocus = "first" | "last";

const VISIBLE_ITEMS = 3;

function menuItems(menu: HTMLElement | null): HTMLButtonElement[] {
  return [...(menu?.querySelectorAll<HTMLButtonElement>('[role="menuitem"]') ?? [])];
}

function visibleHeight(menu: HTMLElement): number {
  const borders = menu.offsetHeight - menu.clientHeight;
  const full = menu.scrollHeight + borders;
  const last = menuItems(menu)[VISIBLE_ITEMS - 1];
  if (!last) return full;
  return Math.min(full, last.offsetTop + last.offsetHeight + Number.parseFloat(getComputedStyle(menu).paddingBottom) + borders);
}

/** A stage step that opens a list to jump to one item (a question, a scene). */
export function JumpMenu({
  content,
  label,
  items,
  onSelect,
}: {
  content: ReactNode;
  label: string;
  items: readonly JumpItem[];
  onSelect: (item: JumpItem) => void;
}) {
  const [openWith, setOpenWith] = useState<InitialFocus | null>(null);
  const [position, setPosition] = useState<MenuPosition | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const menuId = `${useId()}-jump`;
  const open = openWith !== null;

  useLayoutEffect(() => {
    if (!openWith) return;
    const place = () => {
      const menu = menuRef.current;
      const trigger = triggerRef.current;
      if (!menu || !trigger) return;
      const root = document.documentElement;
      const height = visibleHeight(menu);
      const placed = menuPosition(
        trigger.getBoundingClientRect(),
        { width: menu.offsetWidth, height },
        { width: root.clientWidth, height: root.clientHeight },
      );
      setPosition({ ...placed, maxHeight: Math.min(placed.maxHeight, height) });
    };
    const closeIfOutside = (event: Event) => {
      if (event.target instanceof Node && !rootRef.current?.contains(event.target)) setOpenWith(null);
    };
    place();
    const list = menuItems(menuRef.current);
    list[openWith === "last" ? list.length - 1 : 0]?.focus({ preventScroll: true });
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

  function close(returnFocus: boolean) {
    setOpenWith(null);
    if (returnFocus) triggerRef.current?.focus();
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
    const list = menuItems(menuRef.current);
    const target = menuKeyTarget(event.key, list.indexOf(document.activeElement as HTMLButtonElement), list.length);
    if (target === null) return;
    event.preventDefault();
    list[target]?.focus();
  }

  return (
    <div className="milestone-menu" ref={rootRef}>
      <button
        ref={triggerRef}
        className="stage-link milestone-trigger"
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        aria-label={`${label}: choose one to jump to`}
        onClick={() => (open ? close(true) : setOpenWith("first"))}
        onKeyDown={onTriggerKeyDown}
      >
        {content}
        <svg className="action-menu-chevron" viewBox="0 0 12 12" aria-hidden="true" focusable="false">
          <path d="M3 4.5 6 7.5 9 4.5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>
      {open && (
        <div
          ref={menuRef}
          id={menuId}
          className="action-menu-list milestone-list jump-list"
          role="menu"
          aria-label={label}
          data-side={position?.side}
          style={position ? { top: position.top, left: position.left, maxHeight: position.maxHeight } : undefined}
          onKeyDown={onMenuKeyDown}
        >
          {items.map((item) => (
            <button
              key={item.id}
              className="action-menu-item jump-item"
              type="button"
              role="menuitem"
              tabIndex={-1}
              onClick={() => {
                close(false);
                onSelect(item);
              }}
            >
              <span className="milestone-text">
                <span className="action-menu-item-label">{item.label}</span>
                <span className="action-menu-item-description">{item.detail}</span>
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
