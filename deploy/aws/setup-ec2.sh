#!/usr/bin/env bash
# Run on a fresh Ubuntu 22.04/24.04 EC2 instance, from deploy/aws:  ./setup-ec2.sh
# First run installs Docker and creates .env. Fill it in, then run again.
set -euo pipefail
cd "$(dirname "$0")"

if ! command -v docker >/dev/null; then
  sudo apt-get update
  sudo apt-get install -y docker.io docker-compose-v2 openssl
  sudo systemctl enable --now docker
fi

if [ ! -f .env ]; then
  umask 077
  cp .env.example .env
  for key in MONGO_ROOT_PASSWORD MONGO_APP_PASSWORD JWT_SECRET_KEY; do
    sed -i "s|^${key}=.*|${key}=$(openssl rand -hex 32)|" .env
  done
  echo "Created .env with fresh secrets. Fill in DOMAIN, API keys and CORS_ORIGINS, then re-run."
  exit 0
fi

mkdir -p secrets   # put Firebase serviceAccountKey.json here
sudo docker compose up -d --build
sudo docker compose ps
