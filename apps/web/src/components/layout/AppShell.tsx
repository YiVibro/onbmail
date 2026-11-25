import { useEffect } from "react";
import { Outlet, useNavigate, useSearchParams } from "react-router-dom";
import { disconnectSlack, getCounts, getSlackStatus } from "../../api/endpoints";
import { useAsyncData } from "../../hooks/useAsyncData";
import { useAuth } from "../../hooks/useAuth";
import { useToast } from "../../hooks/useToast";
import { Sidebar } from "./Sidebar";

const SLACK_MESSAGES: Record<string, { ok: boolean; text: string }> = {
  connected: { ok: true, text: "Slack connected" },
  denied: { ok: false, text: "Slack connection was cancelled" },
  invalid_state: { ok: false, text: "Slack connection failed (please try again)" },
  failed: { ok: false, text: "Slack connection failed" },
};

export function AppShell() {
  const { user, logout } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const counts = useAsyncData(getCounts, [], 5000);
  const slack = useAsyncData(getSlackStatus, []);

  // Slack's OAuth callback redirects back here with ?slack=<result>
  const slackResult = params.get("slack");
  useEffect(() => {
    if (!slackResult) return;
    const msg = SLACK_MESSAGES[slackResult];
    if (msg) (msg.ok ? toast.success : toast.error)(msg.text);
    setParams({}, { replace: true });
    void slack.reload();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slackResult]);

  if (!user) return null;

  return (
    <div className="flex h-screen">
      <Sidebar
        user={user}
        counts={counts.data}
        slack={slack.data}
        onLogout={async () => {
          await logout();
          navigate("/login", { replace: true });
        }}
        onDisconnectSlack={async () => {
          try {
            await disconnectSlack();
            toast.success("Slack disconnected");
            await slack.reload();
          } catch (e) {
            toast.error((e as Error).message);
          }
        }}
      />
      <main className="min-w-0 flex-1 overflow-y-auto">
        <Outlet context={{ refreshCounts: counts.reloadQuiet }} />
      </main>
    </div>
  );
}
