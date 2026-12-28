import { createFileRoute, useNavigate, Link } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { ArrowLeft, Eye, EyeOff } from "lucide-react";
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
  const [screen, setScreen] = useState<"start" | "email">(mode === "signup" ? "email" : "start");
  const [showPassword, setShowPassword] = useState(false);
  const [errors, setErrors] = useState<{ email?: string; password?: string; google?: string }>({});
  const pageRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (mode === "signup") setScreen("email");
    setErrors({});
  }, [mode]);

  useEffect(() => {
    const viewport = window.visualViewport;
    const resize = () => {
      pageRef.current?.style.setProperty("--auth-height", `${viewport?.height ?? window.innerHeight}px`);
      if (document.activeElement instanceof HTMLInputElement) {
        document.activeElement.scrollIntoView({ block: "center", behavior: "instant" });
      }
    };
    resize();
    viewport?.addEventListener("resize", resize);
    return () => viewport?.removeEventListener("resize", resize);
  }, []);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setErrors({});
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
      const message = error instanceof Error ? error.message : "Sign in failed. Try again.";
      if (/invalid login credentials/i.test(message)) setErrors({ password: "Email or password is incorrect." });
      else if (/email not confirmed/i.test(message)) setErrors({ email: "Confirm your email before signing in." });
      else if (/email/i.test(message)) setErrors({ email: message });
      else setErrors({ password: message });
    } finally {
      setBusy(false);
    }
  };

  const handleGoogle = async () => {
    setErrors({});
    setBusy(true);
    try {
      const result = await lovable.auth.signInWithOAuth("google", {
        redirect_uri: window.location.origin,
      });
      if (result.error) {
        setErrors({ google: "Google sign in failed. Try again." });
        return;
      }
      if (result.redirected) return;
      void navigate({ to: "/karrierer" });
    } catch {
      setErrors({ google: "Google sign in failed. Try again." });
    } finally {
      setBusy(false);
    }
  };

  const inputCls =
    "h-[52px] rounded-xl border-ov-line bg-ov-card !text-base text-ov-text shadow-none focus-visible:ring-ov-muted";
  const labelCls = "text-[13px] font-normal text-ov-muted";
  const back = () => {
    setScreen("start");
    setErrors({});
    setMode("login");
  };

  return (
    <div ref={pageRef} className="ov-page auth-page flex flex-col text-ov-text">
      <main className="mx-auto flex w-full max-w-[400px] flex-1 flex-col px-6">
        {screen === "start" ? (
          <>
            <div className="flex flex-1 flex-col items-center justify-center pb-12 pt-8 text-center">
              <BrandLogo size={64} className="h-16 w-16 shrink-0" />
              <h1 className="mt-5 !text-[20px] !font-medium !tracking-normal">Career Chronicles</h1>
              <p className="mt-2 text-[14px] text-ov-muted">Your FC Career Mode companion</p>
            </div>
            <div className="space-y-3 pb-6">
              <Button type="button" variant="outline" disabled={busy} onClick={() => void handleGoogle()}
                className="h-[52px] w-full gap-2.5 rounded-xl border-[#747775] bg-[#FFFFFF] px-3 text-[14px] font-medium leading-5 text-[#1F1F1F] shadow-none hover:bg-[#FFFFFF]/90 hover:text-[#1F1F1F]">
          <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="18" height="18" className="!size-[18px]" aria-hidden="true">
            <path fill="#4285F4" d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z" />
            <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z" />
            <path fill="#FBBC05" d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z" />
            <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z" />
          </svg>
                Continue with Google
              </Button>
              {errors.google && <p role="alert" className="text-[13px] text-ov-danger">{errors.google}</p>}
              <Button type="button" variant="outline" disabled={busy} onClick={() => { setScreen("email"); setErrors({}); }}
                className="h-[52px] w-full rounded-xl border-ov-line bg-ov-card text-[15px] font-medium text-ov-text shadow-none hover:bg-ov-line">
                Continue with email
              </Button>
            </div>
          </>
        ) : (
          <>
            <button type="button" onClick={back} className="mb-8 flex min-h-11 items-center gap-2 self-start text-[15px] text-ov-text">
              <ArrowLeft className="size-4" aria-hidden="true" /> Back
            </button>
            <h1 className="!text-[28px] !font-normal">{mode === "login" ? "Sign in" : "Create account"}</h1>
            <form noValidate className="mt-8 space-y-5" onSubmit={(event) => {
              event.preventDefault();
              const fieldErrors: { email?: string; password?: string } = {};
              if (!email.trim() || !event.currentTarget.elements.namedItem("email") || !(event.currentTarget.elements.namedItem("email") as HTMLInputElement).validity.valid) fieldErrors.email = "Enter a valid email address.";
              if (password.length < 6) fieldErrors.password = "Use at least 6 characters.";
              if (Object.keys(fieldErrors).length) { setErrors(fieldErrors); return; }
              void handleSubmit(event);
            }}>
              <div className="space-y-2">
                <Label htmlFor="email" className={labelCls}>Email</Label>
                <Input id="email" name="email" type="email" autoComplete="username" inputMode="email" autoCapitalize="none" autoCorrect="off" required value={email}
                  aria-invalid={Boolean(errors.email)} aria-describedby={errors.email ? "email-error" : undefined}
                  className={inputCls} onChange={(event) => { setEmail(event.target.value); setErrors((prev) => { const { email: _, ...rest } = prev; return rest; }); }} />
                {errors.email && <p id="email-error" role="alert" className="text-[13px] text-ov-danger">{errors.email}</p>}
              </div>
              <div className="space-y-2">
                <Label htmlFor="password" className={labelCls}>Password</Label>
                <div className="relative">
                  <Input id="password" name="password" type={showPassword ? "text" : "password"}
                    autoComplete={mode === "login" ? "current-password" : "new-password"}
                    required minLength={6} value={password} className={`${inputCls} pr-14`}
                    aria-invalid={Boolean(errors.password)} aria-describedby={errors.password ? "password-error" : undefined}
                    onChange={(event) => { setPassword(event.target.value); setErrors((prev) => { const { password: _, ...rest } = prev; return rest; }); }} />
                  <button type="button" aria-label={showPassword ? "Hide password" : "Show password"} aria-pressed={showPassword}
                    onClick={() => setShowPassword((prev) => !prev)} className="absolute right-1 top-1 flex size-11 items-center justify-center text-ov-muted">
                    {showPassword ? <EyeOff className="size-5" aria-hidden="true" /> : <Eye className="size-5" aria-hidden="true" />}
                  </button>
                </div>
                {errors.password && <p id="password-error" role="alert" className="text-[13px] text-ov-danger">{errors.password}</p>}
              </div>
              <Button type="submit" disabled={busy}
                className="h-[52px] w-full rounded-xl bg-ov-accent text-[15px] font-medium text-ov-bg shadow-none hover:bg-ov-accent/90">
                {mode === "login" ? "Sign in" : "Create account"}
              </Button>
            </form>
            {mode === "login" && (
              <button type="button" className="mt-3 min-h-11 self-center text-[13px] text-ov-muted"
                onClick={() => toast.info("Password reset is coming soon.")}>
                Forgot password?
              </button>
            )}
            <p className="mt-auto pb-6 pt-10 text-center text-[14px] text-ov-muted">
              {mode === "login" ? "New here?" : "Already have an account?"}{" "}
              <button type="button" className="min-h-11 text-ov-text underline underline-offset-4"
                onClick={() => setMode(mode === "login" ? "signup" : "login")}>
                {mode === "login" ? "Create account" : "Sign in"}
              </button>
            </p>
          </>
        )}
      </main>
      <footer className="mx-auto flex w-full max-w-[400px] items-center justify-center gap-2 px-6 pb-4 text-[12px] text-ov-muted">
        <Link to="/privacy" className="flex min-h-11 items-center">Privacy</Link>
        <span aria-hidden="true">·</span>
        <Link to="/terms" className="flex min-h-11 items-center">Terms</Link>
      </footer>
    </div>
  );
}
