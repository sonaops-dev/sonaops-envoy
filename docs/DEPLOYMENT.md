# Deploy Sonaops Envoy

[Home](../README.md) · [简体中文](zh-CN/deployment.md) · [Operations](OPERATIONS.md)

Docker Compose builds one `sonaops-envoy:production` image. The `sonaops-envoy` project runs Web, Worker
and a one-time migration task on the `sonaops-envoy-network` bridge. PostgreSQL and object storage run separately.

Already running Envoy? See [upgrade an existing deployment](#upgrade-an-existing-deployment) or [configuration only](#configuration-only).

## Requirements

- Linux, Git, Docker Engine with Compose v2, curl and OpenSSL.
- PostgreSQL 14 or later. Use a direct or session-pooled connection. Workers use `LISTEN`, which requires
  a stable session. Allow the setup role to create application objects, schemas and BullMQ tables.
- An S3-compatible bucket reachable by all containers, and a public HTTPS origin behind a reverse proxy.
- If you enable malware scanning, provide a private ClamAV service with current signatures.

## First deployment

Run Git and file operations as the checkout owner. The examples use `sudo` for Docker only.

```bash
git clone --branch main https://github.com/sonaops-dev/sonaops-envoy.git /data/sonaops-envoy
cd /data/sonaops-envoy
cp .env.example .env.production
chmod 600 .env.production
```

Edit `.env.production` using the [configuration template](../.env.example).

| Setting                                                                   | Required value                                                                                                                             |
| ------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| `DATABASE_URL`                                                            | A dedicated PostgreSQL database reachable from each container. Container loopback points to the container itself.                          |
| `ENVOY_PUBLIC_URL`                                                        | Public HTTPS origin. Proxy to `127.0.0.1:6178`. Enable `ENVOY_TRUST_PROXY` only behind a trusted proxy that overwrites forwarding headers. |
| `ENVOY_ADMIN_EMAIL`, `ENVOY_ADMIN_PASSWORD`                               | Console administrator credentials. Configure provider keys through the console.                                                            |
| `ENVOY_SESSION_SECRET`                                                    | Independent random secret, generated with `openssl rand -hex 32`.                                                                          |
| `ENVOY_KEK_BASE64`, `ENVOY_KEK_VERSION`                                   | Generate the encryption key once with `openssl rand -base64 32`. Back up all key versions separately.                                      |
| `OBJECT_STORAGE_DRIVER`, `OBJECT_STORAGE_BUCKET`, `OBJECT_STORAGE_REGION` | Set the driver to `s3`. For R2, use region `auto` and the account endpoint. Keep the storage prefix stable.                                |
| `OBJECT_STORAGE_ENDPOINT`                                                 | Custom endpoints require `OBJECT_STORE_ACCESS_KEY_ID` and `OBJECT_STORE_SECRET_ACCESS_KEY`. AWS S3 can use the default credential chain.   |

Apply the same [attachment policy](OPERATIONS.md#attachment-safety-operations) to Web and Worker.
Without `CLAMAV_HOST`, Envoy verifies size and digest only. Remote images are disabled by default.
Set `MAIL_READER_REMOTE_IMAGES=true` on both processes only if you accept the tracking risk.

### Build and start

```bash
sh scripts/check-deployment-source.sh &&
sudo docker compose config --quiet &&
sudo docker compose build web &&
sudo docker compose run --rm --no-deps migrate &&
sudo docker compose up -d --no-deps --force-recreate web worker
```

The source check rejects modified or untracked files. Keep backups outside the checkout.
The migration job initializes the database and verifies checksums before Web and Worker start.
The one-off container is removed on exit. Stop if setup fails and inspect its output.

Run the [deployment checks](#deployment-checks) after startup.

## Upgrade an existing deployment

Keep your existing `.env.production` and keys. Pull the latest `main` and deploy.

```bash
cd /data/sonaops-envoy &&
git switch main &&
git pull --ff-only origin main &&
sudo docker compose build web &&
sudo docker compose stop web worker &&
sudo docker compose run --rm --no-deps migrate &&
sudo docker compose up -d --no-deps --force-recreate web worker
```

Downtime starts after the build succeeds. If migration fails, services stay stopped. Fix the issue and rerun the commands. See [deployment checks](#deployment-checks).

## Configuration only

Use this procedure when code, image and database schema are unchanged. Back up and edit `.env.production`.
For shared policy changes, pause writes, drain work and stop both services.
Recreate the containers to load the new environment.

```bash
cd /data/sonaops-envoy &&
sudo docker compose config --quiet &&
sudo docker compose up -d --no-deps --no-build --force-recreate web worker
```

## Deployment checks

```bash
sudo docker compose ps -a
sudo docker compose logs --tail=100 web worker
curl --fail http://127.0.0.1:6178/api/health
curl --fail http://127.0.0.1:6178/api/health/delivery
```

Expect a healthy Web container and a running Worker. Check Worker heartbeats in the console.
Confirm storage access, attachment processing and delivery to a controlled recipient separately.
See [troubleshooting](OPERATIONS.md#troubleshooting) for failed checks.

## Recovery after a failed upgrade

A failed build leaves the running services untouched. Once migration starts, prefer a forward fix.
Roll back only if the previous release supports the current database and queues. After restoring a backup,
reconcile pending sends against provider receipts to prevent duplicate delivery. See [recovery](OPERATIONS.md#recovery).
