# mobile.aifeedhq.com — AIFeedHQ Android & iOS Mobile App

React Native + Expo (SDK 58, TypeScript) client connected to the shared backend **`https://api.aifeedhq.com`** via Better Auth `Bearer` session/JWT and `X-Tenant-Id` + `X-Timezone`.

## Features Implemented

- **Auth & OTP Verification (`src/auth/AuthContext.tsx`, `src/screens/LoginScreen.tsx`):** Email/Password sign-in & registration, 6-digit Email OTP verification, Forgot/Reset Password via OTP, `expo-secure-store` encrypted token persistence, silent JWT refresh via `/api/auth/token`, multi-organization switching.
- **Dashboard (`src/screens/DashboardScreen.tsx`):** KPI metrics, Unlimited (`SUPER_ADMIN`) & Monthly quota meters, Workspace filter chips, `Sync Sheet Now`, upcoming & recent execution logs with tap-to-inspect `PostDetailModal`.
- **Posts & Schedule (`src/screens/SchedulerScreen.tsx`):** In-app composer (`Text`, `Image`, `Carousel`, `Reel`, `Story`, `Long_Video`), target `SocialChannel` picker, quick schedule presets, Google Sheet Preview, Sync Sheet Now, status filter chips, and `PostDetailModal` (full untruncated topic/caption/error + Meta PST-to-local diagnostics + 1-tap copy).
- **Unified Inbox (`src/screens/InboxScreen.tsx`):** Live AI auto-reply feed for Facebook comments & Messenger DMs across workspaces.
- **Channels & Workspaces (`src/screens/ChannelsScreen.tsx`):** Create/edit workspaces, location timezone override, Google Sheet ID & Doc AI Brain ID + `Refresh Brain`, 6-platform OAuth (`WebBrowser`), direct token connect, live Auto-Post/Comment/DM toggles, and `token_expired` alerts.
- **Billing, Profile, Team & Admin (`BillingScreen.tsx`, `ProfileScreen.tsx`, `AdminScreen.tsx`):** BDT (`EPS`) & USD (`Stripe`) plans/checkout, device timezone auto-detect, Dark/Light/Auto theme switcher, Team member invites, Organization creation, and Operator/`SUPER_ADMIN` diagnostics + failed job retry.

## Running & Building Android APK

```bash
# 1. Install dependencies (already installed if bootstrapped)
npm install

# 2. Optional: configure custom backend URL in .env (defaults to https://api.aifeedhq.com)
cp .env.example .env

# 3. Typecheck & health diagnostics
npm run typecheck
npx expo-doctor

# 4. Run locally with Expo Go or Android emulator
npm start
npm run android

# 5. Build installable Android APK in the cloud via EAS
npx eas-cli@latest build -p android --profile preview
```
