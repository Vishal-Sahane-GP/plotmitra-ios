import { kv } from './kv';

// Rating-card frequency rules (same as web feedbackEvents.js)
const DAY = 24 * 60 * 60 * 1000;
const SHOW_EVERY_DAYS = 60;      // at most once every 2 months
const AFTER_DISMISS_DAYS = 90;   // ✕ = quiet for 3 months
const AFTER_SUBMIT_DAYS = 180;   // sent feedback = quiet for 6 months

const KEYS = {
  shownAt: 'fb_prompt_shown_at',
  dismissedAt: 'fb_prompt_dismissed_at',
  submittedAt: 'fb_submitted_at',
};

export function canShowPrompt(isLoggedIn: boolean) {
  const now = Date.now();
  if (!isLoggedIn) return false;
  if (now - kv.getNumber(KEYS.shownAt) < SHOW_EVERY_DAYS * DAY) return false;
  if (now - kv.getNumber(KEYS.dismissedAt) < AFTER_DISMISS_DAYS * DAY) return false;
  if (now - kv.getNumber(KEYS.submittedAt) < AFTER_SUBMIT_DAYS * DAY) return false;
  return true;
}

export const markPromptShown = () => kv.set(KEYS.shownAt, Date.now());
export const markPromptDismissed = () => kv.set(KEYS.dismissedAt, Date.now());
export const markFeedbackSubmitted = () => kv.set(KEYS.submittedAt, Date.now());
