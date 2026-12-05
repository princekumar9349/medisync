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

## AWS EC2 (database and API on one instance)

1. Launch Ubuntu 24.04, `t3.small` or larger, with an **encrypted** gp3 volume (30 GB+) and an Elastic IP.
2. Security group inbound: 80 and 443 from anywhere, 22 from your IP only. **Never open 27017.**
3. Point your domain's A record at the Elastic IP (needed for the HTTPS certificate).
4. On the instance:

```bash
git clone https://github.com/princekumar9349/medisync.git
cd medisync/deploy/aws
chmod +x *.sh
./setup-ec2.sh      # creates .env
nano .env           # DOMAIN, API keys, CORS_ORIGINS
./setup-ec2.sh      # builds and starts
curl https://YOUR_DOMAIN/ready
```

5. Schedule `backup.sh` with cron. Give the instance an IAM role limited to `s3:PutObject` on the backup bucket (install the AWS CLI), and enable EBS snapshots.

### Moving data from Atlas

```bash
mongodump --uri "YOUR_ATLAS_URI" --db medisync_db --archive=atlas.archive.gz --gzip
```

Copy the file to the instance, then run `./restore.sh atlas.archive.gz` and delete both copies.

### Approving a doctor

Production blocks doctor APIs until the account is verified:

```bash
sudo docker compose exec api python scripts/verify_doctor.py doctor@example.com
```

### Limits of this setup

One instance means no automatic failover. For higher availability use a
3-member replica set across zones, or a managed service.
If the API stays on Cloud Run and only the database moves to EC2, the database
must be reachable over the internet: that needs TLS, a fixed egress IP and a
security group restricted to it. Running both on EC2 avoids all of that.
