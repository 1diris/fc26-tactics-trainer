import { useState } from "react";
import { ChevronDown, Trophy } from "lucide-react";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import type { Challenge } from "@/lib/challenges/catalogue";
import { storyBadges, storySteps, tokenCount, type DrawnCard, type Extras, type SeasonClose } from "@/lib/challenges/extras";

const quiet = "inline-flex min-h-11 items-center gap-2 rounded-xl border border-ov-line px-4 text-[15px] text-ov-text transition-colors duration-200 hover:bg-ov-card disabled:opacity-50";
const label = "text-[13px] text-ov-muted";
const RESULT_TEXT = { success: "Completed · +1 token", failed: "Failed · No token", skipped: "Skipped · No token" } as const;

export function EventCard({ period, card, state, canDraw, left, busy, onDraw, onResult }: {
  period: string; card: { title: string; text: string } | undefined; state: DrawnCard | undefined; canDraw: boolean; left: number; busy: boolean;
  onDraw: () => void; onResult: (result: "success" | "failed" | "skipped" | null) => void;
}) {
  return (
    <section className="border-b border-ov-line py-4 pl-4" aria-label={`${period} event card`}>
      <p className={label}>Event card</p>
      {!state ? (
        <>
          <p className="mt-1 text-[13px] leading-relaxed text-ov-muted">One random card for {period.toLowerCase()}. Success earns 1 token; failing or skipping costs nothing.</p>
          {canDraw
            ? <button type="button" className={`${quiet} mt-3`} disabled={busy || left === 0} onClick={onDraw}>Draw card</button>
            : <p className="mt-1 text-[13px] text-ov-muted">Drawn when this season starts.</p>}
        </>
      ) : (
        <>
          <p className="mt-1 text-[15px] font-medium">{card?.title ?? "Card"}</p>
          <p className="mt-1 text-[13px] leading-relaxed text-ov-muted">{card?.text}</p>
          {state.result === null ? (
            <div className="mt-3 flex flex-wrap gap-2">
              <button type="button" className={quiet} disabled={busy} onClick={() => onResult("success")}>Completed</button>
              <button type="button" className={quiet} disabled={busy} onClick={() => onResult("failed")}>Failed</button>
              <button type="button" className={quiet} disabled={busy} onClick={() => onResult("skipped")}>Skip</button>
            </div>
          ) : (
            <p className="mt-2 flex flex-wrap items-center gap-x-3 text-[13px]">
              <span>{RESULT_TEXT[state.result]}</span>
              <button type="button" className="min-h-11 text-ov-muted underline underline-offset-4" disabled={busy} onClick={() => onResult(null)}>Change</button>
            </p>
          )}
        </>
      )}
    </section>
  );
}

export function TokensSection({ challenge, extras, penaltyCount, busy, onSpend }: { challenge: Challenge; extras: Extras; penaltyCount: number; busy: boolean; onSpend: (optionId: string) => void }) {
  const [confirm, setConfirm] = useState<string | null>(null);
  const tokens = tokenCount(extras);
  const text = (id: string) => challenge.tokenCosts?.find((option) => option.id === id)?.text ?? id;
  return (
    <details className="ov-section">
      <summary><span>Tokens<span className="text-ov-muted"> · {tokens.balance}</span></span><ChevronDown className="ov-chevron size-4" aria-hidden /></summary>
      <div className="pb-4">
        <p className="text-[13px] text-ov-muted">Earned {tokens.earned} · Spent {tokens.spent}. A completed event card earns 1 token.</p>
        <ul className="mt-2">
          {(challenge.tokenCosts ?? []).map((option) => (
            <li key={option.id} className="border-t border-ov-line py-3">
              <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3">
                <span className="min-w-0">
                  <span className="block text-[15px]">{option.text}</span>
                  <span className="block text-[13px] text-ov-muted">{option.cost} token{option.cost === 1 ? "" : "s"}</span>
                </span>
                {confirm !== option.id && <button type="button" className={quiet} disabled={busy || tokens.balance < option.cost || (option.id === "c26-t2" && penaltyCount === 0)} onClick={() => setConfirm(option.id)}>Spend</button>}
              </div>
              {option.id === "c26-t2" && penaltyCount === 0 && <p className="mt-1 text-[13px] text-ov-muted">No penalties to remove.</p>}
              {confirm === option.id && (
                <div className="mt-3">
                  <p className="text-[15px]">Spend {option.cost} token{option.cost === 1 ? "" : "s"}? You get: {option.id === "c26-t2" ? "removal of one −5 p penalty" : option.text.charAt(0).toLowerCase() + option.text.slice(1)}. This cannot be undone.</p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <button type="button" className={quiet} disabled={busy || tokens.balance < option.cost || (option.id === "c26-t2" && penaltyCount === 0)} onClick={() => { onSpend(option.id); setConfirm(null); }}>Confirm</button>
                    <button type="button" className={quiet} onClick={() => setConfirm(null)}>Cancel</button>
                  </div>
                </div>
              )}
            </li>
          ))}
        </ul>
        {extras.tokensSpent.length > 0 && (
          <>
            <p className={`${label} mt-2`}>Spent</p>
            <ul aria-label="Spent tokens">
              {extras.tokensSpent.map((entry, index) => (
                <li key={`${entry.at}-${index}`} className="py-1 text-[13px] text-ov-muted">{text(entry.optionId)} · {entry.cost} token{entry.cost === 1 ? "" : "s"}</li>
              ))}
            </ul>
          </>
        )}
      </div>
    </details>
  );
}

export function StoriesSection({ challenge, extras, busy, onStep }: { challenge: Challenge; extras: Extras; busy: boolean; onStep: (storyId: string, done: number) => void }) {
  const stories = challenge.stories ?? [];
  const complete = storyBadges(challenge, extras).length;
  return (
    <details className="ov-section">
      <summary><span>Player stories<span className="text-ov-muted"> · {complete} of {stories.length}</span></span><ChevronDown className="ov-chevron size-4" aria-hidden /></summary>
      <div className="pb-4">
        <p className="text-[13px] leading-relaxed text-ov-muted">No points. A completed story gives a badge. {challenge.storiesNote}</p>
        {stories.map((story) => {
          const done = storySteps(challenge, extras, story.id);
          return (
            <section key={story.id} className="border-t border-ov-line py-3 first:border-t-0" aria-label={story.title}>
              <h3 className="text-[15px] font-medium">{story.player}{story.player !== story.title && <span className="font-normal text-ov-muted"> · {story.title}</span>}</h3>
              <ul>
                {story.steps.map((step, index) => (
                  <li key={step} className="flex items-start gap-3">
                    <span className="flex size-11 shrink-0 items-center justify-center">
                      <Checkbox
                        aria-label={`${story.title}: ${step}`}
                        checked={index < done}
                        // Steps follow each other: tick the next one, or untick the latest.
                        disabled={busy || (index !== done && index !== done - 1)}
                        onCheckedChange={(value) => onStep(story.id, value === true ? index + 1 : index)}
                        className="size-5 border-ov-muted data-[state=checked]:border-ov-text data-[state=checked]:bg-ov-text data-[state=checked]:text-ov-bg"
                      />
                    </span>
                    <span className={`min-w-0 flex-1 py-2.5 text-[15px] leading-6 ${index < done ? "" : "text-ov-muted"}`}>{step}</span>
                  </li>
                ))}
              </ul>
              {done === story.steps.length && <p className="text-[13px]">Badge earned: {story.title}</p>}
            </section>
          );
        })}
      </div>
    </details>
  );
}

export function BadgesSection({ challenge, extras, secret }: { challenge: Challenge; extras: Extras; secret: { total: number; found: { id: string; title: string; text: string }[] } }) {
  const stories = storyBadges(challenge, extras);
  return (
    <details className="ov-section">
      <summary><span>Badges<span className="text-ov-muted"> · {stories.length + secret.found.length} earned</span></span><ChevronDown className="ov-chevron size-4" aria-hidden /></summary>
      <div className="pb-4">
        <p className={label}>Story badges</p>
        {stories.length === 0 ? <p className="py-2 text-[15px] text-ov-muted">None yet. Complete a player story to earn one.</p> : (
          <ul aria-label="Story badges">{stories.map((story) => <li key={story.id} className="py-2 text-[15px]">{story.title}{story.player !== story.title && <span className="text-ov-muted"> · {story.player}</span>}</li>)}</ul>
        )}
        <p className={`${label} mt-3`}>Secret badges · {secret.found.length} of {secret.total} found</p>
        <ul aria-label="Secret badges">
          {secret.found.map((badge) => (
            <li key={badge.id} className="py-2">
              <span className="block text-[15px]">{badge.title}</span>
              {badge.text && <span className="block text-[13px] text-ov-muted">{badge.text}</span>}
            </li>
          ))}
          {secret.found.length < secret.total && <li className="py-2 text-[15px] text-ov-muted">{secret.total - secret.found.length} hidden until earned</li>}
        </ul>
      </div>
    </details>
  );
}

export type SeasonAnswers = { bestMoment: string; trophies: string[]; unbeaten: boolean; profit: boolean; cityWins: number };
export function SeasonSummary({ challenge, season, closed, summary, canFinish, busy, onSave }: {
  challenge: Challenge; season: number; closed: SeasonClose | undefined; canFinish: boolean; busy: boolean;
  summary: { points: number; max: number; cardsDrawn: number; cardsCompleted: number; rank: string | null };
  onSave: (answers: SeasonAnswers) => Promise<unknown>;
}) {
  const [editing, setEditing] = useState(false);
  const [answers, setAnswers] = useState<SeasonAnswers>({ bestMoment: closed?.bestMoment ?? "", trophies: closed?.trophies ?? [], unbeaten: closed?.unbeaten ?? false, profit: closed?.profit ?? false, cityWins: closed?.cityWins ?? 0 });
  const review = challenge.seasonReview;
  const trophies = review ? [review.league, ...review.cups, review.europe] : [];
  const box = "size-5 border-ov-muted data-[state=checked]:border-ov-text data-[state=checked]:bg-ov-text data-[state=checked]:text-ov-bg";
  const figures = (
    <dl className="mt-2 grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-3">
      <div><dt className={label}>Points</dt><dd className="mt-1 text-[15px] tabular-nums">{summary.points} / {summary.max}</dd></div>
      <div><dt className={label}>Cards completed</dt><dd className="mt-1 text-[15px] tabular-nums">{summary.cardsCompleted} of {summary.cardsDrawn}</dd></div>
      <div><dt className={label}>Rank</dt><dd className="mt-1 text-[15px]">{summary.rank ?? "–"}</dd></div>
    </dl>
  );
  if (!closed && !editing) {
    return canFinish
      ? <div className="border-b border-ov-line py-4 pl-4"><button type="button" className={quiet} onClick={() => setEditing(true)}>Finish season {season}</button></div>
      : null;
  }
  if (closed && !editing) {
    return (
      <section className="border-b border-ov-line py-4 pl-4" aria-label={`Season ${season} summary`}>
        <h4 className="text-[15px] font-medium">Season {season} summary</h4>
        {figures}
        <p className={`${label} mt-3`}>Best moment</p>
        <p className="mt-1 whitespace-pre-wrap break-words text-[15px] leading-relaxed">{closed.bestMoment || "–"}</p>
        <button type="button" className="mt-1 min-h-11 text-[13px] text-ov-muted underline underline-offset-4" onClick={() => setEditing(true)}>Edit summary</button>
      </section>
    );
  }
  return (
    <form
      className="border-b border-ov-line py-4 pl-4"
      aria-label={`Season ${season} summary`}
      onSubmit={(event) => { event.preventDefault(); void onSave(answers).then(() => setEditing(false)).catch(() => undefined); }}
    >
      <h4 className="text-[15px] font-medium">Season {season} summary</h4>
      {figures}
      <label className="mt-4 block">
        <span className={label}>Best moment</span>
        <textarea
          value={answers.bestMoment} maxLength={500} rows={3}
          onChange={(event) => setAnswers({ ...answers, bestMoment: event.target.value })}
          className="mt-1 block w-full rounded-xl border border-ov-line bg-transparent px-3 py-2 text-[16px] leading-relaxed text-ov-text outline-hidden focus-visible:border-ov-text"
        />
      </label>
      {review && (
        <fieldset className="mt-3">
          <legend className={label}>How the season went</legend>
          {trophies.map((trophy) => (
            <label key={trophy} className="flex min-h-11 items-center gap-3 text-[15px]">
              <Checkbox className={box} checked={answers.trophies.includes(trophy)} onCheckedChange={(value) => setAnswers({ ...answers, trophies: value === true ? [...answers.trophies, trophy] : answers.trophies.filter((item) => item !== trophy) })} />
              Won the {trophy}
            </label>
          ))}
          <label className="flex min-h-11 items-center gap-3 text-[15px]">
            <Checkbox className={box} checked={answers.unbeaten} onCheckedChange={(value) => setAnswers({ ...answers, unbeaten: value === true })} />
            Unbeaten in the league all season
          </label>
          <label className="flex min-h-11 items-center gap-3 text-[15px]">
            <Checkbox className={box} checked={answers.profit} onCheckedChange={(value) => setAnswers({ ...answers, profit: value === true })} />
            Earned more than you spent on transfers
          </label>
          <label className="flex min-h-11 items-center justify-between gap-3 text-[15px]">
            {review.rivalLabel}
            <input
              type="number" inputMode="numeric" min={0} max={20} value={answers.cityWins}
              onChange={(event) => setAnswers({ ...answers, cityWins: Math.max(0, Math.min(20, Math.trunc(Number(event.target.value) || 0))) })}
              className="h-11 w-20 rounded-xl border border-ov-line bg-transparent px-3 text-right text-[16px] tabular-nums text-ov-text outline-hidden focus-visible:border-ov-text"
            />
          </label>
        </fieldset>
      )}
      <div className="mt-4 flex flex-wrap gap-2">
        <button type="submit" className={quiet} disabled={busy}>Save summary</button>
        <button type="button" className={quiet} onClick={() => setEditing(false)}>Cancel</button>
      </div>
    </form>
  );
}

/** The bigger celebration, kept for trophies. A normal goal gets a quiet notification instead. */
export function TrophyCelebration({ goal, onClose }: { goal: { text: string; points: number } | null; onClose: () => void }) {
  return (
    <Dialog open={goal !== null} onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogContent className="max-w-[min(92vw,400px)] rounded-xl border-ov-line bg-ov-card p-8 text-center text-ov-text">
        <Trophy className="trophy-pop mx-auto size-16 text-ov-accent" strokeWidth={1.25} aria-hidden />
        <DialogTitle className="mt-4 text-[22px] font-medium">Trophy won</DialogTitle>
        <DialogDescription className="mt-2 text-[15px] leading-relaxed text-ov-muted">{goal?.text}</DialogDescription>
        <p className="mt-3 text-[28px] font-medium tabular-nums">+{goal?.points} p</p>
        <button type="button" className={`${quiet} mx-auto mt-6`} onClick={onClose}>Continue</button>
      </DialogContent>
    </Dialog>
  );
}
