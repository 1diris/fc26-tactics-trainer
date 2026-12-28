import { createFileRoute, Link } from "@tanstack/react-router";
import { SiteFooter } from "@/components/site-footer";
import { BrandLogo } from "@/components/brand-logo";

export const Route = createFileRoute("/terms")({
  staticData: { sitemap: true },
  head: () => ({
    meta: [
      { title: "Terms of Service — Career Chronicles" },
      {
        name: "description",
        content:
          "The terms for using Career Chronicles, an independent companion tool for EA Sports FC Career Mode.",
      },
      { property: "og:title", content: "Terms of Service — Career Chronicles" },
      {
        property: "og:description",
        content:
          "Account rules, your content, acceptable use and liability for Career Chronicles.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: TermsPage,
});

function TermsPage() {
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
          Terms of Service
        </h1>
        <p className="mt-2 text-[13px] text-ov-muted">Last updated: 22 September 2026</p>

        <div className="mt-10 space-y-10">
          <section className="border-t border-ov-line pt-6">
            <h2 className="text-[17px] font-medium text-ov-text">
              What Career Chronicles is
            </h2>
            <p className="mt-3 text-[15px] leading-relaxed text-ov-muted">
              Career Chronicles is an independent, unofficial companion tool for EA Sports FC
              Career Mode. We are not affiliated with, endorsed by, or connected to EA Sports,
              Electronic Arts, or any of their brands, trademarks or licensed content.
            </p>
          </section>

          <section className="border-t border-ov-line pt-6">
            <h2 className="text-[17px] font-medium text-ov-text">Your account</h2>
            <p className="mt-3 text-[15px] leading-relaxed text-ov-muted">
              You are responsible for keeping your login credentials secure. You must be at least
              16 years old to create an account (in line with GDPR's minimum age for consent
              without parental approval).
            </p>
          </section>

          <section className="border-t border-ov-line pt-6">
            <h2 className="text-[17px] font-medium text-ov-text">Your content</h2>
            <p className="mt-3 text-[15px] leading-relaxed text-ov-muted">
              You own the data and screenshots you upload. By uploading a screenshot, you confirm
              you have the right to do so, and you give us permission to process it solely to
              extract and store the data you approve.
            </p>
          </section>

          <section className="border-t border-ov-line pt-6">
            <h2 className="text-[17px] font-medium text-ov-text">Acceptable use</h2>
            <p className="mt-3 text-[15px] leading-relaxed text-ov-muted">
              Don't use the app to upload content you don't have rights to, attempt to disrupt the
              service, or misuse the AI extraction feature outside its intended purpose.
            </p>
          </section>

          <section className="border-t border-ov-line pt-6">
            <h2 className="text-[17px] font-medium text-ov-text">No warranty</h2>
            <p className="mt-3 text-[15px] leading-relaxed text-ov-muted">
              The app is provided "as is". AI-extracted data may contain errors — always review it
              before confirming. We are not liable for decisions made based on data in the app.
            </p>
          </section>

          <section className="border-t border-ov-line pt-6">
            <h2 className="text-[17px] font-medium text-ov-text">
              Changes and termination
            </h2>
            <p className="mt-3 text-[15px] leading-relaxed text-ov-muted">
              We may update these terms or the app over time. You can delete your account at any
              time. We may suspend accounts that violate these terms.
            </p>
          </section>

          <section className="border-t border-ov-line pt-6">
            <h2 className="text-[17px] font-medium text-ov-text">Governing law</h2>
            <p className="mt-3 text-[15px] leading-relaxed text-ov-muted">
              These terms are governed by Danish law.
            </p>
          </section>

          <section className="border-t border-ov-line pt-6">
            <h2 className="text-[17px] font-medium text-ov-text">Contact</h2>
            <p className="mt-3 text-[15px] leading-relaxed text-ov-muted">
              <a className="text-ov-text underline" href="mailto:careerchronicl3s@gmail.com">
                careerchronicl3s@gmail.com
              </a>
            </p>
          </section>
        </div>
      </main>

      <SiteFooter />
    </div>
  );
}
