import type { ReactNode } from "react";

export function EmptyState({ icon, title, hint, action }: { icon: ReactNode; title: string; hint?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 px-6 py-24 text-center">
      <div className="mb-2 rounded-full bg-neutral-100 p-4 text-neutral-400">{icon}</div>
      <p className="text-base font-medium text-neutral-800">{title}</p>
      {hint && <p className="max-w-sm text-sm text-neutral-500">{hint}</p>}
      {action && <div className="mt-3">{action}</div>}
    </div>
  );
}
