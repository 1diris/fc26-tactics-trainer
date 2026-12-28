import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { ArrowRight } from "lucide-react";
import { BrandLogo } from "@/components/brand-logo";
import shareImage from "@/assets/career-chronicles-preview-v2.png.asset.json";
import { SiteFooter } from "@/components/site-footer";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/")({
  staticData: { sitemap: true },
  head: () => ({
    meta: [
      { title: "Career Chronicles — FC 26 Career Mode assistant" },
      {
        name: "description",
        content:
          "Free to use. Take photos of your FC 26 squad screen, review the player data read by AI and plan your squad, contracts and transfers.",
      },
      { property: "og:title", content: "Career Chronicles — FC 26 Career Mode assistant" },
      {
        property: "og:description",
        content:
          "Photos in, squad data out. Free to use. Review your squad, check contract expiry and plan tactics and transfers in your FC 26 career.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { property: "og:image", content: `https://careerchronicles.app${shareImage.url}` },
      { property: "og:image:width", content: "1200" },
      { property: "og:image:height", content: "630" },
      { property: "og:image:alt", content: "Career Chronicles" },
      { name: "twitter:image", content: `https://careerchronicles.app${shareImage.url}` },
    ],
  }),
  component: Landing,
});

const primaryBtn =
  "inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-ov-accent px-6 text-[15px] font-medium text-ov-bg transition-opacity duration-200 hover:opacity-90";
const quietBtn =
  "inline-flex min-h-12 items-center justify-center gap-2 rounded-xl border border-ov-line px-6 text-[15px] text-ov-text transition-colors duration-200 hover:bg-ov-card";
const label = "text-[13px] text-ov-muted";

// Made-up example data for the picture of the app.
const previewNeeds = ["RB · 74 OVR, 6 below club level", "2 contracts expiring"];
const previewPlayers = [
  { name: "Lukas Brenner", pos: "ST", ovr: 84 },
  { name: "Mateo Ferreira", pos: "CM", ovr: 81 },
  { name: "Rafael Duarte", pos: "GK", ovr: 80 },
];

const steps = [
  { title: "Take photos", text: "Photograph the Status and Finance tabs of your squad screen. TV photos work." },
  { title: "Choose them from your photos", text: "Add up to 10 at a time. You can lock your phone while they are read." },
  { title: "Review and save", text: "Check the player data read from your photos and correct any missing or uncertain values before saving." },
  { title: "Run your club", text: "See what the squad needs, set your lineup, plan transfers and check contracts." },
];

function scrollToHow(e: React.MouseEvent) {
  e.preventDefault();
  document.getElementById("how")?.scrollIntoView({ behavior: "smooth" });
}

function Landing() {
  const [signedIn, setSignedIn] = useState(false);

  useEffect(() => {
    let active = true;
    void supabase.auth.getSession().then(({ data }) => {
      if (active) setSignedIn(Boolean(data.session));
    });
    return () => {
      active = false;
    };
  }, []);

  // "Get started" opens account creation; "Sign in" opens sign-in.
  const start = (className: string, text = "Get started") =>
    signedIn ? (
      <Link to="/karrierer" className={className}>
        Open my careers
      </Link>
    ) : (
      <Link to="/auth" search={{ mode: "signup" }} className={className}>
        {text}
      </Link>
    );

  return (
    <div className="ov-page text-ov-text">
      <header style={{ paddingTop: "env(safe-area-inset-top)" }}>
        <div className="mx-auto flex h-[60px] max-w-[1100px] items-center justify-between gap-4 px-6">
          <Link to="/" className="flex min-h-11 min-w-0 items-center gap-2.5">
            <BrandLogo size={28} className="h-7 w-7 shrink-0" />
            <span className="truncate text-[15px] font-medium">Career Chronicles</span>
          </Link>
          <nav className="flex shrink-0 items-center gap-6 text-[15px]">
            <a
              href="#how"
              onClick={scrollToHow}
              className="hidden min-h-11 items-center text-ov-muted transition-colors duration-200 hover:text-ov-text sm:inline-flex"
            >
              How it works
            </a>
            {signedIn ? (
              <Link to="/karrierer" className="inline-flex min-h-11 items-center">
                My careers
              </Link>
            ) : (
              <Link to="/auth" className="inline-flex min-h-11 items-center">
                Sign in
              </Link>
            )}
          </nav>
        </div>
      </header>

      <main className="mx-auto max-w-[1100px] px-6">
        <section className="grid items-center gap-12 pb-10 pt-12 lg:grid-cols-[minmax(0,1fr)_400px] lg:gap-16 lg:pt-24">
          <div>
            <p className={label}>Your FC Career Mode companion</p>
            <h1 className="mt-4 !text-[40px] !font-normal !leading-[1.1] !tracking-[-0.03em] sm:!text-[56px]">
              Manage your career outside the game.
            </h1>
            <p className="mt-6 max-w-md text-[17px] leading-relaxed text-ov-muted">
              Take photos of your squad screen. Review the player data read by AI, then save your squad.
            </p>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:items-center">
              {start(primaryBtn)}
              <a href="#how" onClick={scrollToHow} className={`${quietBtn} sm:hidden`}>
                How it works
              </a>
            </div>
            <p className={`${label} mt-4`}>Free to use.</p>
          </div>

          {/* A picture of the app's Overview, with made-up players. */}
          <div aria-label="Example of the app's Overview" role="img" className="rounded-xl bg-ov-card p-6">
            <p className={label}>Avg. OVR</p>
            <p className="mt-2 text-[56px] font-light leading-none tracking-[-0.04em] tabular-nums">78.4</p>
            <p className={`${label} mt-4`}>26 players · 3 on loan · €647m · 24.6 yrs</p>

            <p className={`${label} mt-8`}>Needs attention</p>
            {previewNeeds.map((text) => (
              <p key={text} className="flex min-h-14 items-center justify-between gap-4 border-b border-ov-line text-[15px]">
                <span className="flex min-w-0 items-center gap-3">
                  <span className="size-1.5 shrink-0 rounded-full bg-ov-warn" />
                  <span className="truncate">{text}</span>
                </span>
                <ArrowRight className="size-4 shrink-0 text-ov-muted" />
              </p>
            ))}

            <p className={`${label} mt-8`}>Top players</p>
            {previewPlayers.map((player) => (
              <p key={player.name} className="flex min-h-16 items-center justify-between gap-4 border-b border-ov-line text-[15px] last:border-b-0">
                <span className="min-w-0">
                  <span className="block truncate font-medium">{player.name}</span>
                  <span className={`${label} mt-1 block`}>{player.pos}</span>
                </span>
                <span className="flex shrink-0 items-baseline gap-2">
                  <span className="text-xl tabular-nums">{player.ovr}</span>
                  <span className={label}>OVR</span>
                </span>
              </p>
            ))}
          </div>
        </section>

        <section id="how" className="scroll-mt-6 pt-10 lg:pt-20">
          <h2 className={`${label} !font-normal`}>How it works</h2>
          <ol className="mt-2 border-t border-ov-line">
            {steps.map((step, index) => (
              <li key={step.title} className="grid grid-cols-[2rem_minmax(0,1fr)] gap-2 border-b border-ov-line py-5">
                <span className="text-[15px] tabular-nums text-ov-muted">{index + 1}</span>
                <span>
                  <span className="block text-[15px] font-medium">{step.title}</span>
                  <span className="mt-1 block text-[15px] leading-relaxed text-ov-muted">{step.text}</span>
                </span>
              </li>
            ))}
          </ol>
        </section>

        <section className="py-20 lg:py-28">
          <h2 className="!text-[32px] !font-normal !leading-[1.15] !tracking-[-0.03em] sm:!text-[40px]">
            Your next season starts here.
          </h2>
          <p className="mt-4 text-[15px] text-ov-muted">Free to use. Works on your phone, tablet and computer.</p>
          <div className="mt-8 flex flex-col sm:flex-row">
            {start(quietBtn, "Create your account")}
          </div>
        </section>
      </main>

      <SiteFooter />
    </div>
  );
}
