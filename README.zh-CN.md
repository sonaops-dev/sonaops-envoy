# Sonaops Envoy

[English](README.md) · **简体中文** · [接入指南](docs/zh-CN/api.md) · [生产部署](docs/zh-CN/deployment.md) · [MIT](LICENSE)

Sonaops Envoy 是一款自托管的**多服务商邮件服务**。业务应用通过同一套 API 发送事务邮件、接收回信，并按收件人追踪投递结果。

**支持的邮件服务商** · Amazon SES · Mailgun · Postmark · Resend · SendGrid

在控制台中，可按业务服务和域名指定发信账户。例如，订单收据通过 Amazon SES 发送，客服回复通过 Postmark 发送，业务应用无需分别接入两家服务商的 SDK。Envoy 会在发送前检查指定账户的健康状态和配额，不会自动切换服务商。

## 邮件如何流转

```mermaid
flowchart TB
    App["业务应用"] -->|提交邮件、查询状态| Web
    Admin["管理控制台"] -->|配置域名和收发路由| Web
    subgraph Envoy["Sonaops Envoy"]
        Web["Web API"] -->|邮件与事件入队| Worker["后台 Worker"]
    end
    Worker -->|按业务服务和域名路由| Provider["Amazon SES · Mailgun · Postmark<br/>Resend · SendGrid"]
    Provider -->|用户回信、投递事件| Web
    Worker -->|签名回调| App
```

每个业务服务拥有独立的密钥、域名授权和入站邮件副本。应用可通过增量游标补齐遗漏的通知。
Web 和 Worker 共用 PostgreSQL，开发时可使用本地文件存储，生产环境使用兼容 S3 的对象存储。

## 本地启动

安装 Node.js 24、pnpm 10.33.0 和 PostgreSQL 14 或更高版本。创建独立数据库，确保初始化账号有权限创建 schema 和应用对象。

```bash
git clone https://github.com/sonaops-dev/sonaops-envoy.git
cd sonaops-envoy
pnpm install --frozen-lockfile
cp .env.example .env.local
```

在 `.env.local` 中配置 `DATABASE_URL`、`ENVOY_ADMIN_EMAIL` 和 `ENVOY_ADMIN_PASSWORD`。分别生成以下两个密钥，将输出填入对应配置项。

```bash
openssl rand -base64 32  # ENVOY_KEK_BASE64
openssl rand -hex 32     # ENVOY_SESSION_SECRET
```

妥善备份加密密钥，读取已保存的凭据需要它。请勿将本地配置提交到 Git。

```bash
pnpm db:setup
pnpm dev:all
```

打开 [控制台](http://localhost:6178) 登录，并检查[服务健康状态](http://localhost:6178/api/health)。初始化不会添加示例业务数据或服务商凭据。

## 接入第一个应用

1. 在服务商账户中配置服务商凭据和事件验签信息。
2. 在域名管理中验证发信身份，或配置允许接收入站邮件的来源。
3. 创建业务服务，绑定域名，选择发信账户并按需开启收发权限。密钥明文仅显示一次，请保存到应用服务端。
4. 在调用端环境中设置 `ENVOY_SERVICE_KEY`，执行以下命令查询实际授权。此操作不会发送邮件。

```bash
ENVOY_URL=http://localhost:6178 node examples/service-mail.mjs discover
```

按[接入指南](docs/zh-CN/api.md)向可控地址发送测试邮件。**HTTP 202 表示已排队**，实际送达情况以收件人投递记录为准。请求超时后用原幂等键核对回执，未查到回执不能证明邮件未提交。

## 文档导航

| 任务       | 中文指南                                                                             | 英文参考                                                                  |
| ---------- | ------------------------------------------------------------------------------------ | ------------------------------------------------------------------------- |
| 接入服务   | [邮件 API 与回调](docs/zh-CN/api.md)                                                 | [完整 API 契约](docs/API.md) · [示例](examples/)                          |
| 部署与维护 | [生产部署](docs/zh-CN/deployment.md) · [升级](docs/zh-CN/deployment.md#升级现有部署) | [部署](docs/DEPLOYMENT.md)                                                |
| 日常运维   | [运行与恢复](docs/zh-CN/operations.md)                                               | [操作手册](docs/OPERATIONS.md) · [投递诊断](docs/MAIL_DIAGNOSTICS.md)     |
| 内容安全   | [附件、正文与阅读会话](docs/zh-CN/api.md#附件与阅读会话)                             | [附件安全](docs/ATTACHMENT-SAFETY.md) · [邮件阅读器](docs/MAIL_READER.md) |
| 参与开发   | [架构与贡献](docs/zh-CN/contributing.md)                                             | [架构](docs/ARCHITECTURE.md) · [贡献指南](CONTRIBUTING.md)                |

请按[安全政策](SECURITY.md)私下报告漏洞，并遵守[行为准则](CODE_OF_CONDUCT.md)。本项目采用 [MIT 许可证](LICENSE)。
