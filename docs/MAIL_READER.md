# Hosted mail reader

[Home](../README.md) · [Session contract](#session-contract) · [Inbound source and projection](#passive-inbound-reading-projections)

Envoy owns the only HTML compiler, original-source resolution, image preparation and durable content cache used by
its inbound/outbound administration screens and by business callers. React/Vue hosts embed the issued reader URL;
they do not rewrite HTML, classify tracking images, fetch private image copies or apply a second CSS sanitizer.
The hosted renderer compiles retained original content. The passive projection provides synchronization facts.

## Session contract

Authenticated Service operations:

- `POST /api/v1/inbound-messages/{id}/reading-session`, empty JSON object.
- `POST /api/v1/messages/{id}/reading-session`, JSON `{ "recipient": "exact original recipient" }`. The exact
  Service/message/recipient must identify one delivery; the server never selects the first recipient.

Administrator operations, after administrator-session authentication:

- `POST /api/admin/inbound/{id}/reading-session`.
- `POST /api/admin/deliveries/{id}/reading-session`.

All return `{ url, expiresAt, documentRevision, channelId }`. `url` is an absolute HTTPS URL under the configured
`ENVOY_PUBLIC_URL` origin and fixed `/mail-reader/{opaque}` path. Production requires that origin setting;
development may use the request origin. The opaque token is an authenticated encrypted capability, not a Service
Key or administrator cookie. It binds one source, observed source revision and original Service authority (or
administrator authority); it expires after 120 seconds. The independent random 128-bit `channelId` is for iframe
message correlation and never grants content access. Descriptors are private/no-store and must not be persisted.

`documentRevision` is a SHA-256 digest of the exact source/attachment facts and reader policy. It is not the decimal
revision of `mail-passive-v1`. A new renderer policy produces a new derived artifact from retained original source,
without changing the original mail, business conversation, routing, send state or notifications.

Capability endpoints are `GET /mail-reader/{opaque}`, `GET /mail-reader/{opaque}/status` and
`GET /mail-reader/{opaque}/resources/{resourceId}`. Every use verifies expiry and current source retention and
Service/full-envelope domain authority. Resource reads recheck before/after external work and publication. No
Service Key is sent to a browser; no administrator cookie is needed inside the iframe. Resource/status responses
allow anonymous-origin CORS for the exact capability and never include cookies.

Finite failures: `404 READING_UNAVAILABLE` for unavailable authority/source identity; `410 READING_SESSION_EXPIRED`;
`409 READING_SOURCE_PENDING` for temporary original-source preparation; resource 404/409 with
`READING_RESOURCE_UNAVAILABLE`, `READING_RESOURCE_UNSUPPORTED`, `READING_RESOURCE_LIMIT`, `READING_FETCH_FAILED`.
A terminal resource failure is reported per resource instead of leaving the document permanently “preparing”.

## Intermediary transformations

A rendered mail is a retained content artifact. Every reader response sends
`Cache-Control: private, no-store, no-transform`; the HTML renderer also encloses the complete document in
`<!--email_off-->` / `<!--/email_off-->` comments. These are delivery directives, not substitutions in the retained
mail. The Cloudflare [Email Address Obfuscation contract](https://developers.cloudflare.com/waf/tools/scrape-shield/email-address-obfuscation/)
explicitly supports both exclusions. Otherwise its HTML rewrite may replace visible email addresses with
`[email protected]` and inject a decoding script that the reader's nonce-only CSP correctly refuses to execute.
The CSP is not relaxed to accommodate scripts inserted by an intermediary.

The deployment endpoint rule for `/mail-reader/*` should preserve the response artifact and disable Email Address
Obfuscation and other HTML/script rewriting on that path. Cloudflare documents the endpoint-specific setting in
[Configuration Rules](https://developers.cloudflare.com/rules/configuration-rules/settings/#email-obfuscation).
The application headers and comments do not change a deployed edge rule or override a custom Worker that rewrites
responses; such infrastructure changes follow the deployment owner's release procedure.

To diagnose a deployed mail, distinguish the retained source, the origin reader response, and the edge response.
An original address in the source/origin but `__cf_email__`, `data-cfemail`, `/cdn-cgi/l/email-protection` or an added
`email-decode.min.js` in the edge HTML identifies a delivery transformation. If the original retained source
already contains those markers, delivery exclusions do not reconstruct it: restoration must use the actual
original MIME/provider source. The reader never reverse-decodes or replaces authored body text to conceal the
problem. Plain-text JSON and rendered HTML following different edge processing paths can explain a normal address
in the text panel alongside a protected address in the HTML panel.

## Original source and fidelity

Inbound source order is retained canonical authored HTML/text, original raw MIME, then the verified retained
provider receipt/fixed original provider identity. Opening a reading session performs this recovery automatically;
there is no manual “restore original layout” action. Successfully recovered source is saved as encrypted canonical
source under the original retention/erasure boundary. Sanitized HTML is never treated as original source.
When no original HTML remains, only the actually retained text can be displayed; no invented table or image is added.
Outbound uses the original accepted message body and attachment snapshot for the precise delivery.

The generated text-only document preserves exact text, paragraph breaks and literal addresses, uses a readable
neutral presentation, and wraps long lines and URLs within the available frame width. These generated text styles
are applied only when the HTML part is absent or blank; an authored HTML document retains its own typography.
Literal filenames or Apple Mail CID placeholder spans without an actual image element or retained same-message
attachment are source facts, not recoverable images. Do not infer a replacement from a filename or another mail.

The compiler preserves the original document/body/style cascade, CSS variables and responsive rules, tables,
backgrounds, inline dimensions and authored colors. An iframe isolates host application styling. The host adds no
dark-mode transformation or typography override. Scripts/event handlers and embedded active frames are not email
presentation and are excluded; only Envoy's nonce-bound native `/mail-reader/runtime.v2.js` resize/status runtime executes. This asset is served unchanged, not serialized from compiled TypeScript functions.

CID references bind an exact same-message attachment Content-ID, retaining case and rejecting ambiguous matches.
Embedded images, HTTPS/HTTP images, `srcset`, CSS `url()` and legacy background attributes are resolved into the same
resource graph. By default the compiler excludes external images, including tracking pixels, before scheduling
any fetch. Explicitly opting in with `MAIL_READER_REMOTE_IMAGES=true` enables proxy retrieval regardless of size
and can disclose the time of preparation to senders. The policy participates in the source fingerprint.
The frame blocks remote fonts and stylesheets. Native PNG/JPEG/GIF/WebP/AVIF/SVG bytes are preserved. Images are limited to 20 MB each and the
prepared image cache to 100 MB per document; source and resource budgets are operational bounds, not hidden
privacy policies. Remote HTTP has a bounded timeout, redirect/DNS checks and bounded gzip/deflate/Brotli decoding.

## Preparation and status

New inbound copies enqueue their reader manifest atomically in the ready-copy transaction, without external HTTP. Issuing a session uses the same durable manifest identity. Worker preparations and live resource reads share the
same exact source/revision/resource cache identity and lease. The cache stores encrypted verified bytes and MIME,
size and SHA-256 separately from the short browser capability. Closing a reader or renewing its capability does
not discard successfully prepared bytes. Parent erasure deletes cached resources and fences late publishers.

State is aggregated over all manifest resources: `PENDING`, `RUNNING`, `READY`, `RETRY_WAIT`, `UNAVAILABLE`.
`READY` requires byte content, MIME, size and digest. Status reads select metadata only and do not fetch external
images. Status includes total/ready/active/failed counts, a status revision and nextCheckAt; resource facts include nextRetryAt. The iframe reads status at the suggested bounded interval while work is incomplete, updates individual image/CSS resource slots
in place and stops polling when every resource is terminal. It does not rebuild the entire HTML document.

## Host messages and renewal

Hosts use `sandbox="allow-scripts allow-popups allow-popups-to-escape-sandbox"` without `allow-same-origin`,
`referrerpolicy="no-referrer"`, validate `event.source === iframe.contentWindow` and the active `channelId`.
Opaque iframe origins are expected; the channel/source checks are authoritative for layout messages.

Runtime messages: `envoy:mail-reader:layout` with `height`, `envoy:mail-reader:ready` with resource statuses,
`envoy:mail-reader:expired`, and `envoy:mail-reader:unavailable`, each with `channelId`.
Layout height follows actual body, rendered descendant boxes and text bounds, including nested positioned paint,
ancestor overflow clipping, padding, margins and horizontal scrollbar space. It must not use the root scroll height as a minimum: that value is floored by the existing iframe
viewport and would prevent the host from shrinking after content or width changes. The runtime observes body/root
size changes, image loads and viewport resizing so wrapped text and asynchronously prepared resources resize the host.
Hosts renew through the original authenticated POST 30 seconds before expiry. For an unchanged document revision,
they send `{ type: "envoy:mail-reader:renew", channelId: oldChannelId, session: newDescriptor }` to the existing
frame. The frame checks parent/channel, switches its own capability/channel and resource URLs, and retains DOM and
scroll state. A changed source revision starts a new reader document.
An explicit host message `{type:"envoy:mail-reader:retry",channelId,operationId}` invokes
`POST /mail-reader/{opaque}/retry` with JSON `{operationId}`. This operation rechecks source authority, appends
one idempotent retry audit and starts a new attempt budget only for failed resources. Ordinary status, session
renewal and reopening do not reset failed resource attempts. Retry POST has anonymous-origin CORS preflight support. Closing or changing mail cancels host HTTP
and renewal timers; delayed responses cannot replace the current message.

## Validation and rollout

Set `ENVOY_PUBLIC_URL` to the public HTTPS origin and use identical reader settings across Web and Worker.

Run architecture/db checks, typecheck, lint, unit/integration tests in an isolated database, and production build.
Use authorized test messages to compare both hosts. Check complete logo/background/image
counts, matching table/color/size layout, GIF animation, AVIF/SVG, CID ownership and missing-source behavior.
Verify renewal, partial failures, three-way concurrent preparation, expiry/revocation/erasure and late publications.
Local compilation or synthetic fixtures do not prove a deployed provider/image origin is available.

## Passive inbound reading projections

Envoy owns MIME/provider decoding, provenance, safe passive HTML/CSS, the resource manifest and source-based
reprojection. Business callers own their non-lossy private projections and authorization; reading applications own
isolated rendering and user controls. Document APIs never interpret business APPs, reroute mail or send callbacks.

### Contract and lifetime

`GET /api/v1/inbound-messages/{id}` adds nullable `document`. The canonical finite wire shape is in
`src/modules/inbound/contracts.ts` and [the JSON schema](contracts/inbound-document.schema.json). Version 1 uses
`policyVersion: mail-passive-v1`, decimal-string `revision`, SHA-256 `sourceDigest` or null, `primaryRepresentation`
(`HTML`, `TEXT`, `NONE`), independent `textProvenance` (`AUTHORED`, `DERIVED`, `NOT_RECORDED`, `UNAVAILABLE`),
`state` (`CURRENT`, `PARTIAL`, `SOURCE_UNAVAILABLE`) and at most 64 resources. Projection metadata is explicitly
whitelisted at public reads. Lists and callbacks contain no document, image bytes or source URLs.

`CURRENT` means the retained source was projected under this policy. It does not promise every modern CSS feature
or exact native mail-client rendering. `PARTIAL` records known missing/blocked resources, parsing or byte-budget
loss; source loss is separately `SOURCE_UNAVAILABLE`. Source-less historical repair never claims original HTML
restoration: HTML is null and residual text is labelled `NOT_RECORDED`, or `UNAVAILABLE` when absent. HTML and
text are individually limited to 2,000,000 UTF-8 bytes; truncated text retains code-point boundaries and marks partial.
NUL and lone Unicode surrogates become explicit U+FFFD in the public projection and mark it partial; encrypted
source remains unchanged. This prevents PostgreSQL text/JSONB failures without silently removing author text.
A sanitized empty HTML shell cannot outrank readable text. Unready copies expose metadata without body content.

The manifest freezes `id`, `kind` (`CID`, `EMBEDDED`, `REMOTE`), canonical case-sensitive `contentId` and original
`attachmentId`. IDs use `[A-Za-z0-9_-]{1,200}` and are unpredictable. State, verified MIME/size and eligibility can
change at the same document revision as independent resource preparation finishes. States are `READY`,
`PREPARING`, `RETRYABLE`, `BLOCKED`, `UNAVAILABLE`, `ERASED`. Reasons are the finite schema enum, never provider
text, arbitrary URLs or exception messages. `downloadEligible` means the current Service can attempt Envoy's
fixed resource read; caller scope, private-copy readiness and local safety approval remain independent.

Persistence includes `document_revision`, envelope-encrypted canonical `document_source`, safe `document_projection` and
`inbound_document_resources`. Cache bytes and resource source URLs/data are separately envelope encrypted with
resource-specific AAD; they are not public object links. Original inbound content retention and content DELETE
atomically erase canonical source, document metadata, source URLs, cache bytes and CID content references. The
parent purge trigger also fences late body updates. No document-specific longer retention exists.

### Passive HTML and CSS

Provider original HTML remains HTML. MIME parsing disables HTML-to-text, text-to-HTML and CID-to-data-URI
conversion. HTML-only MIME can yield an empty mailparser text sentinel; it is treated as absent, never as an authored
plain-text representation. Provider text fields remain separate without guessing their origin: actual MIME text/plain is `AUTHORED`;
provider-projected text with no MIME evidence is `NOT_RECORDED` (Mailgun can synthesize body-plain from HTML). No bare body base64 is
inferred to be an image, and text is never guessed into tables/buttons.

Sanitize-html owns markup/attribute safety; PostCSS and its value parser own declarations and URL functions.
A structural HTML parser locates actual style nodes because sanitize-html emits style raw text without its ordinary
text hook. This CSS pass finishes before anything is persisted/read. Tables, spans, classes, IDs, colspan/rowspan,
cell spacing/padding, dimensions, typography, colors, borders, background images and a bounded responsive media
subset survive. Allowed properties/functions are explicit in `domain/document.ts`. Script, forms, iframe, active
SVG, event handlers, base/link/meta navigation, font downloads, imports, animations, fixed positioning, CSS
expressions/behavior/custom-property indirection and unsupported CSS functions/rules are removed. One unsafe
or escaped URL declaration does not discard unrelated safe styling. This is not a general browser/CSS emulator.

Every `img` source, srcset candidate, legacy background attribute and allowed CSS `url()` becomes a declared
`mail-resource:<id>`. Srcset-only images retain a controlled fallback. CID references percent-decode only at lookup,
strip complete outer angle brackets, preserve case, and require one actual same-message attachment with matching
CID; duplicate/missing CID is unavailable. Filenames never establish CID ownership. Explicit bitmap data URIs in
resource positions become encrypted resources. Author-written literal URLs, data strings and encoded text are not
rewritten or removed. Links remain safe explicit user navigation; consumers must display/intercept them safely.
Explicit `blockquote type="cite"` is retained as passive quoted-reply provenance; other `type` values are removed.
Sender-authored attachment placeholders such as `<span id="cid:logo">&lt;app-logo.png&gt;</span>` remain literal text:
an element ID or filename is not an image reference, MIME part or downloadable attachment. A reply which does not
reattach original files must not obtain synthetic attachments or a current logo substituted into historical content.

### Original source recovery and reading

The [hosted mail reader](#session-contract) is the only visual reader and resource preparer. Opening a reading
session automatically resolves retained canonical source, raw MIME or verified original-provider source; no
manual reproject operation is required. Source-less mail exposes only genuinely retained text, never invented
HTML, current logos or guessed attachment/CID associations. Source reconstruction and parsed-image preparation
have independent lifecycles: original source remains under the message retention/erasure boundary, prepared
image bytes belong to the unified reader cache.

New inbound ready copies register their reader manifest in the same transaction as completion. Registration is
metadata-only and does not wait for image HTTP. The worker claims durable bounded image jobs; reading sessions
use the same source/revision/resource identity and prepare ready images first without rescanning mail history.
An existing successful inbound replay does not redispatch messages, generate callbacks or duplicate reader work.

The hosted reader compiles original source directly. Passive document metadata supports synchronization.

### Parser dependencies and provider evidence

Direct runtime parser dependencies are `htmlparser2@12.0.0`, `parse-srcset@1.0.2`, `postcss@8.5.28`
(all already present transitively) and newly introduced `postcss-value-parser@4.2.0`. They parse HTML structure,
srcset candidates, stylesheets and declaration values; no browser emulator or arbitrary remote proxy is added.

SendGrid `content-ids` / `attachment-info.content-id` and Mailgun `content-id-map` bind actual multipart part keys,
never attachment filenames; conflicting metadata is not assigned a CID. Original MIME parsing takes precedence
when available. Provider-specific references: [SendGrid inbound fields](https://www.twilio.com/docs/sendgrid/for-developers/parsing-email/setting-up-the-inbound-parse-webhook),
[Mailgun receiving fields](https://documentation.mailgun.com/docs/mailgun/user-manual/receive-forward-store/receive-http).

### Verification

Run architecture/db checks, typecheck, lint, production build and tests using an explicitly isolated PostgreSQL
admin URL. [Reader validation](#validation-and-rollout) defines hosted rendering, resource and renewal acceptance. Inbound
integration checks retain separate original HTML/text, atomic ready/manifest registration, same-reader revision
identity, protected CID ownership and cache erasure/revocation; parser/provider checks retain genuine MIME and
part-key CID evidence. No test sends mail or uses deployment data.
