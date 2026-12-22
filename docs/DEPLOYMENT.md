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

This single-host Compose procedure requires a maintenance window. Run each block in the same shell and
stop on any error. Keep your existing `.env.production`. Do not copy the template again or regenerate secrets.

### 1. Review the target commit

Confirm that the checkout matches the running release. Fetch and compare commits without changing the
working tree or restarting services.

```bash
cd /data/sonaops-envoy &&
sh scripts/check-deployment-source.sh &&
test "$(git branch --show-current)" = main &&
git fetch origin main &&
previous=$(git rev-parse HEAD) &&
target=$(git rev-parse FETCH_HEAD) &&
git merge-base --is-ancestor "$previous" "$target" &&
printf 'Current %s\nTarget  %s\n' "$previous" "$target" &&
git log --oneline "$previous..$target" &&
git diff "$previous" "$target" -- .env.example docker-compose.yml Dockerfile db/migrations
```

Record both commit IDs. If they match, there is nothing to upgrade. Resolve any unexpected branch,
local edits or divergent history before proceeding. Check CI, release notes, configuration changes and
migrations for the target commit. Confirm that you have a recoverable backup.

### 2. Pause writes and back up

Pause submissions, retries and configuration changes. Drain in-flight work. Arrange durable buffering of
provider events or confirm that provider retries cover the outage. Stop services using the current Compose file.

```bash
sudo docker compose stop web worker &&
sudo docker compose ps -a
```

Check that no other Workers consume the same queues. Back up the entire PostgreSQL database including
`bullmq` and `envoy_meta`, object storage, production configuration and every encryption key version.
Keep backups secure outside the checkout and verify restoration in isolation.

### 3. Update the checkout and configuration

```bash
git merge --ff-only "$target" &&
sh scripts/check-deployment-source.sh
```

Merge required settings from the new `.env.example` manually. Preserve the database connection, storage
bucket and prefix, session secret and encryption keys. Match storage, attachment and reader policies
across Web and Worker.

### 4. Build, migrate and start

```bash
sh scripts/check-deployment-source.sh &&
sudo docker compose config --quiet &&
sudo docker compose build web &&
sudo docker compose run --rm --no-deps migrate &&
sudo docker compose up -d --no-deps --force-recreate web worker
```

Build the shared image once. The migration task verifies applied migrations and runs pending ones.
Both processes start only after migration succeeds. Run the [deployment checks](#deployment-checks)
before reopening traffic, then confirm that buffered events and queued work are draining.

## Configuration only

Use this procedure when code, image and database schema are unchanged. Back up and edit `.env.production`.
For shared policy changes, pause writes, drain work and stop both services as in the upgrade procedure.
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

- **Build or configuration failure before migration.** Fix the issue and retry the build. To revert,
  restore the previous configuration, run `git switch --detach "$previous"` to check out the recorded commit,
  then build, start and verify as for a first deployment. Realign the deployment branch with the running
  release before the next upgrade.
- **Migration started or deployment checks failed.** Keep traffic paused, stop any running Web and Worker
  containers, save migration output and logs, and inspect the database state. Prefer a forward fix.
  Revert as above only if the previous release supports the current schema, migration history and queued
  data. Never rewrite migrations or bypass checksums.
- **Data recovery required.** Restore a consistent set of database, objects and keys in isolation first.
  Reconcile outstanding sends using original idempotency keys and provider receipts to avoid duplicate
  delivery. See [operations](OPERATIONS.md#recovery).
