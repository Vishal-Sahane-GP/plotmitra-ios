import { Platform } from 'react-native';
import {
  ErrorCode, fetchProducts, finishTransaction, getAvailablePurchases, getPendingTransactionsIOS,
  initConnection, purchaseUpdatedListener, requestPurchase, restorePurchases, type Purchase,
} from 'expo-iap';
import { api, ApiError } from './api';
import { PLANS, type Plan } from './plans';

/**
 * Plans bought with Apple In-App Purchase (non-renewing subscriptions).
 *
 * Apple charges the user, then the server checks Apple's signed purchase and starts the plan
 * (docs/apple-payments.md describes the route). A purchase is only finished after the server has accepted
 * it: until then Apple hands it to the app again on every start, so a payment is never lost.
 */
const VERIFY = '/payments/apple/verify';

export type ApplePrice = { label: string; amount: number | null };

/** A message that can be shown to the user as it is */
export class PurchaseMessage extends Error {}

const PRODUCT_IDS = [...PLANS.monthly, ...PLANS.yearly].flatMap((p) => (p.productId ? [p.productId] : []));

/**
 * The PlotMitra user id inside every purchase (Apple wants a UUID), so a purchase of one account is not
 * given to another account that logs in on the same iPhone.
 */
export const accountToken = (userId: number) => `00000000-0000-4000-8000-${userId.toString(16).padStart(12, '0')}`;

const isMine = (p: Purchase, userId: number) => {
  const token = 'appAccountToken' in p ? p.appAccountToken : null;
  return !token || token.toLowerCase() === accountToken(userId);
};

let connecting: Promise<boolean> | null = null;
const connect = () => {
  if (Platform.OS !== 'ios') throw new PurchaseMessage('Plans can be bought in the iPhone app.');
  connecting ??= initConnection().catch((e) => { connecting = null; throw e; });
  return connecting;
};

/** Apple's price of each plan, in the user's currency and with tax. Products Apple does not know are left out. */
export async function loadPrices(): Promise<Record<string, ApplePrice>> {
  await connect();
  const found = (await fetchProducts({ skus: PRODUCT_IDS, type: 'all' })) ?? [];
  return Object.fromEntries(found.map((p) => [p.id, { label: p.displayPrice, amount: p.price ?? null }]));
}

/** Nobody may be charged before the server can start plans paid through Apple: its route must exist */
async function requireServer() {
  try {
    await api(VERIFY, { body: {} });
  } catch (e) {
    const status = e instanceof ApiError ? e.status : 0;
    if (status === 400 || status === 422) return; // the route is there and only misses the purchase
    if (status === 404 || status === 405) throw new PurchaseMessage('Plans are not on sale in the iPhone app yet.');
    throw new PurchaseMessage('Could not reach PlotMitra. You have not been charged. Please try again.');
  }
}

// The same purchase can arrive twice at once (from buy() and from Apple's listener): send it once
const sending = new Map<string, Promise<void>>();

/** Server first, then Apple. Throws when the server did not accept it; the purchase then stays open. */
function deliver(p: Purchase): Promise<void> {
  const running = sending.get(p.id);
  if (running) return running;
  const job = (async () => {
    await api(VERIFY, { body: { signed_transaction: p.purchaseToken }, timeoutMs: 30000 });
    // The plan is on now. If this fails, Apple sends the purchase again and the server accepts the repeat
    await finishTransaction({ purchase: p, isConsumable: false }).catch(() => {});
  })().finally(() => sending.delete(p.id));
  sending.set(p.id, job);
  return job;
}

/** A paid plan of this account. Refunded ones are left out: the server refuses them, and they must not block a new purchase */
const isOpenPlan = (p: Purchase, userId: number) =>
  p.purchaseState === 'purchased' && !('revocationDateIOS' in p && p.revocationDateIOS) && !!p.purchaseToken && PRODUCT_IDS.includes(p.productId) && isMine(p, userId);

/** Sends each purchase to the server; returns how many it accepted */
async function deliverAll(purchases: Purchase[], userId: number) {
  const results = await Promise.allSettled(purchases.filter((p) => isOpenPlan(p, userId)).map(deliver));
  return { total: results.length, accepted: results.filter((r) => r.status === 'fulfilled').length };
}

async function deliverUnfinished(userId: number) {
  await connect();
  return deliverAll((await getPendingTransactionsIOS()) as Purchase[], userId);
}

const PAID_NOT_STARTED =
  'Apple has your payment, but your plan could not be started yet. Do not pay again: the app keeps trying, or tap "Restore purchases".';

/** Shows Apple's payment sheet. 'waiting' = Ask to Buy: a parent still has to approve. */
export async function buyPlan(plan: Plan, userId: number): Promise<'done' | 'cancelled' | 'waiting'> {
  if (!plan.productId) throw new PurchaseMessage('This plan is not available.');
  await requireServer();

  // Never take money again while an earlier payment has not been turned into a plan
  const earlier = await deliverUnfinished(userId);
  if (earlier.accepted) return 'done';
  if (earlier.total) throw new PurchaseMessage(PAID_NOT_STARTED);

  let bought: Purchase | undefined;
  try {
    const result = await requestPurchase({
      request: { apple: { sku: plan.productId, appAccountToken: accountToken(userId) } },
      type: 'subs',
    });
    bought = (Array.isArray(result) ? result[0] : result) ?? undefined;
  } catch (e) {
    const code = (e as { code?: string }).code;
    if (code === ErrorCode.UserCancelled) return 'cancelled';
    if (code === ErrorCode.DeferredPayment || code === ErrorCode.Pending) return 'waiting';
    if (code === ErrorCode.IapNotAvailable) throw new PurchaseMessage('Purchases are switched off on this iPhone (Screen Time settings).');
    throw new PurchaseMessage('Apple could not complete the payment. Please try again.');
  }
  if (!bought) return 'cancelled';
  try {
    await deliver(bought);
  } catch {
    throw new PurchaseMessage(PAID_NOT_STARTED);
  }
  return 'done';
}

/** "Restore purchases" (Apple may ask for the Apple ID password). True when a purchase of this account was found. */
export async function restorePlan(userId: number): Promise<boolean> {
  await connect();
  try {
    await restorePurchases();
  } catch (e) {
    if ((e as { code?: string }).code === ErrorCode.UserCancelled) return false;
    throw new PurchaseMessage('Could not reach the App Store. Please try again.');
  }
  const [open, past] = await Promise.all([getPendingTransactionsIOS(), getAvailablePurchases({ onlyIncludeActiveItemsIOS: true })]);
  const each = new Map([...past, ...(open as Purchase[])].map((p) => [p.id, p]));
  const { total, accepted } = await deliverAll([...each.values()], userId);
  if (total && !accepted) throw new PurchaseMessage('Your purchase was found, but PlotMitra could not confirm it. Please try again later.');
  return accepted > 0;
}

/**
 * While logged in: finishes purchases the app could not complete earlier (no internet, app closed) and those
 * approved later by a parent. `onStarted` runs when a plan was started.
 */
export function watchPurchases(userId: number, onStarted: () => void): () => void {
  if (Platform.OS !== 'ios') return () => {};
  const sub = purchaseUpdatedListener((p) => {
    if (isOpenPlan(p, userId)) deliver(p).then(onStarted, () => {});
  });
  deliverUnfinished(userId).then((r) => { if (r.accepted) onStarted(); }, () => {});
  return () => sub.remove();
}
