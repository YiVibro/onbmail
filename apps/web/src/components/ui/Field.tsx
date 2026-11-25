import type { InputHTMLAttributes, ReactNode } from "react";

// A labelled row used by the compose form ("From", "To", "Subject" ...)
export function FieldRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex min-h-11 items-center gap-4 border-b border-neutral-200">
      <label className="w-14 shrink-0 text-xs font-medium text-neutral-500">{label}</label>
      <div className="flex min-w-0 flex-1 items-center">{children}</div>
    </div>
  );
}

export function TextInput({ className = "", ...rest }: InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      className={`w-full bg-transparent py-2 text-sm outline-none placeholder:text-neutral-400 ${className}`}
      {...rest}
    />
  );
}

export function SmallNumberInput({ label, ...rest }: { label: string } & InputHTMLAttributes<HTMLInputElement>) {
  return (
    <label className="flex items-center gap-2 text-xs text-neutral-500">
      {label}
      <input
        type="number"
        className="w-16 rounded-md bg-neutral-100 px-2 py-1.5 text-sm text-neutral-900 outline-none focus:ring-1 focus:ring-brand"
        {...rest}
      />
    </label>
  );
}
