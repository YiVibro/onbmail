import { Link } from "react-router-dom";
import type { EmailListItem } from "../../api/types";
import { StatusBadge } from "./StatusBadge";

export function EmailRow({ email }: { email: EmailListItem }) {
  return (
    <Link
      to={`/emails/${email.id}`}
      className="flex items-center gap-4 border-b border-neutral-100 px-6 py-3 text-sm hover:bg-neutral-50"
    >
      <span className="w-52 shrink-0 truncate font-medium text-neutral-800">To: {email.toEmail}</span>
      <StatusBadge status={email.status} scheduledAt={email.scheduledAt} />
      <span className="min-w-0 flex-1 truncate">
        <span className="font-semibold text-neutral-900">{email.subject}</span>
        <span className="text-neutral-400"> - {email.preview}</span>
      </span>
    </Link>
  );
}

export function EmailRowSkeleton() {
  return (
    <div className="flex animate-pulse items-center gap-4 border-b border-neutral-100 px-6 py-4">
      <div className="h-3 w-40 rounded bg-neutral-200" />
      <div className="h-5 w-28 rounded-full bg-neutral-200" />
      <div className="h-3 flex-1 rounded bg-neutral-100" />
    </div>
  );
}
