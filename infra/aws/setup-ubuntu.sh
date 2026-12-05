#!/usr/bin/env bash
set -euo pipefail

# Chess Knight Club — Ubuntu 24.04 Server Bootstrap (Run as root on ap-south-1 instance)
# Hardens SSH, UFW firewall (22/80/443 only), adds 2 GB swap, installs Docker, Node 24, Caddy.

export DEBIAN_FRONTEND=noninteractive
apt-get update && apt-get upgrade -y
apt-get install -y curl unzip ca-certificates gnupg ufw fail2ban unattended-upgrades postgresql-client openssl jq

# 0b. Install official AWS CLI v2 if missing
if ! command -v aws >/dev/null 2>&1; then
  curl -fsSL "https://awscli.amazonaws.com/awscli-exe-linux-x86_64.zip" -o /tmp/awscliv2.zip
  unzip -qo /tmp/awscliv2.zip -d /tmp
  /tmp/aws/install --update
  rm -rf /tmp/awscliv2.zip /tmp/aws
fi

# 1. Configure 2 GB swap to protect self-hosted Supabase + Node on 2 GB / 4 GB instances
if [ ! -f /swapfile ]; then
  fallocate -l 2G /swapfile
  chmod 600 /swapfile
  mkswap /swapfile
  swapon /swapfile
  echo '/swapfile none swap sw 0 0' >> /etc/fstab
  sysctl -w vm.swappiness=10
  echo 'vm.swappiness=10' > /etc/sysctl.d/99-ckc-swap.conf
fi

# 2. Firewall: allow ONLY SSH (22), HTTP (80), HTTPS (443) — Postgres/Studio remain 127.0.0.1 only
ufw default deny incoming
ufw default allow outgoing
ufw allow OpenSSH
ufw allow 80/tcp
ufw allow 443/tcp
ufw --force enable

# 3. Hardened SSH (key-only auth) & Fail2Ban
cat <<'EOF' > /etc/ssh/sshd_config.d/99-ckc-hardening.conf
PasswordAuthentication no
PermitRootLogin prohibit-password
PubkeyAuthentication yes
EOF
systemctl reload ssh || systemctl reload sshd
systemctl enable --now fail2ban

# 4. Docker + Docker Compose v2
if ! command -v docker >/dev/null 2>&1; then
  curl -fsSL https://get.docker.com | sh
fi
systemctl enable --now docker

# 5. Node.js 24 LTS & Caddy HTTPS Reverse Proxy
if ! command -v node >/dev/null 2>&1; then
  curl -fsSL https://deb.nodesource.com/setup_24.x | bash -
  apt-get install -y nodejs
fi
if ! command -v caddy >/dev/null 2>&1; then
  apt-get install -y debian-keyring debian-archive-keyring apt-transport-https
  curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/gpg.key' | gpg --dearmor -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg
  curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt' | tee /etc/apt/sources.list.d/caddy-stable.list
  apt-get update && apt-get install -y caddy
fi

# 6. Directory structure for CKC backend, self-hosted Supabase, and encrypted backups
mkdir -p /opt/ckc/backups /opt/ckc/supabase /opt/ckc/app
chmod 700 /opt/ckc/backups

echo "Bootstrap complete. Database ports remain bound to 127.0.0.1 only."
