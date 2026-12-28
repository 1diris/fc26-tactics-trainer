import { createFileRoute, useNavigate, Link } from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import { lovable } from "@/integrations/lovable/index";
import { BrandLogo } from "@/components/brand-logo";
import shareImage from "@/assets/career-chronicles-preview-v2.png.asset.json";

export const Route = createFileRoute("/auth")({
  staticData: { sitemap: false },
  // "Get started" opens account creation; everything else opens sign-in.
  validateSearch: (search: Record<string, unknown>): { mode?: "signup" } =>
    search["mode"] === "signup" ? { mode: "signup" } : {},
  head: () => ({
    meta: [
      { title: "Sign in — Career Chronicles" },
      {
        name: "description",
        content:
          "Log in or sign up to save your Career Mode careers, squad data and player growth in the cloud.",
      },
      { property: "og:title", content: "Sign in — Career Chronicles" },
      {
        property: "og:description",
        content: "Access your careers, squads and season history.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { property: "og:image", content: `https://careerchronicles.app${shareImage.url}` },
      { name: "twitter:image", content: `https://careerchronicles.app${shareImage.url}` },
    ],
  }),
  component: AuthPage,
});

function AuthPage() {
  const navigate = useNavigate();
  const mode: "login" | "signup" = Route.useSearch().mode === "signup" ? "signup" : "login";
  const setMode = (next: "login" | "signup") =>
    void navigate({ to: "/auth", search: next === "signup" ? { mode: "signup" } : {}, replace: true });
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy(true);
    try {
      if (mode === "signup") {
        const { error } = await supabase.auth.signUp({
          email,
          password,
          options: { emailRedirectTo: `${window.location.origin}/karrierer` },
        });
        if (error) throw error;
        toast.success("Account created. You are logged in.");
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
      }
      const { data } = await supabase.auth.getSession();
      if (data.session) {
        void navigate({ to: "/karrierer" });
      } else {
        toast.info("Check your email to confirm the account.");
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Log in failed.");
    } finally {
      setBusy(false);
    }
  };

  const handleGoogle = async () => {
    setBusy(true);
    try {
      const result = await lovable.auth.signInWithOAuth("google", {
        redirect_uri: window.location.origin,
      });
      if (result.error) {
        toast.error("Google log in failed.");
        return;
      }
      if (result.redirected) return;
      void navigate({ to: "/karrierer" });
    } finally {
      setBusy(false);
    }
  };

  const inputCls =
    "h-12 rounded-xl border-ov-line bg-ov-card text-base text-ov-text placeholder:text-ov-muted focus-visible:ring-ov-muted";
  const labelCls = "text-[13px] font-normal text-ov-muted";

  return (
    <div className="ov-page flex flex-col text-ov-text" style={{ paddingTop: "env(safe-area-inset-top)" }}>
      <header className="mx-auto flex h-[60px] w-full max-w-[848px] items-center px-6">
        <Link to="/" className="flex min-h-11 items-center gap-2.5">
          <BrandLogo size={28} className="h-7 w-7 shrink-0" />
          <span className="text-[15px] font-medium">Career Chronicles</span>
        </Link>
      </header>

      <main className="mx-auto flex w-full max-w-[400px] flex-1 flex-col justify-center px-6 py-10">
        <p className="mb-4 text-[13px] text-ov-muted">Your FC Career Mode companion</p>
        <h1>{mode === "login" ? "Sign in" : "Create your account"}</h1>
        <p className="mt-2 text-[15px] leading-relaxed text-ov-muted">
          {mode === "login" ? "Open your Career Mode saves." : "Free to use. Your careers are saved to your account."}
        </p>

        <form className="mt-8 space-y-4" onSubmit={(event) => void handleSubmit(event)}>
          <div className="space-y-2">
            <Label htmlFor="email" className={labelCls}>Email</Label>
            <Input id="email" type="email" autoComplete="email" required value={email}
              className={inputCls} onChange={(event) => setEmail(event.target.value)} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="password" className={labelCls}>Password</Label>
            <Input id="password" type="password"
              autoComplete={mode === "login" ? "current-password" : "new-password"}
              required minLength={6} value={password} className={inputCls}
              onChange={(event) => setPassword(event.target.value)} />
            {mode === "login" && (
              <div className="flex justify-end">
                <button type="button" className="min-h-11 text-[13px] text-ov-muted transition-colors duration-200 hover:text-ov-text"
                  onClick={() => toast.info("Password reset is coming soon.")}>
                  Forgot password?
                </button>
              </div>
            )}
          </div>
          <Button type="submit" disabled={busy}
            className="h-12 w-full rounded-xl bg-ov-accent text-[15px] font-medium text-ov-bg shadow-none hover:bg-ov-accent/90">
            {mode === "login" ? "Sign in" : "Create account"}
          </Button>
        </form>

        <div className="my-6 flex items-center gap-3 text-[13px] text-ov-muted">
          <span className="h-px flex-1 bg-ov-line" />
          or
          <span className="h-px flex-1 bg-ov-line" />
        </div>

        <Button type="button" variant="outline" disabled={busy} onClick={() => void handleGoogle()}
          className="h-12 w-full gap-2.5 rounded-xl border-[#8E918F] bg-[#131314] px-3 text-[14px] font-medium leading-5 text-[#E3E3E3] shadow-none hover:bg-[#131314] hover:text-[#E3E3E3]">
          <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="18" height="18" className="!size-[18px]" aria-hidden="true">
            <path fill="#4285F4" d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z" />
            <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z" />
            <path fill="#FBBC05" d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z" />
            <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z" />
          </svg>
          Continue with Google
        </Button>

        <p className="mt-8 text-[15px] text-ov-muted">
          {mode === "login" ? "New to Career Chronicles?" : "Already have an account?"}{" "}
          <button type="button" className="min-h-11 text-ov-text underline underline-offset-4"
            onClick={() => setMode(mode === "login" ? "signup" : "login")}>
            {mode === "login" ? "Create account" : "Sign in"}
          </button>
        </p>
      </main>

      <footer className="mx-auto flex w-full max-w-[400px] gap-5 px-6 pb-8 text-[13px] text-ov-muted">
        <Link to="/privacy" className="flex min-h-11 items-center transition-colors duration-200 hover:text-ov-text">Privacy</Link>
        <Link to="/terms" className="flex min-h-11 items-center transition-colors duration-200 hover:text-ov-text">Terms</Link>
      </footer>
    </div>
  );
}
