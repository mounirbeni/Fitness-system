"use client";

import { useId, useRef, type KeyboardEvent, type ReactNode } from "react";
import { CheckIcon, ChevronDownIcon } from "lucide-react";
import { cn } from "@/lib/utils";

type Option<T extends string> = { value: T; label: string; icon?: ReactNode; lang?: string };

/**
 * Small button with a menu, for the language and the colour scheme. These are on every public
 * page, so it uses the browser's own popover (closes on Escape and outside taps, never clipped)
 * instead of the menu library, which would add 50 KB to each of them.
 * `dark` styles the button for dark surfaces (sidebar, hero).
 */
export function SwitchMenu<T extends string>({ label, value, options, onChoose, dark, className, children }: { label: string; value: T; options: Option<T>[]; onChoose: (v: T) => void; dark?: boolean; className?: string; children: ReactNode }) {
  const id = useId();
  const button = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const items = () => [...(menu.current?.querySelectorAll<HTMLElement>("[role=menuitemradio]") ?? [])];

  function toggle() {
    const m = menu.current;
    const b = button.current;
    if (!m || !b) return;
    // Browsers from before 2023 have no popover: each tap goes to the next choice.
    if (!m.showPopover) return onChoose(options[(options.findIndex((o) => o.value === value) + 1) % options.length].value);
    if (m.matches(":popover-open")) return m.hidePopover();
    m.showPopover();
    const r = b.getBoundingClientRect();
    const rtl = getComputedStyle(b).direction === "rtl";
    const left = rtl ? r.left : r.right - m.offsetWidth;
    m.style.left = `${Math.max(8, Math.min(left, document.documentElement.clientWidth - m.offsetWidth - 8))}px`;
    const below = r.bottom + 6;
    m.style.top = `${below + m.offsetHeight > innerHeight - 8 ? Math.max(8, r.top - m.offsetHeight - 6) : below}px`;
    items().find((i) => i.ariaChecked === "true")?.focus({ preventScroll: true });
  }

  function onKeyDown(e: KeyboardEvent) {
    const all = items();
    const at = all.indexOf(document.activeElement as HTMLElement);
    const to = { ArrowDown: at + 1, ArrowUp: at - 1, Home: 0, End: all.length - 1 }[e.key];
    if (e.key === "Tab") menu.current?.hidePopover();
    if (to === undefined) return;
    e.preventDefault();
    all[(to + all.length) % all.length]?.focus();
  }

  return (
    <>
      <button
        ref={button}
        type="button"
        popoverTarget={id}
        aria-haspopup="menu"
        aria-label={label}
        onClick={(e) => {
          e.preventDefault(); // opened here, to place it
          toggle();
        }}
        className={cn(
          "inline-flex h-8 items-center gap-1 rounded-lg border px-2 text-xs font-medium transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring",
          dark ? "border-sidebar-border bg-sidebar-accent/40 text-sidebar-foreground/80 hover:text-white" : "bg-background text-muted-foreground hover:text-foreground",
          className,
        )}
      >
        {children}
        <ChevronDownIcon className="size-3 opacity-60" />
      </button>
      <div
        ref={menu}
        id={id}
        popover="auto"
        role="menu"
        aria-label={label}
        onKeyDown={onKeyDown}
        className="fixed inset-auto m-0 hidden min-w-36 rounded-lg bg-popover p-1 text-popover-foreground shadow-md ring-1 ring-foreground/10 [&:popover-open]:block [&:popover-open]:animate-in [&:popover-open]:fade-in-0 [&:popover-open]:zoom-in-95 [&:popover-open]:duration-100"
      >
        {options.map((o) => (
          <button
            key={o.value}
            type="button"
            role="menuitemradio"
            aria-checked={o.value === value}
            tabIndex={-1}
            lang={o.lang}
            onClick={() => {
              menu.current?.hidePopover();
              if (o.value !== value) onChoose(o.value);
            }}
            className="flex w-full items-center gap-2 rounded-md px-2 py-2 text-start text-sm outline-none hover:bg-accent hover:text-accent-foreground focus:bg-accent focus:text-accent-foreground"
          >
            {o.icon}
            {o.label}
            {o.value === value ? <CheckIcon className="ms-auto size-4" /> : null}
          </button>
        ))}
      </div>
    </>
  );
}
