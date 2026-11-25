import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { listEmails } from "../api/endpoints";
import type { EmailGroup } from "../api/types";
import { EmailRow, EmailRowSkeleton } from "../components/emails/EmailRow";
import { Button, IconButton } from "../components/ui/Button";
import { EmptyState } from "../components/ui/EmptyState";
import { InboxIcon, RefreshIcon, SearchIcon } from "../components/ui/Icons";
import { useAsyncData } from "../hooks/useAsyncData";
import { useDebounce } from "../hooks/useDebounce";
import { useToast } from "../hooks/useToast";

const PAGE_SIZE = 20;

export function InboxPage({ status }: { status: EmailGroup }) {
  const navigate = useNavigate();
  const toast = useToast();
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const q = useDebounce(search, 300);

  // new tab or new search => back to page 1
  useEffect(() => setPage(1), [status, q]);

  const { data, loading, error, reload } = useAsyncData(
    () => listEmails({ status, q, page, pageSize: PAGE_SIZE }),
    [status, q, page],
    5000, // quiet background refresh so scheduled emails visibly turn into sent ones
  );

  useEffect(() => {
    if (error) toast.error(error.message);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [error]);

  const items = data?.items ?? [];
  const total = data?.total ?? 0;
  const lastPage = Math.max(1, Math.ceil(total / PAGE_SIZE));

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center gap-3 border-b border-neutral-100 px-6 py-3">
        <div className="relative flex-1">
          <SearchIcon size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search"
            className="w-full rounded-full bg-neutral-100 py-2 pl-9 pr-4 text-sm outline-none focus:ring-1 focus:ring-brand"
          />
        </div>
        <IconButton onClick={() => void reload()} aria-label="Refresh">
          <RefreshIcon size={16} />
        </IconButton>
      </div>

      <div className="flex-1">
        {loading && !data ? (
          Array.from({ length: 6 }).map((_, i) => <EmailRowSkeleton key={i} />)
        ) : items.length === 0 ? (
          q.trim() ? (
            <EmptyState icon={<SearchIcon size={28} />} title="No results" hint={`Nothing matches “${q.trim()}”.`} />
          ) : status === "scheduled" ? (
            <EmptyState
              icon={<InboxIcon size={28} />}
              title="No scheduled emails"
              hint="Emails you schedule will show up here until they are sent."
              action={<Button onClick={() => navigate("/compose")}>Compose New Email</Button>}
            />
          ) : (
            <EmptyState icon={<InboxIcon size={28} />} title="No sent emails yet" hint="Emails appear here once they have been sent." />
          )
        ) : (
          items.map((email) => <EmailRow key={email.id} email={email} />)
        )}
      </div>

      {total > PAGE_SIZE && (
        <div className="flex items-center justify-end gap-3 border-t border-neutral-100 px-6 py-3 text-sm text-neutral-500">
          <span>
            {(page - 1) * PAGE_SIZE + 1}–{Math.min(page * PAGE_SIZE, total)} of {total}
          </span>
          <Button variant="ghost" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
            Prev
          </Button>
          <Button variant="ghost" disabled={page >= lastPage} onClick={() => setPage((p) => p + 1)}>
            Next
          </Button>
        </div>
      )}
    </div>
  );
}
