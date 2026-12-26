import { ADVICE_LABEL, type YouthAction } from "@/lib/youth-advice";

/** The advice as plain text, in the calm style of the rest of the app. */
export function YouthAdvicePill({ action }: { action: YouthAction }) {
  return <span className="whitespace-nowrap text-ov-text">{ADVICE_LABEL[action]}</span>;
}
