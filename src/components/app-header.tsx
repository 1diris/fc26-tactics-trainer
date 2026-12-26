import { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";
import { ChevronDown, LogOut, Trash2, Trophy } from "lucide-react";
import { DeleteAccountDialog } from "@/components/delete-account-dialog";
import { BrandLogo } from "@/components/brand-logo";

type Me = { name: string; email: string };

function ActivePill({ count }: { count: number }) {
  return (
    <span
      className="rounded-full bg-ov-line px-2 py-0.5 text-[12px] text-ov-text"
    >
      {count} active
    </span>
  );
}

export function AppHeader({ children }: { children?: React.ReactNode }) {
  const navigate = useNavigate();
  const [me, setMe] = useState<Me | null>(null);
  const [active, setActive] = useState(0);
  const [open, setOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const { data } = await supabase.auth.getUser();
      const u = data.user;
      if (!u || cancelled) return;
      const meta = (u.user_metadata ?? {}) as Record<string, unknown>;
      const name = (meta["full_name"] as string) || (meta["name"] as string) || (u.email?.split("@")[0] ?? "Player");
      setMe({ name, email: u.email ?? "" });
      const { count } = await supabase
        .from("challenge_progress")
        .select("challenge_id", { count: "exact", head: true })
        .eq("user_id", u.id);
      if (!cancelled) setActive(count ?? 0);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (window.innerWidth >= 768 && wrapRef.current && !wrapRef.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const signOut = async () => {
    setOpen(false);
    await supabase.auth.signOut();
    void navigate({ to: "/auth" });
  };

  const initial = (me?.name ?? "?").charAt(0).toUpperCase();
  const avatar = (
    <span
      className="flex h-8 w-8 items-center justify-center rounded-full bg-ov-line text-sm font-medium text-ov-text"
    >
      {initial}
    </span>
  );

  return (
    <header
      className="ov-header relative z-40 border-b border-ov-line bg-ov-bg"
      style={{ paddingTop: "env(safe-area-inset-top)" }}
    >
      <div className="mx-auto flex h-[60px] max-w-6xl flex-nowrap items-center gap-3 px-4 md:h-16 md:px-5">
        <Link to="/karrierer" className="flex min-w-0 shrink-0 items-center gap-2.5">
          <BrandLogo size={28} className="h-7 w-7 shrink-0" />
          <span
            className="truncate text-[17px] font-semibold uppercase leading-none tracking-[0.04em] text-ov-text md:text-[18px]"
          >
            Career Chronicles
          </span>
        </Link>
        <div className="min-w-0 flex-1">{children}</div>

        {/* Desktop */}
        <div className="hidden shrink-0 items-center gap-4 md:flex">
          <Link to="/challenges" className="flex min-h-11 items-center gap-2 text-[15px] text-ov-text">
            <Trophy className="h-4 w-4 text-ov-muted" strokeWidth={1.75} aria-hidden />
            Challenges
            {active > 0 && <ActivePill count={active} />}
          </Link>
          <span className="h-6 w-px bg-ov-line" />
          <div ref={wrapRef} className="relative">
            <button
              type="button"
              aria-label="Account"
              aria-expanded={open}
              onClick={() => setOpen((o) => !o)}
              className="flex min-h-11 items-center gap-1.5 rounded-full border border-ov-line p-0.5 pr-2 text-ov-muted"
            >
              {avatar}
              <ChevronDown className="h-4 w-4" />
            </button>
            {open && (
              <div
                className="absolute right-0 top-full mt-2 w-[260px] overflow-hidden rounded-xl border border-ov-line bg-ov-card p-1.5"
              >
                <div className="px-3 py-2.5">
                  <div className="truncate text-[15px] font-medium text-ov-text">{me?.name}</div>
                  <div className="truncate text-[13px] text-ov-muted">{me?.email}</div>
                </div>
                <div className="my-1 h-px bg-ov-line" />
                <button
                  type="button"
                  onClick={() => void signOut()}
                  className="flex min-h-11 w-full items-center gap-2.5 rounded-lg px-3 text-[15px] text-ov-text transition-colors duration-200 hover:bg-ov-line"
                >
                  <LogOut className="h-4 w-4 text-ov-muted" strokeWidth={1.75} aria-hidden /> Log out
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setOpen(false);
                    setDeleting(true);
                  }}
                  className="flex min-h-11 w-full items-center gap-2.5 rounded-lg px-3 text-[15px] text-ov-danger transition-colors duration-200 hover:bg-ov-line"
                >
                  <Trash2 className="h-4 w-4" strokeWidth={1.75} aria-hidden /> Delete account
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Mobile */}
        <div className="flex shrink-0 items-center gap-1 md:hidden">
          <Link to="/challenges" aria-label="Challenges" className="relative flex h-11 w-11 items-center justify-center rounded-full">
            <Trophy className="h-5 w-5 text-ov-muted" strokeWidth={1.75} aria-hidden />
            {active > 0 && (
              <span className="absolute right-2.5 top-2.5 h-2 w-2 rounded-full bg-ov-text ring-2 ring-ov-bg" />
            )}
          </Link>
          <button
            type="button"
            aria-label="Account"
            aria-expanded={open}
            onClick={() => setOpen((o) => !o)}
            className="flex h-11 w-11 items-center justify-center rounded-full"
          >
            <span className="rounded-full border border-ov-line">{avatar}</span>
          </button>
        </div>
      </div>

      {open && (
        <div className="md:hidden">
          <div className="fixed inset-0 top-0 z-[-1] bg-black/60" onClick={() => setOpen(false)} />
          <div className="absolute inset-x-0 top-full border-b border-ov-line bg-ov-card p-2">
            <div className="px-3 py-3">
              <div className="truncate text-[15px] font-medium text-ov-text">{me?.name}</div>
              <div className="truncate text-[13px] text-ov-muted">{me?.email}</div>
            </div>
            <div className="my-1 h-px bg-ov-line" />
            <Link
              to="/challenges"
              onClick={() => setOpen(false)}
              className="flex min-h-11 items-center gap-2.5 rounded-lg px-3 text-[15px] text-ov-text"
            >
              <Trophy className="h-4 w-4 text-ov-muted" strokeWidth={1.75} aria-hidden /> Challenges
              {active > 0 && <ActivePill count={active} />}
            </Link>
            <button
              type="button"
              onClick={() => void signOut()}
              className="flex min-h-11 w-full items-center gap-2.5 rounded-lg px-3 text-[15px] text-ov-text"
            >
              <LogOut className="h-4 w-4 text-ov-muted" strokeWidth={1.75} aria-hidden /> Log out
            </button>
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                setDeleting(true);
              }}
              className="flex min-h-11 w-full items-center gap-2.5 rounded-lg px-3 text-[15px] text-ov-danger"
            >
              <Trash2 className="h-4 w-4" strokeWidth={1.75} aria-hidden /> Delete account
            </button>
          </div>
        </div>
      )}
      <DeleteAccountDialog open={deleting} onOpenChange={setDeleting} email={me?.email ?? ""} />
    </header>
  );
}
