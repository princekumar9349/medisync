# Deploying MediSync on AWS

This puts the **API, database and HTTPS** on one EC2 server and points the mobile app at it.

```
Phone app ──HTTPS──> Caddy (ports 80/443) ──> API (FastAPI) ──> MongoDB
                     └──────────────── one EC2 instance ────────────────┘
                                       MongoDB is never exposed to the internet
```

> **Status:** these files have not yet been run on a real AWS server. Do a trial run with test data before using real patient data.

Commands marked **PowerShell** run on your Windows PC. Commands marked **bash** run on the server.

---

## 0. What you need

| Item | Notes |
|---|---|
| AWS account | Turn on MFA and set a billing alert first |
| Domain or subdomain | For example `api.yourdomain.com`. HTTPS needs one |
| Gemini API key | Required. Used for chat, scan and voice |
| Expo account | To build the Android app |
| SMTP login | Needed for password reset emails |
| Firebase service account key | Optional, for push notifications |

Check current prices in the [AWS Pricing Calculator](https://calculator.aws). You pay for the instance, its disk, the public IP, backups and traffic.

---

## 1. Create the server

In the AWS console, choose the region closest to your users (Mumbai is `ap-south-1`).

**EC2 → Launch instance**

| Setting | Value |
|---|---|
| Name | `medisync-prod` |
| Image | Ubuntu Server 24.04 LTS (x86_64) |
| Type | `t3.small` or larger |
| Key pair | Create one and keep the `.pem` file safe. Never commit it |
| Storage | 30 GB gp3, **Encrypted** |

**Security group, inbound rules**

| Port | Source | Why |
|---|---|---|
| 22 | **My IP** only | SSH |
| 80 | Anywhere | Certificate setup, redirect to HTTPS |
| 443 | Anywhere | The app |

**Never open port 27017.** That is the database.

Then **Elastic IPs → Allocate → Associate** with the instance, so the address does not change after a restart.

## 2. Point your domain at it

At your domain provider add an **A record**: `api` → your Elastic IP. Check from your PC (**PowerShell**):

```powershell
nslookup api.yourdomain.com
```

Continue once it shows the Elastic IP.

## 3. Connect

**PowerShell**

```powershell
ssh -i "C:\path\to\medisync.pem" ubuntu@YOUR_ELASTIC_IP
```

If SSH says the key permissions are too open:

```powershell
icacls "C:\path\to\medisync.pem" /inheritance:r /grant:r "$($env:USERNAME):(R)"
```

## 4. Prepare the server

**bash**. Update it and add swap, so the first build does not run out of memory:

```bash
sudo apt-get update && sudo apt-get -y upgrade
```
```bash
sudo fallocate -l 2G /swapfile && sudo chmod 600 /swapfile && sudo mkswap /swapfile && sudo swapon /swapfile && echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab
```

## 5. Get the code

```bash
git clone https://github.com/princekumar9349/medisync.git
cd medisync/deploy/aws
chmod +x *.sh
```

If the repository is private, add a read-only [deploy key](https://docs.github.com/en/authentication/connecting-to-github-with-ssh/managing-deploy-keys) and clone with the SSH address instead.

## 6. Configure

The first run installs Docker and creates `.env` with new random database passwords and login secret:

```bash
./setup-ec2.sh
nano .env
```

Fill in:

| Variable | Value |
|---|---|
| `DOMAIN` | `api.yourdomain.com` |
| `PUBLIC_API_URL` | `https://api.yourdomain.com` |
| `CORS_ORIGINS` | `https://api.yourdomain.com` (add your web addresses if you have any; `*` is refused) |
| `GEMINI_API_KEY` | Your key |
| `GROQ_API_KEY` | Leave empty if you have none |
| `SMTP_HOST`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM` | For password reset emails |
| `TWILIO_*` | Only for phone calls and SMS |
| `ESP_DEVICE_KEY` | Only for the pill dispenser |

Every setting is explained in [docs/ENV_SETUP.md](../docs/ENV_SETUP.md).

Do not change `MONGO_ROOT_PASSWORD` or `MONGO_APP_PASSWORD` after the first start: the database users are created only once.

Save a copy of `.env` in a password manager. Never put it in git.

**Push notifications (optional).** Copy the Firebase key from your PC (**PowerShell**):

```powershell
scp -i "C:\path\to\medisync.pem" "C:\path\to\serviceAccountKey.json" ubuntu@YOUR_ELASTIC_IP:/home/ubuntu/medisync/deploy/aws/secrets/
```

(Create the folder first on the server: `mkdir -p ~/medisync/deploy/aws/secrets`.) Then on the server:

```bash
chmod 644 secrets/serviceAccountKey.json
```

## 7. Start

```bash
./setup-ec2.sh
sudo docker compose ps
```

All three services (`mongo`, `api`, `caddy`) should be running. The first build takes several minutes.

```bash
curl https://api.yourdomain.com/ready
```

Expected: `"status":"ready"` and `"mongodb":"connected"`.

## 8. Point the mobile app at AWS

On your PC, in `mobile/eas.json`, set `EXPO_PUBLIC_API_URL` in the `preview` and `production` profiles:

```json
"EXPO_PUBLIC_API_URL": "https://api.yourdomain.com"
```

Build an installable APK (**PowerShell**):

```powershell
cd "C:\Users\Prince Kumar\Desktop\medisync\mobile"; npx eas-cli@18.11.0 build --profile preview --platform android
```

Use `--profile production` for a Play Store bundle. Chat uses the same address over secure WebSocket; nothing extra to set.

## 9. First accounts

1. Register the doctor in the app.
2. Approve the doctor on the server. Production blocks doctor features until then, so **check their registration number yourself first**:

```bash
sudo docker compose exec api python scripts/verify_doctor.py doctor@example.com
```

3. The patient registers, opens **Profile → My Doctor** and enters the Doctor ID.
4. The doctor sets up **Prescribe → Edit format** and the signature.

---

## Backups

1. In S3, create a **private** bucket with versioning and default encryption.
2. Create an IAM role for EC2 that allows only `s3:PutObject` on `arn:aws:s3:::YOUR_BUCKET/*`, and attach it to the instance.
3. On the server:

```bash
sudo snap install aws-cli --classic
```

4. Put `BACKUP_S3_BUCKET=YOUR_BUCKET` in `.env`, then test:

```bash
./backup.sh
```

5. Run it nightly (`crontab -e`):

```
15 2 * * * PATH=/usr/local/bin:/usr/bin:/bin:/snap/bin /home/ubuntu/medisync/deploy/aws/backup.sh >> /home/ubuntu/backup.log 2>&1
```

Also enable EBS snapshots with **Data Lifecycle Manager**. A backup you have never restored is not proven: try a restore on a spare instance.

```bash
./restore.sh backups/FILE.archive.gz
```

## Moving data from MongoDB Atlas

On your PC (needs MongoDB Database Tools):

```powershell
mongodump --uri "YOUR_ATLAS_URI" --db medisync_db --archive=atlas.archive.gz --gzip
```
```powershell
scp -i "C:\path\to\medisync.pem" atlas.archive.gz ubuntu@YOUR_ELASTIC_IP:/home/ubuntu/
```

On the server:

```bash
./restore.sh ~/atlas.archive.gz
```

Delete both copies afterwards: they contain patient data.

## Updating

```bash
cd ~/medisync && git pull
cd deploy/aws && ./backup.sh && sudo docker compose up -d --build
curl https://api.yourdomain.com/ready
```

To go back to an earlier version: `git checkout COMMIT_ID`, then `sudo docker compose up -d --build`. Return with `git checkout main`.

## Logs and problems

```bash
sudo docker compose logs -f api
```

| Problem | Check |
|---|---|
| Browser shows a certificate error | DNS points to the Elastic IP; ports 80 and 443 open; `sudo docker compose logs caddy` |
| `api` keeps restarting | Its log names the missing setting. The login secret must be 32+ characters |
| `mongodb: disconnected` | `sudo docker compose logs mongo`. Was a database password changed after the first start? |
| Build stops with "Killed" | Not enough memory: add swap (step 4) or use a larger instance |
| Disk full | `df -h`, then `sudo docker image prune` |
| App cannot connect | The URL in `eas.json` must start with `https://`; rebuild the app after changing it |
| Doctor sees "awaiting verification" | Run step 9.2 |
| Voice is robotic | The Gemini speech request failed, so the phone's voice is used. Check the `api` log |

## Security checklist

- [ ] MFA on the AWS root account, and an IAM user for daily work
- [ ] SSH limited to your IP; port 27017 closed
- [ ] Disk and S3 bucket encrypted
- [ ] `.env`, `.pem` and Firebase key not in git
- [ ] Backups tested by restoring
- [ ] `sudo apt-get upgrade` monthly
- [ ] Old API keys and passwords replaced

## Before real patients

This setup is one server: if it fails, the service is down until it is restored. For a hospital, plan a database replica set or managed database, more than one API server (the live chat then needs a shared broker such as Redis), monitoring and alerts. Health data is regulated (in India, the DPDP Act; e-prescriptions have their own rules): get legal advice.

## Google Cloud

`.github/workflows/deploy.yml` can still deploy to Cloud Run, but only when started manually. Once AWS works and the app is rebuilt, you can delete that workflow and shut down the Cloud Run service.
