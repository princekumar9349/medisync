# Database setup

## Local (Windows)

Option A, with Docker Desktop, from the repository root:

```powershell
docker compose up -d
```

Option B, without Docker:

```powershell
winget install MongoDB.Server
```

The native install has no authentication and listens on localhost only, so use
`MONGO_URI=mongodb://localhost:27017` in `backend/.env`.

For option A, copy the `MONGO_URI` line from `backend/.env.example`.

## AWS

See the step-by-step guide: [AWS_DEPLOYMENT.md](AWS_DEPLOYMENT.md).
