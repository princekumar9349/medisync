# MediSync

Medication adherence system: a React Native (Expo) mobile app backed by a FastAPI + MongoDB API.

## Layout

```
medisync/
├── mobile/              Mobile app (Expo / React Native)
├── web/                 Website (Next.js); deploy/WEB_DEPLOYMENT.md
├── backend/             API server (FastAPI)
│   ├── main.py          Entry point
│   ├── api/             All HTTP and WebSocket routes
│   ├── services/        Auth, push, insights and other business logic
│   ├── adherence/       Dose windows, de-duplication, missed-dose escalation
│   ├── analytics/       Adherence and risk analytics
│   ├── chatbot/         LLM gateway and handlers
│   ├── ocr/             Prescription scanning pipeline
│   ├── voice_ai/        Voice call webhooks and intent handling
│   ├── core/            Config, schemas, logging, events
│   ├── security/        Access control, rate limits, sessions, uploads
│   ├── db/              MongoDB connection and indexes
│   ├── workers/         Scheduled jobs
│   ├── scripts/         Admin commands
│   └── tests/           Automated tests
├── deploy/              AWS EC2 deployment and database setup
├── hardware/            Smart pillbox voice assistant (runs on a computer)
├── docs/                Architecture notes
└── docker-compose.yml   Local MongoDB
```

## Backend

Needs Python 3.12 and MongoDB.

```powershell
conda create -n medisync python=3.12 -y
```

```powershell
conda activate medisync
```

```powershell
python -m pip install -r backend\requirements.txt -r backend\requirements-test.txt
```

Copy `backend/.env.example` to `backend/.env` and fill it in (guide: [docs/ENV_SETUP.md](docs/ENV_SETUP.md)). For a native local MongoDB use `MONGO_URI=mongodb://localhost:27017`.

```powershell
cd backend; python main.py
```

Check `http://localhost:8000/ready`. API docs are at `/docs` (development only).

Run the tests from `backend/`:

```powershell
python -m pytest tests -v
```

## Mobile app

See [mobile/README.md](mobile/README.md).

## Deployment

AWS guide: [deploy/AWS_DEPLOYMENT.md](deploy/AWS_DEPLOYMENT.md). Local database setup: [deploy/README.md](deploy/README.md). `.github/workflows/deploy.yml` can deploy the backend to Google Cloud Run; it runs only when started manually.

## Rules

- Never commit `.env` files, service account keys or `node_modules`.
- New routes need an auth dependency, and anything touching another user's data must go through `security/access.py`.
