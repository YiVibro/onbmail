import { useRef, useState, type ReactNode } from "react";
import { NavLink, useNavigate } from "react-router-dom";
import type { Counts, SlackStatus, User } from "../../api/types";
import { useClickOutside } from "../../hooks/useClickOutside";
import { Avatar } from "../ui/Avatar";
import { ChevronDownIcon, ClockIcon, SendIcon } from "../ui/Icons";

interface Props {
  user: User;
  counts: Counts | null;
  slack: SlackStatus | null;
  onLogout: () => void;
  onDisconnectSlack: () => void;
}

function NavItem({ to, icon, label, count }: { to: string; icon: ReactNode; label: string; count?: number }) {
  return (
    <NavLink
      to={to}
      className={({ isActive }) =>
        `flex items-center gap-3 rounded-lg px-3 py-2 text-sm ${
          isActive ? "bg-brand-50 font-medium text-neutral-900" : "text-neutral-600 hover:bg-neutral-100"
        }`
      }
    >
      {icon}
      <span className="flex-1">{label}</span>
      {count !== undefined && <span className="text-xs text-neutral-500">{count}</span>}
    </NavLink>
  );
}

export function Sidebar({ user, counts, slack, onLogout, onDisconnectSlack }: Props) {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const navigate = useNavigate();
  useClickOutside(menuRef, () => setMenuOpen(false), menuOpen);

  return (
    <aside className="flex w-56 shrink-0 flex-col gap-4 border-r border-neutral-100 p-4">
      <div className="px-1 text-2xl font-black tracking-widest">ONB</div>

      <div ref={menuRef} className="relative">
        <button
          onClick={() => setMenuOpen((o) => !o)}
          className="flex w-full items-center gap-2 rounded-xl bg-neutral-100 px-2.5 py-2 text-left"
        >
          <Avatar src={user.avatarUrl} name={user.name} size={32} />
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-medium">{user.name}</span>
            <span className="block truncate text-[11px] text-neutral-500">{user.email}</span>
          </span>
          <ChevronDownIcon size={16} className="text-neutral-400" />
        </button>
        {menuOpen && (
          <div className="absolute left-0 right-0 top-full z-20 mt-1 rounded-xl border border-neutral-200 bg-white py-1 shadow-lg">
            <button onClick={onLogout} className="w-full px-4 py-2 text-left text-sm text-red-600 hover:bg-neutral-50">
              Log out
            </button>
          </div>
        )}
      </div>

      <button
        onClick={() => navigate("/compose")}
        className="rounded-full border border-brand py-1.5 text-sm font-medium text-brand hover:bg-brand-50"
      >
        Compose
      </button>

      <nav className="flex flex-col gap-1">
        <div className="px-3 pb-1 text-[10px] font-semibold uppercase tracking-wider text-neutral-400">Core</div>
        <NavItem to="/scheduled" icon={<ClockIcon size={16} />} label="Scheduled" count={counts?.scheduled} />
        <NavItem to="/sent" icon={<SendIcon size={16} />} label="Sent" count={counts?.sent} />
      </nav>

      <div className="mt-auto rounded-xl border border-neutral-200 p-3 text-xs">
        <div className="mb-1 font-semibold text-neutral-700">Slack alerts</div>
        {slack?.connected ? (
          <>
            <p className="text-neutral-500">
              Connected{slack.channel ? ` to ${slack.channel}` : ""}
            </p>
            <button onClick={onDisconnectSlack} className="mt-1 text-red-600 hover:underline">
              Disconnect
            </button>
          </>
        ) : (
          <>
            <p className="text-neutral-500">Get notified when a sender hits its rate limit.</p>
            {/* Full-page navigation on purpose: this starts the real Slack OAuth redirect */}
            <a href="/integrations/slack/install" className="mt-1 inline-block font-medium text-brand hover:underline">
              Connect Slack
            </a>
          </>
        )}
      </div>
    </aside>
  );
}
