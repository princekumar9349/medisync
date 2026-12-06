# Setting up `.env`

A `.env` file holds your passwords and API keys. The app reads it when it starts. **It must never go into git**; `.gitignore` already blocks every file starting with `.env`.

There are three separate files:

| File | Used for | Create it from |
|---|---|---|
| `backend/.env` | Running the API on your PC | `backend/.env.example` |
| `deploy/aws/.env` | Running everything on the AWS server | `deploy/aws/.env.example` (the setup script makes it) |
| `mobile/.env.local` | Telling the phone app where the API is | Two lines, shown below |

After you change a `.env`, **restart** the program. It is read only at startup.

---

## 1. Local development (`backend/.env`)

Copy the template (PowerShell, from the project folder):

```powershell
Copy-Item backend\.env.example backend\.env
```

Then open `backend\.env` and set at least these four:

| Setting | Value | Notes |
|---|---|---|
| `MONGO_URI` | See below | Your local database |
| `JWT_SECRET_KEY` | A long random string | Generate it, see below |
| `GEMINI_API_KEY` | Your Gemini key | Chat, scan and voice stop working without it |
| `ENV` | `development` | Keep this for local use |

**`MONGO_URI`** depends on how MongoDB runs:

- Installed on Windows from the MongoDB installer: `MONGO_URI=mongodb://localhost:27017`
- Docker (`docker compose up -d` from the project folder): `MONGO_URI=mongodb://medisync_app:local_dev_password@localhost:27017/medisync_db?authSource=medisync_db`

**Generate `JWT_SECRET_KEY`** (it signs every login, so it must be unguessable):

```powershell
python -c "import secrets; print(secrets.token_hex(32))"
```

Paste the output after `JWT_SECRET_KEY=`. If you change it later, everyone is logged out.

**Check it worked:** start the backend, then open `http://localhost:8000/ready`. You want `mongodb: connected`.

```powershell
cd backend; python main.py
```

---

## 2. Every setting

### Required

| Setting | What it is | Where to get it |
|---|---|---|
| `MONGO_URI` | Database address | Section 1, or your server |
| `JWT_SECRET_KEY` | Login signing secret, **at least 32 characters** | Generate it (above) |
| `GEMINI_API_KEY` | Google AI key for chat, prescription scan and voice | https://aistudio.google.com/apikey |

### Common

| Setting | Default | What it does |
|---|---|---|
| `ENV` | `development` | `development`, `staging` or `production`. The last two are strict, see section 4 |
| `PORT` | `8000` | Port the API listens on |
| `CORS_ORIGINS` | local addresses | Web addresses allowed to call the API. Never `*` in production |
| `MONGO_DB_NAME` | `medisync_db` | Database name |
| `ACCESS_TOKEN_EXPIRE_MINUTES` | `1440` | How long a login lasts (1440 = one day) |
| `SCHEDULER_ENABLED` | `true` | Runs medicine reminders. Keep it `true` with one API server |

### AI models

Google closes specific model names (such as `gemini-2.5-flash`) to new accounts, which then get a `404`. The defaults below are Google's always-current names, so they keep working. Change them only if Google retires one.

| Setting | Default | Used for |
|---|---|---|
| `GEMINI_MODEL` | `gemini-flash-lite-latest` | Chat and voice (fast, about 1 second) |
| `GEMINI_SCAN_MODEL` | `gemini-flash-latest` | Prescription photos (slower but more accurate) |

If chat or voice suddenly fails with `404`, check the model list for your key:
`sudo docker compose exec api python -c "import os,requests; r=requests.get('https://generativelanguage.googleapis.com/v1beta/models',headers={'x-goog-api-key':os.environ['GEMINI_API_KEY']}); print([m['name'] for m in r.json()['models']])"`

### Email, for "forgot password"

Without these, reset codes are **not sent** in production (in development they are printed in the backend window).

| Setting | Example |
|---|---|
| `SMTP_HOST` | `smtp.gmail.com` |
| `SMTP_PORT` | `587` |
| `SMTP_USER` | `you@gmail.com` |
| `SMTP_PASS` | An **app password**, not your normal password |
| `SMTP_FROM` | `you@gmail.com` |

For Gmail: turn on 2-step verification, then create an app password at https://myaccount.google.com/apppasswords.

### Push notifications

| Setting | What it does |
|---|---|
| `FIREBASE_CREDENTIALS` | Path to the Firebase key file. Default `firebase/serviceAccountKey.json` |

Get the file in the Firebase console: **Project settings → Service accounts → Generate new private key**. Save it as `backend/firebase/serviceAccountKey.json` (git ignores it). Without it the app works, but no push notifications are sent.

### Phone calls and SMS (optional)

| Setting | What it is |
|---|---|
| `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_PHONE_NUMBER` | From your Twilio console. Used for AI voice calls and caregiver SMS |
| `PUBLIC_API_URL` | The public `https://` address of your API. Needed so Twilio's webhooks can be verified |
| `EXOTEL_*` | An alternative to Twilio. Leave empty if unused |

If Twilio is not set up, calls and SMS are only simulated in the log.

### Voice

| Setting | Default | What it does |
|---|---|---|
| `NURSE_VOICE` | `Sulafat` | The voice Nurse Asha uses |
| `GEMINI_TTS_MODEL` | `gemini-2.5-flash-preview-tts` | The speech model. Change only if Google retires it |
| `GROQ_API_KEY` | empty | Not needed now. Safe to leave empty |

### Security switches

Safe defaults are already set. Change one only if you know why.

| Setting | Default | Meaning |
|---|---|---|
| `ALLOW_PATIENT_ID_LOGIN` | `false` | Log in with only a Patient ID. **Development only**; ignored in production |
| `MOCK_OTP_ENABLED` | `false` | Accept a fixed phone code (`MOCK_OTP_CODE`). Development only |
| `REQUIRE_DOCTOR_VERIFICATION` | `true` | Doctors must be approved by you first (production) |
| `ALLOW_DOCTOR_SELF_ASSIGN` | `false` | Lets doctors add patients without the patient's consent (production) |
| `ALLOW_ANONYMOUS_SCAN` | `false` | Allow prescription scans without logging in (production) |
| `TRUSTED_PROXY_COUNT` | `0` | Number of servers in front of the API. `1` behind Caddy, a load balancer or Cloud Run. Wrong value weakens the rate limits |
| `ESP_DEVICE_KEY` | empty | Secret shared with the pill dispenser. Empty means the dispenser cannot read data |
| `DEMO_MODE` | `false` | Presentation mode with relaxed voice-call checks. **Never in production** |
| `OCR_CACHE_ENABLED` | `false` | Reuse results for an identical prescription photo |

Generate an `ESP_DEVICE_KEY`:

```powershell
python -c "import secrets; print(secrets.token_urlsafe(24))"
```

### Optional extras

| Setting | What it does |
|---|---|
| `SENTRY_DSN` | Crash reports. Create a project at https://sentry.io |
| `REDIS_URI` | Shared rate limits across several API servers |
| `MONGO_TLS_CA_FILE` | Only if your database is reached over a network with its own certificate |
| `MONGO_MAX_POOL_SIZE` | Database connections, default `50` |
| `JWT_ALGORITHM` | Leave as `HS256` |
| `FCM_SERVER_KEY` | Old Google push method, which Google has shut down. Leave empty; use the Firebase file above |

---

## 3. The AWS server (`deploy/aws/.env`)

This file is **smaller**: the compose file builds `MONGO_URI` for you, so do **not** set it here. Run `./setup-ec2.sh` once on the server: it creates the file and fills in `MONGO_ROOT_PASSWORD`, `MONGO_APP_PASSWORD` and `JWT_SECRET_KEY` with random values. You then add:

| Setting | Value |
|---|---|
| `DOMAIN` | `api.yourdomain.com` |
| `PUBLIC_API_URL` | `https://api.yourdomain.com` |
| `CORS_ORIGINS` | `https://api.yourdomain.com` |
| `GEMINI_API_KEY` | Your key |
| `SMTP_*` | For password reset emails |

Do not edit the two database passwords after the first start: the database users are created only once. The full walkthrough is in [deploy/AWS_DEPLOYMENT.md](../deploy/AWS_DEPLOYMENT.md).

---

## 4. What happens in production

With `ENV=production` (the AWS file sets it) the API **refuses to start** if:

- `MONGO_URI`, `JWT_SECRET_KEY` or `GEMINI_API_KEY` is empty
- `JWT_SECRET_KEY` is shorter than 32 characters, or contains words like `secret`, `change`, `test`, `default`, `example`
- `CORS_ORIGINS` is `*`
- the database cannot be reached

That is intentional: it is better to fail loudly than to run with weak settings.

---

## 5. The phone app (`mobile/.env.local`)

Create this file in the `mobile` folder:

```
EXPO_PUBLIC_API_URL=http://YOUR_PC_IP:8000
```

Find your PC's Wi-Fi address with `ipconfig` (the IPv4 line). The phone must be on the same Wi-Fi. Restart with `npx expo start --clear`.

For release builds, set the address in `mobile/eas.json` instead (an `https://` URL). Anything starting with `EXPO_PUBLIC_` is **visible inside the app**, so never put a secret in it.

---

## 6. Common mistakes

| Problem | Cause and fix |
|---|---|
| `mongodb: disconnected` | The `MONGO_URI` line is wrong, still points to the old Atlas database, or you did not restart. Check the backend window |
| Password with `@`, `:` or `/` breaks the database address | Replace each such character with its URL code (`@` becomes `%40`) or use letters and digits only |
| Chat or voice says it cannot connect | `GEMINI_API_KEY` is empty or wrong |
| Everyone was logged out | `JWT_SECRET_KEY` changed |
| Backend exits at startup in production | Read the first error line; see section 4 |
| Changed `.env` but nothing happened | Restart the program |
| Spaces around `=` | Write `NAME=value` with no spaces |
| Quotes | Not needed: `NAME=value`, not `NAME="value"` |
| Can't find `.env` | Names starting with a dot are hidden. In File Explorer turn on **View → Show → Hidden items**, or use `Get-ChildItem -Force backend` |

## 7. Keep secrets safe

- Never paste a real `.env` into chat, email or a screenshot.
- If a key leaks, **replace it at the provider**, then update `.env`. Deleting the file does not help.
- Keep a copy of the production `.env` in a password manager.
- Check git before committing: `git status` must not list any `.env` file (the `.env.example` files are fine).
