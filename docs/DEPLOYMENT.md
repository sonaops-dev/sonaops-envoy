# Sonaops Envoy production deployment

This guide deploys Sonaops Envoy from a server-side Git checkout using Docker Compose. Commands assume the repository is
installed at `/data/sonaops-envoy` and run as its owner, with `sudo` available for Docker commands.
The examples put `sudo` on each Docker command. Do not prefix `cd`, Git, the source check, or an entire `&&` chain
with `sudo`: `cd` is a shell built-in, so `sudo cd` fails. If your user already has Docker access, you may omit
`sudo` from the Docker commands only.

The `sonaops-envoy` Compose project runs three services on the `sonaops-envoy-network` bridge using one image.

| Service | Responsibility |
| --- | --- |
| `web` | Next.js application, operations console, API, and provider event ingress |
| `worker` | Delivery, event processing, callbacks, attachment scanning jobs, and background maintenance |
| `migrate` | Ordered application schema initialization/upgrades and official BullMQ initialization |

## Compose cutover

Use this procedure once when moving an installation from the `envoy` Compose project. Docker treats
`sonaops-envoy` as a separate project. Starting it alongside the old project can run two Workers
on the same queues even if the second Web container fails to bind port 6178.

1. Confirm that the reviewed release is on the new repository's `main`. Record the running revision,
   actual project name and Compose file with `sudo docker compose ls`. Disable automated restarts and
   deployments. Preserve the old checkout and image. Back up PostgreSQL, object storage and secrets.
2. Stage the new checkout using step 1. Securely copy the existing production configuration into
   `/data/sonaops-envoy/.env.production` with mode 600. Preserve the database, queue, storage prefix,
   KEKs, domain names and ports. Remove any project name override. Check that external dependencies
   are reachable on the new network. Validate the source and Compose configuration and build Web.
   Do not start containers yet.
3. Pause ingress and new submissions, drain active work and stop every old Web and Worker instance.
   Run the following from the original production checkout with its original Compose file. Substitute
   the actual old project name if it was overridden.

```bash
sudo docker compose -p envoy stop web worker &&
sudo docker compose -p envoy ps -a &&
sudo docker ps --filter publish=6178
```

4. Confirm no old Workers remain on any host and the port is free. From the new checkout run the
   migration and startup commands in step 3, then verify step 4. Update deployment jobs, monitoring
   and any network attachments. Resume traffic only after checking the queue and a single Worker fleet.
5. On failure stop the new project first. Restart the old project only if the database and configuration
   remain compatible. Otherwise keep traffic paused and follow the database recovery plan. Never use
   `down -v` during cutover. Retire old containers only after verification.

## Requirements

- A Linux server with Git, Docker Engine, Docker Compose v2, curl, and OpenSSL.
- PostgreSQL 14 or newer with a database accessible from the application containers.
- S3-compatible object storage, such as Cloudflare R2, for production content and attachments.
- A reachable ClamAV scanner with current signatures when `CLAMAV_HOST` is configured. Without it, attachments receive integrity verification but no malware screening.

Use direct or session-pooled PostgreSQL connections. Transaction-pooled connections cannot preserve the `LISTEN`
sessions used by the queue backend. The setup role needs permission to create schemas, application objects and the
BullMQ schema. Web and Worker do not execute schema DDL.

Node.js and pnpm are provided by the Docker image build.

Check the server tools:

```bash
git --version
sudo docker version
sudo docker compose version
```

For the coordinated V1 upgrade and the newly tracked Compose file, follow [RELEASE_V1.md](RELEASE_V1.md).

## 1. Check Out the Repository

```bash
git clone --branch main https://github.com/sonaops-dev/sonaops-envoy.git /data/sonaops-envoy &&
cd /data/sonaops-envoy
```

## 2. Create Server Configuration

For a new installation, create the single production configuration file.

```bash
cp .env.example .env.production &&
chmod 600 .env.production
```

Use the tracked docker-compose.yml directly. Web, Worker and migrations read .env.production.
Set one DATABASE_URL for Web, Worker and migrations. The account must own or be permitted to upgrade the existing schema.
Set the public HTTPS origin, administrator credentials, session secret, KEK/key ring and S3/R2 settings.
Use OBJECT_STORAGE_DRIVER=s3. Never regenerate existing encryption keys or change the object prefix
during an upgrade.

For an existing deployment, keep .env.production and add the newly required fields deliberately.
The file is Git-ignored and excluded from the image. Local development uses .env.local from the same template.

## 3. Build and Start

Validate the configuration first:

```bash
sh scripts/check-deployment-source.sh &&
sudo docker compose config --quiet
```

After validation succeeds, build and start the services:

```bash
sh scripts/check-deployment-source.sh &&
sudo docker compose config --quiet &&
sudo docker compose build web &&
sudo docker compose run --rm --no-deps migrate &&
sudo docker compose up -d --no-deps --force-recreate web worker
```

Compose builds the shared `sonaops-envoy:production` image once, runs `migrate`, and starts Web and Worker only after migration
success. Setup initializes empty databases or validates and applies missing ordered application migrations, then
initializes BullMQ through its official API. Each applied file has a SHA-256 record in `envoy_meta.migrations`.
One transaction-scoped advisory lock serializes upgrades; full catalog comparison detects schema/comment drift before
and after SQL execution. Failed SQL rolls the application upgrade back without clearing business data.

Ordered migrations initialize an empty database or upgrade a matching journaled installation while preserving business data. Unknown unjournaled schemas or changed applied checksums are rejected. Do not replace the production database during API consolidation.

Maintain typed schema and English comments, add the next migration and checksum, then run `pnpm db:generate` to
update `db/schema.sql` and `pnpm db:check`. Generation checks every table/column and never rewrites migration files.

The default port mapping exposes the application on the server at `http://127.0.0.1:6178`. Public HTTPS access is
configured separately.

## 4. Verify the Deployment

```bash
sudo docker compose ps -a
sudo docker compose logs --tail=100 web worker migrate
curl --fail http://127.0.0.1:6178/api/health
```

A healthy API response is:

```json
{"name":"envoy","status":"ok"}
```

Expected service states:

| Service | Expected result |
| --- | --- |
| `migrate` | `Exited (0)` after completing successfully |
| `web` | Running; health changes from `starting` to `healthy` after checks pass |
| `worker` | Running; logs include `Envoy PostgreSQL workers started` |

The health endpoint checks database access, application migration checksums, queue schema compatibility, and the outbox query. It does not confirm
that Worker is running, storage is accessible, attachments can be scanned, or a provider can send mail. Check Worker
logs and its heartbeat in the operations console separately.

Sign in using `ENVOY_ADMIN_EMAIL` and `ENVOY_ADMIN_PASSWORD`. A new database has no business configuration: create
service credentials, configure provider accounts and domains, then bind a domain to the Service with an outbound identity before sending a test message.
Provider API keys and webhook secrets belong in the operations console, where they are encrypted in the database.

## 5. Update an Existing Deployment

Before updating, back up PostgreSQL, including its `bullmq` schema, and preserve the production environment, KEKs,
and required object storage data. Review configuration changes, ordered migrations and their checksums. Stop and drain
writers before a migration requiring table locks. Apply the migration task successfully before starting the matching
Web and Worker processes. The unified V1 release upgrades journaled production data in place. Coordinate the downstream cutover using [callback reconciliation](CALLBACK_CUTOVER.md).

Pull the source without overwriting the server's configuration files:

```bash
cd /data/sonaops-envoy &&
git switch main &&
git pull --ff-only &&
sh scripts/check-deployment-source.sh
```

Keep the deployment checkout on `main`; merge changes into `main` before deploying them.
`git pull --ff-only` updates tracked files and rejects divergent history; it does not remove untracked files.
Docker's `COPY . .` includes untracked source files unless `.dockerignore` excludes them. The read-only source check
rejects tracked modifications and untracked files before building, while Git-ignored server configuration remains
allowed. It never cleans files or changes permissions. Keep application changes in reviewed commits rather than
editing or uploading source directly in the deployment checkout.

Apply any required configuration changes, then run:

```bash
sh scripts/check-deployment-source.sh &&
sudo docker compose config --quiet &&
sudo docker compose build web &&
sudo docker compose run --rm --no-deps migrate &&
sudo docker compose up -d --no-deps --force-recreate web worker
```

The commands are chained so a failure stops the remaining steps. The new image is built once, migration must succeed
before application containers are replaced, and both Web and Worker use the newly built image. `--no-deps` avoids
running the migration again after the explicit migration step. Container recreation causes a brief service interruption.

Repeat the deployment verification commands after every update. For attachment policy changes, follow the drain and
stop procedure in [Operations](OPERATIONS.md#attachment-safety-operations) before replacing running instances.

## 6. Routine Operations

```bash
# Inspect all service states, including the completed migration task.
sudo docker compose ps -a

# Follow application logs.
sudo docker compose logs -f web worker

# Restart existing application containers.
sudo docker compose restart web worker

# Stop application containers while retaining them.
sudo docker compose stop web worker

# Remove the deployment's containers.
sudo docker compose down
```

After changing the production environment file, recreate the application containers to load the new values:

```bash
sudo docker compose config --quiet &&
sudo docker compose up -d --no-deps --force-recreate web worker
```

`docker compose restart` keeps the existing container environment. Shutting down Compose does not delete data stored
in PostgreSQL or object storage.

## Troubleshooting

| Symptom | Checks |
| --- | --- |
| Build fails | Check Docker build output, registry access, package downloads, and available disk space and memory. |
| Build refers to retired routes or missing exports | Run `git status --short --untracked-files=all`. Untracked old source can survive `git pull` and enter the Docker context; rebuilding without cache does not remove it. Review and delete only confirmed obsolete paths. |
| `migrate` exits with a nonzero code | Read migration logs; check the database URL, database permissions, and schema compatibility before starting Web or Worker. |
| Setup reports catalog or checksum drift | Inspect the mismatch and restore the expected recorded schema/source through a reviewed repair; do not delete the database or alter executed migration files. |
| Web remains unhealthy or `/api/health` returns `503` | Inspect Web logs and verify database connectivity and both application and queue schemas. |
| Worker exits or messages remain queued | Inspect Worker logs, its console heartbeat, database connectivity, provider configuration, and routing. |
| Administrator login fails | Verify the configured email and password and recreate containers after environment changes. |
| Attachments remain unavailable | Verify storage credentials, bucket access, Worker logs, and consistent `CLAMAV_HOST` configuration on Web and Worker. When configured, also verify scanner connectivity and signatures; failing scanners block attachment use. |

To inspect a failed migration container:

```bash
sudo docker compose logs --tail=200 migrate
```

When a migration was run with `docker compose run --rm`, inspect its terminal output because the temporary container
is removed after exit.

If removing a confirmed obsolete file reports `Permission denied`, inspect its file and parent directory ownership
with `ls -ld`. Use `sudo rm -- 'exact/obsolete/path'` only for the confirmed paths when elevated access is needed,
then rerun the source check and build. Do not use a repository-wide `git clean -fdx`, `git reset --hard`, or recursive
permission changes to resolve an unexplained source mismatch; server configuration and other local data may be affected.

## Rollback

Check out a known compatible source revision and repeat the build, migration, and container recreation steps above.
Confirm that the older application and queue backend support the current database schema before rolling back. Application rollback does not reverse database
structures. Restore backups only through a planned database recovery procedure.
For a revision predating `scripts/check-deployment-source.sh`, use
`source_status=$(git status --porcelain=v1 --untracked-files=all) && test -z "$source_status"` as the source check and inspect
`git status --short --untracked-files=all` if it fails.

For ongoing delivery, credential rotation, retention, and recovery procedures, see [Operations](OPERATIONS.md).
