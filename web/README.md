# MediSync Web (Next.js)

Web client for the MediSync Medication Adherence Ecosystem, preserving full functional parity with the React Native mobile application while adapting layouts for desktop, tablet, and mobile browsers.

## Setup

1. By default, the web app connects to `https://medi.devlinkhub.in` through the built-in Next.js server proxy (`/api/proxy`) so local browser origins (`http://localhost:3000`) do not hit CORS issues, while WebSockets connect directly to `wss://medi.devlinkhub.in/ws/events`.
2. Install dependencies from `web/`:

```powershell
npm install
```

3. Optional: copy `.env.example` to `.env.local` if you want to point to a local FastAPI backend (e.g. `http://localhost:8000`) or configure an ESP pillbox key:

```powershell
Copy-Item .env.example .env.local
```

4. Start the development server on `http://localhost:3000`:

```powershell
npm run dev
```

## Production Build

```powershell
npm run build
npm run start
```
