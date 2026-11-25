import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { createCampaign, getConfig, getSenders } from "../api/endpoints";
import { RecipientsField } from "../components/compose/RecipientsField";
import { RichTextEditor } from "../components/compose/RichTextEditor";
import { SendLaterPopover } from "../components/compose/SendLaterPopover";
import { Button, IconButton } from "../components/ui/Button";
import { FieldRow, SmallNumberInput, TextInput } from "../components/ui/Field";
import { ArrowLeftIcon, ClockIcon } from "../components/ui/Icons";
import { Spinner } from "../components/ui/Spinner";
import { useAsyncData } from "../hooks/useAsyncData";
import { useToast } from "../hooks/useToast";
import { formatFull } from "../lib/format";

export function ComposePage() {
  const navigate = useNavigate();
  const toast = useToast();
  const senders = useAsyncData(getSenders, []);
  const config = useAsyncData(getConfig, []);

  const [senderId, setSenderId] = useState("");
  const [recipients, setRecipients] = useState<string[]>([]);
  const [subject, setSubject] = useState("");
  const [delay, setDelay] = useState("");
  const [hourlyLimit, setHourlyLimit] = useState("");
  const [html, setHtml] = useState("");
  const [editorEmpty, setEditorEmpty] = useState(true);
  const [startAt, setStartAt] = useState<Date | null>(null);
  const [laterOpen, setLaterOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const senderList = senders.data ?? [];
  const selectedSender = senderId || senderList[0]?.id || "";

  async function submit() {
    const minDelay = config.data?.minDelaySeconds ?? 0;
    const maxLimit = config.data?.maxHourlyLimit ?? Infinity;
    const delayNum = delay === "" ? undefined : Number(delay);
    const limitNum = hourlyLimit === "" ? undefined : Number(hourlyLimit);

    if (!selectedSender) return toast.error("Choose a sender");
    if (recipients.length === 0) return toast.error("Add at least one recipient");
    if (!subject.trim()) return toast.error("Enter a subject");
    if (editorEmpty) return toast.error("Write the email body");
    if (delayNum !== undefined && (!Number.isInteger(delayNum) || delayNum < minDelay)) {
      return toast.error(`Delay must be a whole number of at least ${minDelay} seconds`);
    }
    if (limitNum !== undefined && (!Number.isInteger(limitNum) || limitNum < 1 || limitNum > maxLimit)) {
      return toast.error(`Hourly limit must be between 1 and ${maxLimit}`);
    }

    setSubmitting(true);
    try {
      const r = await createCampaign({
        senderId: selectedSender,
        subject: subject.trim(),
        bodyHtml: html,
        recipients,
        startAt: startAt?.toISOString(),
        delaySeconds: delayNum,
        hourlyLimit: limitNum,
      });
      toast.success(`Scheduled ${r.totalRecipients} email${r.totalRecipients > 1 ? "s" : ""}`);
      navigate("/scheduled");
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="mx-auto max-w-4xl px-6 py-5">
      <div className="mb-6 flex items-center gap-2">
        <IconButton onClick={() => (window.history.length > 1 ? navigate(-1) : navigate("/scheduled"))} aria-label="Back">
          <ArrowLeftIcon />
        </IconButton>
        <h1 className="flex-1 text-lg font-semibold">Compose New Email</h1>

        {startAt && <span className="text-xs text-neutral-500">Starts {formatFull(startAt.toISOString())}</span>}
        <div className="relative">
          <IconButton onClick={() => setLaterOpen((o) => !o)} aria-label="Send later" className={startAt ? "text-brand" : ""}>
            <ClockIcon />
          </IconButton>
          {laterOpen && <SendLaterPopover value={startAt} onChange={setStartAt} onClose={() => setLaterOpen(false)} />}
        </div>
        <Button variant="outline" loading={submitting} onClick={() => void submit()}>
          {startAt ? "Send Later" : "Send"}
        </Button>
      </div>

      <div className="mx-auto max-w-3xl">
        <FieldRow label="From">
          {senders.loading ? (
            <Spinner className="my-2 h-4 w-4" />
          ) : (
            <select
              value={selectedSender}
              onChange={(e) => setSenderId(e.target.value)}
              className="rounded-md bg-neutral-100 px-2 py-1.5 text-sm outline-none"
            >
              {senderList.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.fromEmail}
                </option>
              ))}
            </select>
          )}
        </FieldRow>
        <FieldRow label="To">
          <RecipientsField emails={recipients} onChange={setRecipients} />
        </FieldRow>
        <FieldRow label="Subject">
          <TextInput value={subject} onChange={(e) => setSubject(e.target.value)} placeholder="Subject" maxLength={200} />
        </FieldRow>

        <div className="flex flex-wrap items-center gap-6 border-b border-neutral-200 py-2.5">
          <SmallNumberInput
            label="Delay between 2 emails (sec)"
            value={delay}
            min={config.data?.minDelaySeconds ?? 0}
            placeholder={String(config.data?.minDelaySeconds ?? "00")}
            onChange={(e) => setDelay(e.target.value)}
          />
          <SmallNumberInput
            label="Hourly Limit"
            value={hourlyLimit}
            min={1}
            max={config.data?.maxHourlyLimit}
            placeholder={String(config.data?.maxHourlyLimit ?? "00")}
            onChange={(e) => setHourlyLimit(e.target.value)}
          />
        </div>

        <div className="mt-5">
          <RichTextEditor
            onChange={(h, empty) => {
              setHtml(h);
              setEditorEmpty(empty);
            }}
          />
        </div>
      </div>
    </div>
  );
}
