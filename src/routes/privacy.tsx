import { createFileRoute, Link } from "@tanstack/react-router";
import { SiteFooter } from "@/components/site-footer";
import { BrandLogo } from "@/components/brand-logo";

export const Route = createFileRoute("/privacy")({
  staticData: { sitemap: true },
  head: () => ({
    meta: [
      { title: "Privacy Policy — Career Chronicles" },
      {
        name: "description",
        content:
          "How Career Chronicles collects, uses and protects your account data, squad screenshots and career data.",
      },
      { property: "og:title", content: "Privacy Policy — Career Chronicles" },
      {
        property: "og:description",
        content:
          "What data Career Chronicles collects, how it is used, and your rights under GDPR.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: PrivacyPage,
});

function PrivacyPage() {
  return (
    <div className="ov-page flex min-h-screen flex-col text-ov-text">
      <header className="border-b border-ov-line">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-4">
          <Link to="/" className="inline-flex min-h-11 items-center gap-2.5 text-[15px] font-medium">
            <BrandLogo size={28} className="h-7 w-7 shrink-0" />
            Career Chronicles
          </Link>
        </div>
      </header>

      <main className="mx-auto w-full max-w-3xl flex-1 px-6 py-10 sm:py-16">
        <h1 className="text-[26px] font-normal tracking-[-0.03em]">
          Privacy Policy
        </h1>
        <p className="mt-2 text-[13px] text-ov-muted">Last updated: 27 December 2026</p>

        <div className="mt-10 space-y-10">
          <div className="border-t border-ov-line pt-6">
            <p className="text-[15px] leading-relaxed text-ov-muted">
              Career Chronicles ("we", "us") is an independent companion app for EA Sports FC
              Career Mode. This policy explains what data we collect and why.
            </p>
          </div>

          <section className="border-t border-ov-line pt-6">
            <h2 className="text-[17px] font-medium text-ov-text">What we collect</h2>
            <ul className="mt-3 list-disc space-y-2 pl-5 text-[15px] leading-relaxed text-ov-muted">
              <li>Account data: your email address, used for login and account recovery.</li>
              <li>
                Squad screenshots you upload: processed by AI to extract player data (name,
                position, overall, age, value, wage, contract). You review and confirm this data
                before it is saved.
              </li>
              <li>Career data you enter or confirm: players, seasons, tactics, transfers.</li>
              <li>Basic usage data needed to operate the app.</li>
            </ul>
          </section>

          <section className="border-t border-ov-line pt-6">
            <h2 className="text-[17px] font-medium text-ov-text">How we use it</h2>
            <p className="mt-3 text-[15px] leading-relaxed text-ov-muted">
              To provide the app's core function: turning your screenshots into an organized,
              historical record of your career. We do not sell your data or use it for advertising.
            </p>
          </section>

          <section className="border-t border-ov-line pt-6">
            <h2 className="text-[17px] font-medium text-ov-text">Third parties</h2>
            <ul className="mt-3 list-disc space-y-2 pl-5 text-[15px] leading-relaxed text-ov-muted">
              <li>Supabase: hosts our database, authentication and file storage.</li>
              <li>
                An AI provider processes uploaded screenshots to extract data. Squad photos are
                deleted when you save the import. Photos from unsaved, skipped or failed imports
                are deleted automatically after 7 days, no later than 8 days after upload.
                Challenge screenshots are deleted as soon as they have been read clearly, and
                otherwise within the same time limit. We keep only the structured data you
                approved.
              </li>
            </ul>
          </section>

          <section className="border-t border-ov-line pt-6">
            <h2 className="text-[17px] font-medium text-ov-text">Website analytics and cookies</h2>
            <p className="mt-3 text-[15px] leading-relaxed text-ov-muted">
              Lovable's analytics uses no cookies, stores nothing on your device, doesn't keep IP
              addresses and doesn't identify you. It records the pages visited, where you came
              from, your country, browser, operating system and device type, how long you stay,
              how fast pages load, errors, and which buttons and links you click. Detailed data is
              kept for 90 days and daily summaries for a year. Lovable collects this data for us.{" "}
              <a
                className="text-ov-text underline"
                href="https://lovable.dev/privacy"
                target="_blank"
                rel="noreferrer"
              >
                Lovable's privacy policy
              </a>{" "}
              explains how it handles it.
            </p>
            <p className="mt-3 text-[15px] leading-relaxed text-ov-muted">
              We record clicks and other actions for every visitor, unless your browser sends a
              Global Privacy Control signal. We count basic visit statistics for every visitor:
              pages visited, time on page, page speed and errors. This uses no cookies and doesn't
              identify you.
            </p>
            <p className="mt-3 text-[15px] leading-relaxed text-ov-muted">
              Our hosting provider sets one strictly necessary cookie. It makes sure every page you
              load comes from the same version of the site. It holds no information about you and
              expires within 7 days.
            </p>
          </section>

          <section className="border-t border-ov-line pt-6">
            <h2 className="text-[17px] font-medium text-ov-text">Your rights (GDPR)</h2>
            <p className="mt-3 text-[15px] leading-relaxed text-ov-muted">
              You can request access to, correction of, or deletion of your data at any time by
              contacting us at{" "}
              <a className="text-ov-text underline" href="mailto:careerchronicl3s@gmail.com">
                careerchronicl3s@gmail.com
              </a>
              . You can also delete your account and data directly from the app's settings.
            </p>
          </section>

          <section className="border-t border-ov-line pt-6">
            <h2 className="text-[17px] font-medium text-ov-text">Data retention</h2>
            <p className="mt-3 text-[15px] leading-relaxed text-ov-muted">
              We keep your account data as long as your account is active. You can request full
              deletion at any time.
            </p>
            <p className="mt-3 text-[15px] leading-relaxed text-ov-muted">
              When you delete a career, it is kept in 'Recently deleted' for 7 days so you can
              restore it. After that, the career and its photos are permanently deleted
              automatically, no later than 8 days after you deleted it. You can delete it
              immediately with 'Delete now'. Deleting your account removes all careers, including
              recently deleted ones, and all photos at once.
            </p>
          </section>

          <section className="border-t border-ov-line pt-6">
            <h2 className="text-[17px] font-medium text-ov-text">Contact</h2>
            <p className="mt-3 text-[15px] leading-relaxed text-ov-muted">
              <a className="text-ov-text underline" href="mailto:careerchronicl3s@gmail.com">
                careerchronicl3s@gmail.com
              </a>
            </p>
            <p className="mt-3 text-[15px] leading-relaxed text-ov-muted">
              This policy may be updated as the product evolves. We will note the date of the
              latest change above.
            </p>
          </section>
        </div>
      </main>

      <SiteFooter />
    </div>
  );
}
