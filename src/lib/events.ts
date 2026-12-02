// Tiny app-wide event bus (the web app used window CustomEvents for the same thing).
type Handler<T> = (payload: T) => void;

function channel<T = void>() {
  const handlers = new Set<Handler<T>>();
  return {
    emit: (payload: T) => handlers.forEach((h) => h(payload)),
    on: (h: Handler<T>) => {
      handlers.add(h);
      return () => { handlers.delete(h); };
    },
  };
}

export type FeedbackOpen = { rating?: string; source?: string };

export const events = {
  openFeedback: channel<FeedbackOpen>(),
  success: channel<void>(),   // a "good moment": report downloaded, plot saved…
  openLogin: channel<void>(),
  openPayment: channel<void>(),
  mapTap: channel<void>(),    // any tap on the map (the search bar closes its result list)
};

export const openFeedback = (detail: FeedbackOpen = {}) => events.openFeedback.emit(detail);
export const notifySuccess = () => events.success.emit();
