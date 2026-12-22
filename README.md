# Sonaops Envoy

**English** · [简体中文](README.zh-CN.md) · [Service API](docs/API.md) · [Deployment](docs/DEPLOYMENT.md) · [MIT](LICENSE)

Sonaops Envoy is a self-hosted, **multi-provider email service**. Send transactional mail, receive
replies and track delivery per recipient through one API.

**Supported providers** · Amazon SES · Mailgun · Postmark · Resend · SendGrid

Choose a sending account for each Service and domain in the console. For example, you can send
receipts through Amazon SES and support replies through Postmark without changing application code.
Envoy checks the selected account’s health and quota before sending. It never switches providers
automatically.

## How mail flows

```mermaid
flowchart TB
    App["Business application"] -->|Send mail and check status| Web
    Admin["Operations console"] -->|Configure domains and routing| Web
    subgraph Envoy["Sonaops Envoy"]
        Web["Web API"] -->|Queue mail and events| Worker["Worker"]
    end
    Worker -->|Route by Service and domain| Provider["Amazon SES · Mailgun · Postmark<br/>Resend · SendGrid"]
    Provider -->|Replies and delivery events| Web
    Worker -->|Signed callbacks| App
```

Each Service has its own keys, authorized domains and inbound copies. Applications can recover missed
notifications using change cursors. Web and Worker share PostgreSQL and use local storage in development
or S3-compatible storage in production.

## Run locally

Install Node.js 24, pnpm 10.33.0 and PostgreSQL 14 or later. Create a dedicated PostgreSQL database
and give the setup role permission to create schemas and application objects.

```bash
git clone https://github.com/sonaops-dev/sonaops-envoy.git
cd sonaops-envoy
pnpm install --frozen-lockfile
cp .env.example .env.local
```

Edit `.env.local` before starting. Set `DATABASE_URL`, `ENVOY_ADMIN_EMAIL` and `ENVOY_ADMIN_PASSWORD`.
Generate independent secrets and save each value in the indicated setting.

```bash
openssl rand -base64 32  # ENVOY_KEK_BASE64
openssl rand -hex 32     # ENVOY_SESSION_SECRET
```

Keep the encryption key backed up. Existing encrypted credentials depend on it. Never commit local configuration.

```bash
pnpm db:setup
pnpm dev:all
```

Sign in at [localhost:6178](http://localhost:6178). A fresh database contains no mail or provider credentials.
Check [API health](http://localhost:6178/api/health) before configuring delivery.

## Connect your first application

1. In **Provider Accounts**, configure the provider credentials and event verification material.
2. In **Domains**, verify a sending identity or configure authorized inbound sources.
3. In **Services**, create a Service, bind the domain, choose a sending account and enable the directions you need.
   Save the key when it is shown. Keep it on your application server.
4. Set `ENVOY_SERVICE_KEY` in the client environment and inspect the granted capabilities without sending mail.

```bash
ENVOY_URL=http://localhost:6178 node examples/service-mail.mjs discover
```

Use the [submission example](docs/API.md#submit-a-mail-message) with a controlled recipient.
**HTTP 202 means queued.** Check the recipient observation for delivery. After a timeout, look up the
original receipt before taking further action. A missing receipt does not prove that the message was never submitted.

## Documentation

| I want to…         | Start here                                                                                                                         |
| ------------------ | ---------------------------------------------------------------------------------------------------------------------------------- |
| Integrate the API  | [HTTP contract](docs/API.md) · [Mail and callbacks](examples/service-mail.mjs) · [Attachments](examples/attachment-mail.mjs)       |
| Handle mail safely | [Attachment policies](docs/ATTACHMENT-SAFETY.md) · [Hosted reader and inbound content](docs/MAIL_READER.md)                        |
| Run in production  | [Deployment](docs/DEPLOYMENT.md) · [Upgrade](docs/DEPLOYMENT.md#upgrade-an-existing-deployment) · [Operations](docs/OPERATIONS.md) |
| Diagnose a failure | [Delivery diagnostics](docs/MAIL_DIAGNOSTICS.md) · [JSON schemas](docs/contracts/)                                                 |
| Work on Envoy      | [Architecture](docs/ARCHITECTURE.md) · [Contributing](CONTRIBUTING.md) · [Code of conduct](CODE_OF_CONDUCT.md)                     |

Report vulnerabilities privately using the [security policy](SECURITY.md). Sonaops Envoy is released under the [MIT License](LICENSE).
