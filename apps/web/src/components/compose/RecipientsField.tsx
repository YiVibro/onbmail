import { useRef, useState } from "react";
import { previewCsv } from "../../api/endpoints";
import { useToast } from "../../hooks/useToast";
import { isEmail } from "../../lib/format";
import { CloseIcon, UploadIcon } from "../ui/Icons";
import { Spinner } from "../ui/Spinner";

const COLLAPSED_COUNT = 3;

interface Props {
  emails: string[];
  onChange: (emails: string[]) => void;
}

export function RecipientsField({ emails, onChange }: Props) {
  const toast = useToast();
  const fileRef = useRef<HTMLInputElement>(null);
  const [draft, setDraft] = useState("");
  const [expanded, setExpanded] = useState(false);
  const [uploading, setUploading] = useState(false);

  function addMany(candidates: string[]) {
    const valid: string[] = [];
    let invalid = 0;
    for (const raw of candidates) {
      const e = raw.trim().toLowerCase();
      if (!e) continue;
      if (isEmail(e)) valid.push(e);
      else invalid++;
    }
    if (invalid > 0) toast.error(`${invalid} invalid email address${invalid > 1 ? "es" : ""} ignored`);
    onChange([...new Set([...emails, ...valid])]);
  }

  function commitDraft() {
    if (!draft.trim()) return;
    addMany(draft.split(/[\s,;]+/));
    setDraft("");
  }

  async function onFile(file: File | undefined) {
    if (!file) return;
    setUploading(true);
    try {
      const r = await previewCsv(file);
      onChange([...new Set([...emails, ...r.emails])]);
      const extras = [r.duplicates ? `${r.duplicates} duplicates removed` : "", r.invalid.length ? `${r.invalid.length} invalid skipped` : ""]
        .filter(Boolean)
        .join(", ");
      toast.success(`${r.count} email addresses detected${extras ? ` (${extras})` : ""}`);
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = ""; // allow re-selecting the same file
    }
  }

  const shown = expanded ? emails : emails.slice(0, COLLAPSED_COUNT);
  const hidden = emails.length - shown.length;

  return (
    <div className="flex w-full items-center gap-2 py-1.5">
      <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5">
        {shown.map((e) => (
          <span key={e} className="inline-flex items-center gap-1 rounded-full bg-brand-50 px-2.5 py-0.5 text-xs text-brand ring-1 ring-brand/40">
            {e}
            <button type="button" aria-label={`Remove ${e}`} onClick={() => onChange(emails.filter((x) => x !== e))}>
              <CloseIcon size={12} />
            </button>
          </span>
        ))}
        {hidden > 0 && (
          <button type="button" onClick={() => setExpanded(true)} className="rounded-full bg-brand-50 px-2.5 py-0.5 text-xs text-brand ring-1 ring-brand/40">
            +{hidden}
          </button>
        )}
        {expanded && emails.length > COLLAPSED_COUNT && (
          <button type="button" onClick={() => setExpanded(false)} className="text-xs text-neutral-500 hover:underline">
            show less
          </button>
        )}
        <input
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === "," || e.key === " ") {
              e.preventDefault();
              commitDraft();
            }
          }}
          onBlur={commitDraft}
          onPaste={(e) => {
            const text = e.clipboardData.getData("text");
            if (/[\s,;]/.test(text.trim())) {
              e.preventDefault();
              addMany(text.split(/[\s,;]+/));
            }
          }}
          placeholder={emails.length ? "" : "recipient@example.com"}
          className="min-w-[10rem] flex-1 bg-transparent py-1 text-sm outline-none placeholder:text-neutral-400"
        />
      </div>

      {emails.length > 0 && <span className="shrink-0 text-xs text-neutral-500">{emails.length} recipients</span>}

      <input ref={fileRef} type="file" accept=".csv,.txt,text/csv,text/plain" className="hidden" onChange={(e) => void onFile(e.target.files?.[0])} />
      <button
        type="button"
        onClick={() => fileRef.current?.click()}
        disabled={uploading}
        className="flex shrink-0 items-center gap-1.5 text-xs font-medium text-brand hover:underline disabled:opacity-50"
      >
        {uploading ? <Spinner className="h-3.5 w-3.5" /> : <UploadIcon size={14} />}
        Upload List
      </button>
    </div>
  );
}
