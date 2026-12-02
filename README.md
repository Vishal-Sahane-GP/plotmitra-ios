# PlotMitra — React Native app

Expo SDK 58 + Expo Router rewrite of `../plotmitrafront` (the mobile layout). Same backend (`../plotmitraback`, `https://plotmitra.geopulsea.com/api/api`).

## Run on an Android phone

The map (MapLibre) is a native module, so **Expo Go cannot run this app**. Use a development build:

```bash
npm install
npx eas-cli@latest login                      # free Expo account
npx eas-cli@latest build --profile development --platform android
```

Install the APK that EAS links to on the phone, then on the computer:

```bash
npx expo start --dev-client                   # same Wi-Fi, or add --tunnel
```

Open the installed app and it loads the code from the computer. Code changes reload instantly; rebuild only when native packages change.

Other builds:

- `--profile preview`: a standalone APK for sharing with testers. It doesn't need the computer.
- `--profile production`: an AAB for the Play Store.

## Configuration

- `.env` holds `EXPO_PUBLIC_GOOGLE_MAPS_API_KEY` (Places search). It is git-ignored.
- `app.json`: the Android package is `com.plotmitra.rn`, so the app installs next to the old one. Change it to `com.plotmitra.app` (and raise `versionCode` above the Play Store one) when it replaces the old app.

## Structure

```
src/app/                 routes: index → welcome | map, login (modal)
src/auth/AuthContext     session, profile/plan, token refresh timer, logout
src/lib/                 api (auth + refresh), planRequest (402/403 → plan lock, file download/share),
                         bookmarks, plans, kv (sync AsyncStorage cache), events (app-wide bus)
src/map/                 layers.ts (all sources/layers from addLayers.js), MapContext (state + tools), PlotMap
src/components/ui.tsx    Sheet, buttons, switch, lock card, toast, back-button handling
src/features/
  search/                Google Places + typed coordinates
  map/                   NavBar, MapControls (basemap, measure, slope, locate, opacity, compare, chat), DP layers sheet
  plot/                  peek card, Insights page (Overview/Owners/Zoning/Rates/Risks), Export sheet, share, save
  insights/              owner / zone / rate / risk panels, Land Insights sheet (plot, KML upload, draw)
  tools/                 measure, slope (+ SVG elevation chart), satellite history, compare slider, legend
  download/              Download panel (from map or District→Taluka→Village→Gut)
  account/               Account, Saved plots
  chat/                  Land Assistant (Pro)
  payment/               plans, paid with Apple In-App Purchase (lib/applePay.ts; backend part: docs/apple-payments.md)
  feedback/              feedback form + rating prompt
  guide/                 "Zoom in to explore" card
```

## Differences from the web app

| Area | Web (Capacitor) | This app |
|---|---|---|
| OTP | 4 separate inputs; server errors hidden; "resend" re-sent a new OTP | one input with SMS autofill; real server message shown; uses `/auth/resend-otp`; "Get code on call" |
| Keyboard | Capacitor `resize: none` | `KeyboardAvoidingView` on every form |
| Map | MapLibre GL JS in a WebView | MapLibre Native |
| Compare slider | WebGL scissor on the canvas | a second, basemap-only map over the top part, camera kept in step |
| Elevation chart | recharts | react-native-svg chart (drag to scrub) |
| Payment | `capacitor-razorpay` | Apple In-App Purchase (`expo-iap`), required by Apple for plans |
| Downloads | browser download | saved to the cache folder, then the Android share sheet (Save to Files / Drive / WhatsApp) |
| Session | refreshed only at startup | refreshed a minute before expiry, so map tiles keep loading |
| Analytics / GPS save | URLs are commented out in `analytics.js`, so nothing is sent | not ported (nothing is sent) |
| Independence offer popup | ended 15 Aug 2026 | not ported (plan kept in `plans.ts`) |
| Desktop layout, 3D terrain (Cesium) | desktop only | not ported (mobile app) |

## Checks

```bash
npx tsc --noEmit
npx expo lint        # 0 errors; warnings are React Compiler rules (compiler not enabled)
npx expo-doctor
```
