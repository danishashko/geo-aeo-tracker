"use client";

import { useEffect, useRef, type ReactNode } from "react";
import {
  ArrowDownRight,
  ArrowUpRight,
  ChevronDown,
  Globe,
  X,
  type LucideIcon,
} from "lucide-react";
import { PROVIDER_LABELS, type Provider } from "../types";
import css from "./analytics.module.css";

export function engineName(id: Provider) {
  return id === "google_ai" ? "Google AI Mode" : (PROVIDER_LABELS[id] ?? id);
}

export function EngineLogo({ id, size = 18 }: { id: Provider; size?: number }) {
  if (id === "copilot" || !Object.hasOwn(PROVIDER_LABELS, id)) {
    return <Globe size={size} aria-hidden />;
  }
  return (
    <span
      aria-hidden
      className={id === "chatgpt" ? css.chatgpt : undefined}
      style={{
        width: size,
        height: size,
        flex: "none",
        background: `center / contain no-repeat url(/engines/${id}.svg)`,
      }}
    />
  );
}

export function Delta({ value }: { value: number }) {
  const Arrow = value > 0 ? ArrowUpRight : ArrowDownRight;
  if (value === 0) return null;
  return (
    <span className={value > 0 ? css.gain : css.drop}>
      <Arrow size={14} aria-hidden />
      <span className="sr-only">{value > 0 ? "Up " : "Down "}</span>
      {Math.abs(value)}
    </span>
  );
}

export function Filter<T extends string>({
  label,
  options,
  value,
  onChange,
  icon: Icon,
}: {
  label: string;
  options: Record<T, string>;
  value: T;
  onChange: (next: T) => void;
  icon?: LucideIcon;
}) {
  return (
    <label className={css.filter}>
      {Icon && <Icon size={15} aria-hidden />}
      <span>{options[value]}</span>
      <ChevronDown size={14} aria-hidden />
      <select
        aria-label={label}
        value={value}
        onChange={(event) => onChange(event.target.value as T)}
      >
        {(Object.keys(options) as T[]).map((key) => (
          <option key={key} value={key}>
            {options[key]}
          </option>
        ))}
      </select>
    </label>
  );
}

export function Drawer({
  title,
  children,
  onClose,
}: {
  title: ReactNode;
  children: ReactNode;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    ref.current?.showModal();
  }, []);
  return (
    <dialog
      ref={ref}
      className={css.drawer}
      onClose={onClose}
      aria-labelledby="analytics-dialog-title"
      onClick={(event) => {
        if (
          event.target === event.currentTarget &&
          event.clientX < event.currentTarget.getBoundingClientRect().left
        ) {
          event.currentTarget.close();
        }
      }}
    >
      <div className={css.bar}>
        <h2 id="analytics-dialog-title">{title}</h2>
        <button
          className={css.outline}
          aria-label="Close"
          onClick={() => ref.current?.close()}
        >
          <X size={17} />
        </button>
      </div>
      <div className={css.detail}>{children}</div>
    </dialog>
  );
}
