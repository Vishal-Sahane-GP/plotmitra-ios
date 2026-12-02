# Apple payments: how it works and how to switch it on

> **Not in use:** the app pays with Razorpay again. The app's Apple payment code is in commit `f364593`.

The iPhone app sells the plans with Apple In-App Purchase (non-renewing subscriptions). Apple charges the user, the app
sends Apple's signed purchase to the backend, and the backend checks it and starts the plan. Until the backend part is
live and set up, the app charges nobody.

## Products (App Store Connect → In-App Purchases → Non-Renewing Subscription)

| Product ID | plan_id | Length |
|---|---|---|
| `com.plotmitra.app.basic.monthly` | 2 | 30 days |
| `com.plotmitra.app.pro.monthly` | 3 | 30 days |
| `com.plotmitra.app.basic.yearly` | 4 | 365 days |
| `com.plotmitra.app.pro.yearly` | 5 | 365 days |

## Putting the backend live (`plotmitraback`)

Files: `core/apple.py`, `routes/apple_payment.py` (new), `core/config.py`, `main.py`, `routes/payment.py`, `requirements.txt`.

1. On the server, **before** restarting: `pip install app-store-server-library==3.1.2`. Without it the whole backend does not start.
2. Copy the files. `routes/payment.py` must go with them: the Apple route relies on its payment fix.
3. Add to `.env`:
   ```
   APPLE_APP_ID=1234567890
   APPLE_SANDBOX_MOBILES=9876543210,9123456789
   ```
   `APPLE_APP_ID` is the number under App Store Connect → App Information → Apple ID. `APPLE_SANDBOX_MOBILES` are the
   testers' login numbers: test purchases are free, so only these numbers and `TEST_MOBILE` get a plan from them.
   Apple's reviewer must log in with `TEST_MOBILE`.
4. Restart, then check: `POST https://plotmitra.geopulsea.com/api/api/v1/payments/apple/verify` without login must answer 401
   (503 = `APPLE_APP_ID` is missing, 404 = the new code is not running).
5. App Store Connect → App Information → App Store Server Notifications, version 2, for Production **and** Sandbox:
   `https://plotmitra.geopulsea.com/api/api/v1/payments/apple/notifications`

No `.p8` key and no database change are needed.

## The routes

`POST /payments/apple/verify` (login), body `{ "signed_transaction": "<StoreKit 2 JWS>" }`

| Reply | Meaning | What the app does |
|---|---|---|
| 200 | Plan started, or this purchase was already used by this user | finishes the purchase |
| 400 | Not genuine, another user's, refunded, or a test purchase by a normal user | keeps it and tries again later |
| 422 | Nothing sent: the app's check before every payment | shows Apple's payment sheet |
| 503 | `APPLE_APP_ID` missing | charges nobody |

Purchases are saved in `payment_transactions` with `razorpay_order_id` = `apple_<transaction id>`, so one purchase starts one
plan. The period starts when the server accepts it. `appAccountToken` ends with the PlotMitra user id in hexadecimal.

`POST /payments/apple/notifications` is called by Apple. A refund marks the payment `refunded` and ends that plan.
