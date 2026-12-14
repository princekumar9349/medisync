# MediSync Mobile (Expo / React Native)

## Setup

From `mobile/`:

```powershell
npm install --legacy-peer-deps
```

## Choose the backend

Without any setting, development builds use `http://10.0.2.2:8000` on the Android emulator. A real phone needs your computer's Wi-Fi IP, with both devices on the same network. Create `mobile/.env.local` (ignored by git):

```
EXPO_PUBLIC_API_URL=http://YOUR_PC_IP:8000
```

Release addresses are set per build profile in `eas.json`.

## Run

```powershell
npx expo start
```

Press `a` for the Android emulator, `i` for the iOS simulator (macOS only), or scan the QR code. Features that need native modules (Firebase push, Notifee) require a development build instead of Expo Go.

If the bundler misbehaves:

```powershell
npx expo start --clear
```

## Layout

```
mobile/
├── App.js          Entry point, notification setup
├── src/
│   ├── screens/    patient/, doctor/, caretaker/, admin/ and sign-in screens
│   ├── navigation/ Sign-in gate and tab navigators
│   ├── components/ Shared UI
│   ├── services/   Backend API client, scan, push
│   ├── context/    Auth and theme
│   ├── store/      State stores
│   ├── storage/    Local database and key-value storage
│   ├── sync/       Offline queue and retry
│   ├── utils/      Helpers
│   └── theme.ts    Colors, fonts, spacing
├── android/, ios/  Native projects
└── __mocks__/      Stand-ins used under Expo Go
```

## Environment variables

| Name | Purpose |
|---|---|
| `EXPO_PUBLIC_API_URL` | Backend address |
| `EXPO_PUBLIC_ENV` | `staging` or `production` |
| `EXPO_PUBLIC_ESP_KEY` | Pill dispenser key. Anything `EXPO_PUBLIC_*` is readable inside the app |

## Theme and font

The app uses the website's colors (`src/palette.ts`) with Light, Dark and Auto themes. Screens write colors as `bg()`, `fg()`, `bd()` or `solid()` so both themes stay in step, and import `Text` / `TextInput` from `src/components/Text`.

The font is Plus Jakarta Sans. Install it once (without it the app uses the phone's font):

```bash
npx expo install @expo-google-fonts/plus-jakarta-sans
```

Then rebuild the app.
