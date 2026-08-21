"use client";

import React from "react";

export function Card({
  children,
  className = "",
  onClick,
}: {
  children: React.ReactNode;
  className?: string;
  onClick?: () => void;
}) {
  return (
    <div
      onClick={onClick}
      className={`rounded-2xl bg-surface border border-zinc-200/60 dark:border-zinc-800 shadow-sm ${onClick ? "active:scale-[0.99] transition-transform cursor-pointer" : ""} ${className}`}
    >
      {children}
    </div>
  );
}

export function Button({
  children,
  variant = "primary",
  className = "",
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "secondary" | "danger" | "ghost";
}) {
  const styles = {
    primary: "bg-emerald-600 text-white active:bg-emerald-700 disabled:bg-zinc-300 dark:disabled:bg-zinc-700",
    secondary:
      "bg-zinc-100 dark:bg-zinc-800 text-foreground active:bg-zinc-200 dark:active:bg-zinc-700",
    danger: "bg-red-600 text-white active:bg-red-700",
    ghost: "text-emerald-600 dark:text-emerald-400",
  }[variant];
  return (
    <button
      {...props}
      className={`h-11 px-4 rounded-xl font-medium transition-colors disabled:text-white disabled:cursor-not-allowed ${styles} ${className}`}
    >
      {children}
    </button>
  );
}

export function Segmented<T extends string>({
  options,
  value,
  onChange,
}: {
  options: Array<{ id: T; label: string }>;
  value: T;
  onChange: (v: T) => void;
}) {
  return (
    <div className="flex p-1 gap-1 rounded-xl bg-zinc-100 dark:bg-zinc-800 overflow-x-auto">
      {options.map((o) => (
        <button
          key={o.id}
          onClick={() => onChange(o.id)}
          className={`flex-1 whitespace-nowrap h-9 px-3 rounded-lg text-sm font-medium transition-colors ${
            value === o.id
              ? "bg-surface shadow text-foreground"
              : "text-zinc-500 dark:text-zinc-400"
          }`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Field({
  label,
  children,
  hint,
}: {
  label: string;
  children: React.ReactNode;
  hint?: string;
}) {
  return (
    <label className="block">
      <span className="text-sm font-medium text-zinc-500 dark:text-zinc-400">{label}</span>
      <div className="mt-1.5">{children}</div>
      {hint && <p className="mt-1 text-xs text-zinc-400">{hint}</p>}
    </label>
  );
}

export const inputCls =
  "w-full h-12 px-3.5 rounded-xl bg-zinc-100 dark:bg-zinc-800 border border-transparent focus:border-emerald-500 focus:bg-surface outline-none transition-colors";

export function EmptyState({
  emoji,
  title,
  description,
  action,
}: {
  emoji: string;
  title: string;
  description?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center text-center py-16 px-6 gap-2">
      <div className="text-5xl mb-2">{emoji}</div>
      <p className="font-semibold">{title}</p>
      {description && (
        <p className="text-sm text-zinc-500 dark:text-zinc-400 max-w-xs">{description}</p>
      )}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function Modal({
  open,
  onClose,
  title,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: React.ReactNode;
}) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center">
      <div className="absolute inset-0 bg-black/40" onClick={onClose} />
      <div className="relative w-full sm:max-w-md max-h-[85vh] overflow-y-auto rounded-t-3xl sm:rounded-3xl bg-surface p-5 pb-safe">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-semibold">{title}</h2>
          <button
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-zinc-100 dark:bg-zinc-800 text-zinc-500"
            aria-label="Kapat"
          >
            ✕
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function BalanceText({ cents }: { cents: number }) {
  if (cents === 0)
    return <span className="text-sm text-zinc-400 font-medium">Temiz</span>;
  if (cents > 0)
    return (
      <span className="text-sm text-emerald-600 dark:text-emerald-400 font-semibold text-right">
        sana borçlu
        <br />
        +{(cents / 100).toFixed(2)} ₺
      </span>
    );
  return (
    <span className="text-sm text-orange-500 font-semibold text-right">
      borçlusun
      <br />
      -{(-cents / 100).toFixed(2)} ₺
    </span>
  );
}
