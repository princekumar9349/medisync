# Website on AWS: plan and steps

The website (`web/`) runs on the **same EC2 server** as the API. Caddy gives it its own address and HTTPS.

```
Browser ──> https://app.yourdomain.com ──> Caddy ──┬─ pages ───────> web (Next.js)
                                                   └─ /api/proxy ──> api
Browser ──> wss://api address/ws/events ─────────> api   (live chat)
```

No CORS changes are needed, and no second server.

## Plan

| Step | Where | What |
|---|---|---|
| 1 | Your PC | Build the website once, to catch errors before the server does |
| 2 | Cloudflare | Add the website's address |
| 3 | Server | Turn the website on in `.env` and start it |
| 4 | Browser | Test each role |
| Later | | Build images in GitHub Actions instead of on the server |

**Server size:** building the website needs memory. Use at least `t3.small` (2 GB) with the 2 GB swap file.

## 1. Check it on your PC (PowerShell)

```powershell
cd "C:\Users\Prince Kumar\Desktop\medisync\web"; npm install
```
```powershell
npm run typecheck
```
```powershell
npm run build
```
```powershell
npm run dev
```

Open http://localhost:3000. It talks to `https://medi.devlinkhub.in` by default, so your real accounts work. To use a local backend instead, copy `.env.example` to `.env.local` and set both addresses to `http://localhost:8000`.

## 2. Cloudflare

**DNS → Records → Add record:** type `A`, name `app`, IPv4 = your server's Elastic IP, proxy **DNS only** (grey).

## 3. Server

```bash
cd ~/medisync && git pull
cd deploy/aws
grep -q '^WEB_DOMAIN=' .env || echo 'WEB_DOMAIN=app.devlinkhub.in' >> .env
grep -q '^COMPOSE_PROFILES=' .env || echo 'COMPOSE_PROFILES=web' >> .env
sudo docker compose up -d --build
```
```bash
sudo docker compose ps
```

You should see `mongo`, `api`, `web` and `caddy`. Then:

```bash
curl -sI https://app.devlinkhub.in | head -1
curl -s https://app.devlinkhub.in/api/proxy/ready
```

Expected: `HTTP/2 200`, then `"status":"ready"`.

## 4. Test in the browser

A new doctor sees "being verified" until you approve them on the server:

```bash
sudo docker compose exec api python scripts/verify_doctor.py doctor@example.com
```

A patient connects to a doctor under **My Doctor** with the Doctor ID (`D-123456`).

Sign in as patient, doctor and caretaker. Check: chat both ways, prescription scan, the voice button (allow the microphone), issuing and printing a prescription.

## Problems

| Problem | Check |
|---|---|
| Certificate error on the website | The `app` DNS record must point to this server; `sudo docker compose logs caddy` |
| Build stops with "Killed" | Not enough memory: add swap or use a larger instance |
| Page loads, but every action fails | `curl https://app.devlinkhub.in/api/proxy/ready` |
| Live chat does not update | The browser must reach `wss://` on the API address |

To turn the website off again, remove the two lines from `.env` and run `sudo docker compose up -d --remove-orphans`.

**Do not set `NEXT_PUBLIC_ESP_KEY` on a public website:** anyone could read it in the browser and use it to see patients' schedules.
