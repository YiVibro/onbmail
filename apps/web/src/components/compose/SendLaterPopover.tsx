import { useRef, useState } from "react";
import { useClickOutside } from "../../hooks/useClickOutside";
import { toLocalInput } from "../../lib/format";
import { Button } from "../ui/Button";

interface Props {
  value: Date | null;
  onChange: (date: Date | null) => void;
  onClose: () => void;
}

function tomorrowAt(hour: number): Date {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  d.setHours(hour, 0, 0, 0);
  return d;
}

const PRESETS = [
  { label: "Tomorrow", date: () => tomorrowAt(9) },
  { label: "Tomorrow, 10:00 AM", date: () => tomorrowAt(10) },
  { label: "Tomorrow, 11:00 AM", date: () => tomorrowAt(11) },
  { label: "Tomorrow, 3:00 PM", date: () => tomorrowAt(15) },
];

export function SendLaterPopover({ value, onChange, onClose }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const [draft, setDraft] = useState(value ? toLocalInput(value) : "");
  const [error, setError] = useState("");
  useClickOutside(ref, onClose);

  function done() {
    if (!draft) {
      onChange(null);
      return onClose();
    }
    const d = new Date(draft);
    if (Number.isNaN(d.getTime()) || d.getTime() <= Date.now()) {
      setError("Pick a time in the future");
      return;
    }
    onChange(d);
    onClose();
  }

  return (
    <div ref={ref} className="absolute right-0 top-full z-30 mt-2 w-64 rounded-xl border border-neutral-200 bg-white p-4 shadow-xl">
      <p className="mb-3 text-sm font-semibold">Send Later</p>
      <input
        type="datetime-local"
        value={draft}
        min={toLocalInput(new Date())}
        onChange={(e) => {
          setDraft(e.target.value);
          setError("");
        }}
        className="mb-2 w-full rounded-md border border-neutral-200 px-2 py-1.5 text-sm outline-none focus:border-brand"
      />
      {error && <p className="mb-2 text-xs text-red-600">{error}</p>}
      <ul className="mb-3 border-t border-neutral-100 pt-2">
        {PRESETS.map((p) => (
          <li key={p.label}>
            <button
              type="button"
              onClick={() => {
                setDraft(toLocalInput(p.date()));
                setError("");
              }}
              className="w-full rounded px-1 py-1.5 text-left text-xs text-neutral-700 hover:bg-neutral-50"
            >
              {p.label}
            </button>
          </li>
        ))}
      </ul>
      <div className="flex justify-end gap-2">
        <Button variant="ghost" onClick={onClose}>
          Cancel
        </Button>
        <Button variant="outline" onClick={done}>
          Done
        </Button>
      </div>
    </div>
  );
}
