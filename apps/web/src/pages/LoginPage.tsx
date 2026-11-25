import { useEffect } from "react";
import { Navigate, useSearchParams } from "react-router-dom";
import { FullScreenSpinner } from "../components/ui/Spinner";
import { GoogleIcon } from "../components/ui/Icons";
import { useAuth } from "../hooks/useAuth";
import { useToast } from "../hooks/useToast";

const ERRORS: Record<string, string> = {
  access_denied: "Google sign-in was cancelled.",
  invalid_state: "Sign-in session expired. Please try again.",
  unverified_email: "Your Google email is not verified.",
  no_id_token: "Google did not return an identity. Please try again.",
};

export function LoginPage() {
  const { user, loading } = useAuth();
  const toast = useToast();
  const [params] = useSearchParams();
  const error = params.get("error");

  useEffect(() => {
    if (error) toast.error(ERRORS[error] ?? "Sign-in failed. Please try again.");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [error]);

  if (loading) return <FullScreenSpinner />;
  if (user) return <Navigate to="/scheduled" replace />;

  return (
    <div className="flex min-h-screen items-center justify-center bg-neutral-50 px-4">
      <div className="w-full max-w-sm rounded-2xl border border-neutral-200 bg-white p-8 shadow-sm">
        <h1 className="mb-6 text-center text-2xl font-bold">Login</h1>
        {/* A real navigation (not fetch): the server redirects the browser to Google */}
        <a
          href="/auth/google"
          className="flex h-11 items-center justify-center gap-2 rounded-lg bg-brand-50 text-sm font-medium text-neutral-800 transition-colors hover:bg-green-100"
        >
          <GoogleIcon />
          Login with Google
        </a>
      </div>
    </div>
  );
}
