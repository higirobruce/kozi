# SME Finance Assistant — Deployment

These notes assume a single-VPS deployment at `sme.yourdomain.rw`. Tune to taste.

## What you provision yourself

These are operational items the deployer (you) handles outside of code:

| Item | Why | How |
|---|---|---|
| **VPS** (any 2 vCPU / 4 GB Linux) | Runs Next.js + worker + Postgres + Redis | Hetzner, DigitalOcean, AWS Lightsail — your call |
| **Domain DNS** | A-record for `sme.yourdomain.rw` | Wherever you bought the domain |
| **Anthropic API key** | Required for chat narratives | `console.anthropic.com` |
| **Africa's Talking sandbox** | Real SMS OTP | `https://account.africastalking.com` |
| **MTN MoMo Collections sandbox** | Subscription payments (Phase 7) | `https://momodeveloper.mtn.com` — *manual activation works for beta* |
| **UptimeRobot account** | Free uptime monitoring | `https://uptimerobot.com` — point at `https://sme.yourdomain.rw` |

## VPS bring-up

```bash
# As root
apt update && apt install -y curl git nginx certbot python3-certbot-nginx
curl -fsSL https://deb.nodesource.com/setup_20.x | bash -
apt install -y nodejs
npm i -g pnpm pm2

# As your deploy user (e.g. `sme`)
sudo -u sme -i
git clone <your-repo-url> /home/sme/app && cd /home/sme/app

# Install deps
pnpm install --frozen-lockfile

# Bring up Postgres + Redis (Docker is fine in production for a single host;
# managed services preferred at scale).
docker compose up -d
```

## Environment

Create `/home/sme/app/.env.local` from `.env.example` and fill in:
- `ANTHROPIC_API_KEY` — required
- `AT_API_KEY`, `AT_USERNAME`, `AT_SENDER_ID` — required for real OTP SMS (otherwise OTP only logs server-side)
- `NEXTAUTH_SECRET` — `openssl rand -base64 32`
- `FIELD_ENCRYPTION_KEY` — `openssl rand -hex 32`
- `ADMIN_KEY` — `openssl rand -hex 32` (used by `/api/admin/subscription/activate`)
- `DATABASE_URL` and `REDIS_URL` — point at the docker services
- `APP_URL` — `https://sme.yourdomain.rw`
- `NODE_ENV=production`
- `TZ=Africa/Kigali`

## Database migration

```bash
pnpm --filter @sme/db exec prisma migrate deploy
pnpm --filter @sme/db exec prisma generate
# Optional: seed a test business for smoke testing
# pnpm db:seed
```

## Build + run

```bash
pnpm --filter @sme/api build

# PM2 — main app on :3001, worker as a sibling process
pm2 start "pnpm --filter @sme/api start" --name sme-web --cwd /home/sme/app
pm2 start "pnpm --filter @sme/api worker" --name sme-worker --cwd /home/sme/app
pm2 save
pm2 startup systemd  # follow the printed instruction once
```

## Nginx

`/etc/nginx/sites-available/sme.conf`:

```nginx
server {
  server_name sme.yourdomain.rw;

  # Chat is server-sent events — disable proxy buffering so events flush.
  location /api/sme/chat {
    proxy_pass http://127.0.0.1:3001;
    proxy_http_version 1.1;
    proxy_set_header Connection "";
    proxy_buffering off;
    proxy_cache off;
    proxy_read_timeout 600s;
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-For $remote_addr;
    proxy_set_header X-Forwarded-Proto $scheme;
  }

  location / {
    proxy_pass http://127.0.0.1:3001;
    proxy_http_version 1.1;
    proxy_set_header Upgrade $http_upgrade;
    proxy_set_header Connection 'upgrade';
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-For $remote_addr;
    proxy_set_header X-Forwarded-Proto $scheme;
    client_max_body_size 10m;
  }

  listen 80;
}
```

```bash
ln -s /etc/nginx/sites-available/sme.conf /etc/nginx/sites-enabled/
nginx -t && systemctl reload nginx

# SSL — Let's Encrypt
certbot --nginx -d sme.yourdomain.rw --non-interactive --agree-tos -m you@yourdomain.rw
```

## Smoke test the deploy

```bash
curl -i https://sme.yourdomain.rw/                     # 200, homepage
curl -i https://sme.yourdomain.rw/api/sme/business/me  # 401 (no cookie)

# OTP send (uses real AT in production):
curl -X POST https://sme.yourdomain.rw/api/auth/otp/send \
  -H 'Content-Type: application/json' \
  -d '{"phone":"+250788XXXXXX"}'
```

## Observability

- **PM2:** `pm2 logs sme-web`, `pm2 logs sme-worker`, `pm2 monit`
- **UptimeRobot:** point a free monitor at `https://sme.yourdomain.rw/`
- **Anthropic console:** the API client tags every call with `metadata.user_id=sme-assistant`, so spend filters cleanly
- **Postgres:** `docker compose exec postgres psql -U sme -d sme_development -c "SELECT count(*) FROM \"AuditLog\""`

## Manual subscription activation (beta)

While MTN MoMo Collections is stubbed, paying beta users settle outside the
app (cash, MoMo to a personal number, etc.). Activate from the deploy host:

```bash
curl -X POST https://sme.yourdomain.rw/api/admin/subscription/activate \
  -H 'Content-Type: application/json' \
  -H "x-admin-key: $ADMIN_KEY" \
  -d '{
    "businessId": "cmoy...",
    "monthsPaid": 1,
    "paymentRef": "MoMo-XYZ",
    "paymentMethod": "MOMO"
  }'
```

This writes an `AuditLog` row tagged `SUBSCRIPTION_ACTIVATED_MANUALLY`.

## Load testing

The plan calls for a 20-concurrent-user smoke before public launch. With `k6`
installed:

```bash
# Get a session cookie by signing in once, then:
SME_COOKIE='sme_session=<jwt-from-cookie-jar>' \
SME_BASE_URL=https://sme.yourdomain.rw \
  k6 run scripts/load/chat.js
```

The default thresholds are: <5% errors, p95 < 10 s on chat responses.
Real Claude calls cost real money — watch your Anthropic spend.

## Rolling updates

```bash
git pull
pnpm install --frozen-lockfile
pnpm --filter @sme/db exec prisma migrate deploy
pnpm --filter @sme/api build
pm2 reload sme-web sme-worker
```
