import { Navigate, Outlet, Route, Routes, useLocation } from "react-router-dom";
import { AppShell } from "./components/layout/AppShell";
import { FullScreenSpinner } from "./components/ui/Spinner";
import { useAuth } from "./hooks/useAuth";
import { ComposePage } from "./pages/ComposePage";
import { EmailDetailPage } from "./pages/EmailDetailPage";
import { InboxPage } from "./pages/InboxPage";
import { LoginPage } from "./pages/LoginPage";

function RequireAuth() {
  const { user, loading } = useAuth();
  if (loading) return <FullScreenSpinner />;
  if (!user) return <Navigate to="/login" replace />;
  return <Outlet />;
}

// Keep the query string: Slack's OAuth callback lands on "/?slack=connected"
function RootRedirect() {
  const { search } = useLocation();
  return <Navigate to={{ pathname: "/scheduled", search }} replace />;
}

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route element={<RequireAuth />}>
        <Route element={<AppShell />}>
          <Route index element={<RootRedirect />} />
          <Route path="scheduled" element={<InboxPage status="scheduled" />} />
          <Route path="sent" element={<InboxPage status="sent" />} />
          <Route path="emails/:id" element={<EmailDetailPage />} />
        </Route>
        <Route path="compose" element={<ComposePage />} />
      </Route>
      <Route path="*" element={<Navigate to="/scheduled" replace />} />
    </Routes>
  );
}
