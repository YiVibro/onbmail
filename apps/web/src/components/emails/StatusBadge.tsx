import type { EmailStatus } from "../../api/types";
import { formatWhen } from "../../lib/format";
import { ClockIcon } from "../ui/Icons";

// Scheduled rows show the send time in an orange pill; sent rows show a plain status badge.
export function StatusBadge({ status, scheduledAt }: { status: EmailStatus; scheduledAt: string }) {
  switch (status) {
    case "SCHEDULED":
      return (
        <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-orange-100 px-2.5 py-0.5 text-xs font-medium text-orange-700">
          <ClockIcon size={12} />
          {formatWhen(scheduledAt)}
        </span>
      );
    case "SENDING":
      return <span className="shrink-0 rounded-full bg-blue-100 px-2.5 py-0.5 text-xs font-medium text-blue-700">Sending…</span>;
    case "SENT":
      return <span className="shrink-0 rounded-md bg-neutral-200 px-2 py-0.5 text-xs font-medium text-neutral-700">Sent</span>;
    case "FAILED":
      return <span className="shrink-0 rounded-md bg-red-100 px-2 py-0.5 text-xs font-medium text-red-700">Failed</span>;
    case "CANCELLED":
      return <span className="shrink-0 rounded-md bg-neutral-100 px-2 py-0.5 text-xs font-medium text-neutral-500">Cancelled</span>;
  }
}
