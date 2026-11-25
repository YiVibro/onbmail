import { useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { cancelEmail, getEmail } from "../api/endpoints";
import { StatusBadge } from "../components/emails/StatusBadge";
import { Button, IconButton } from "../components/ui/Button";
import { EmptyState } from "../components/ui/EmptyState";
import { ArrowLeftIcon, InboxIcon } from "../components/ui/Icons";
import { Spinner } from "../components/ui/Spinner";
import { useAsyncData } from "../hooks/useAsyncData";
import { useToast } from "../hooks/useToast";
import { formatFull } from "../lib/format";

export function EmailDetailPage() {
  const { id = "" } = useParams();
  const navigate = useNavigate();
  const toast = useToast();
  const [cancelling, setCancelling] = useState(false);
  const { data: email, loading, error, reload } = useAsyncData(() => getEmail(id), [id]);

  if (loading) {
    return (
      <div className="flex justify-center py-24">
        <Spinner className="h-8 w-8" />
      </div>
    );
  }
  if (error || !email) {
    return <EmptyState icon={<InboxIcon size={28} />} title="Email not found" hint={error?.message} />;
  }

  const back = email.status === "SCHEDULED" || email.status === "SENDING" ? "/scheduled" : "/sent";

  async function onCancel() {
    setCancelling(true);
    try {
      await cancelEmail(id);
      toast.success("Email cancelled");
      await reload();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setCancelling(false);
    }
  }

  return (
    <div className="mx-auto max-w-3xl px-6 py-6">
      <div className="mb-4 flex items-center gap-2">
        <IconButton onClick={() => navigate(back)} aria-label="Back">
          <ArrowLeftIcon />
        </IconButton>
        <h1 className="flex-1 truncate text-lg font-semibold">{email.campaign.subject}</h1>
        <StatusBadge status={email.status} scheduledAt={email.scheduledAt} />
        {email.status === "SCHEDULED" && (
          <Button variant="danger" loading={cancelling} onClick={onCancel}>
            Cancel email
          </Button>
        )}
      </div>

      <dl className="mb-6 grid grid-cols-[6rem_1fr] gap-y-1.5 text-sm">
        <dt className="text-neutral-500">From</dt>
        <dd>{email.sender.name} &lt;{email.sender.fromEmail}&gt;</dd>
        <dt className="text-neutral-500">To</dt>
        <dd>{email.toEmail}</dd>
        <dt className="text-neutral-500">{email.sentAt ? "Sent" : "Scheduled"}</dt>
        <dd>{formatFull(email.sentAt ?? email.scheduledAt)}</dd>
        <dt className="text-neutral-500">Attempts</dt>
        <dd>{email.attempts}</dd>
        {email.lastError && (
          <>
            <dt className="text-neutral-500">Error</dt>
            <dd className="text-red-600">{email.lastError}</dd>
          </>
        )}
        {email.previewUrl && (
          <>
            <dt className="text-neutral-500">Preview</dt>
            <dd>
              <a href={email.previewUrl} target="_blank" rel="noreferrer" className="text-brand hover:underline">
                Open in Ethereal
              </a>
            </dd>
          </>
        )}
      </dl>

      {/* bodyHtml is sanitised on the server (sanitize-html) before it is ever stored */}
      <div className="email-body rounded-xl border border-neutral-200 p-5 text-sm" dangerouslySetInnerHTML={{ __html: email.campaign.bodyHtml }} />
    </div>
  );
}
