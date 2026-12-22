# Deploy Sonaops Envoy

[Home](../README.md) · [简体中文](zh-CN/deployment.md) · [Operations](OPERATIONS.md)

Docker Compose builds one `sonaops-envoy:production` image. The `sonaops-envoy` project runs Web, Worker
and a one-time migration task on the `sonaops-envoy-network` bridge. PostgreSQL and object storage run separately.

## Requirements

- Linux, Git, Docker Engine with Compose v2, curl and OpenSSL.
- PostgreSQL 14 or later. Use a direct or session-pooled connection. Workers use `LISTEN`, which requires
  a stable session. Allow the setup role to create application objects, schemas and BullMQ tables.
- An S3-compatible bucket reachable by all containers, and a public HTTPS origin behind a reverse proxy.
- If you enable malware scanning, provide a private ClamAV service with current signatures.

## Configure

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

## Start and verify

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

```bash
sudo docker compose ps -a
sudo docker compose logs --tail=100 web worker
curl --fail http://127.0.0.1:6178/api/health
curl --fail http://127.0.0.1:6178/api/health/delivery
```

Expect a healthy Web container and a running Worker. Check Worker heartbeats in the console.
Confirm storage access, attachment processing and delivery to a controlled recipient separately.
See [troubleshooting](OPERATIONS.md#troubleshooting) for failed checks.

## Maintenance

Back up PostgreSQL including `bullmq` and `envoy_meta`, object storage, production configuration and all
encryption keys. Verify restoration in isolation. Use `git switch main` and `git pull --ff-only` in a clean
checkout. Review configuration and database changes before deployment. Keep the existing production secrets.

Pause submissions and drain in-flight work before changing shared policies or taking database locks.
Preserve provider events durably. Stop affected processes with `sudo docker compose stop web worker`.
Check for another Worker fleet consuming the same queues and any unexpected listener on port 6178.
Repeat [start and verify](#start-and-verify) before restoring traffic.

For configuration-only changes, validate Compose and recreate both processes. To roll back, use a reviewed
commit that supports the current schema, then repeat the same checks. Never weaken checksum validation
or restore a database and blindly replay external sends. Reconcile outstanding receipts first.
