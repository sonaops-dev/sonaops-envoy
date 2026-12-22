# 架构与贡献指南

[中文首页](../../README.zh-CN.md) · [Contributing](../../CONTRIBUTING.md) · [Architecture](../ARCHITECTURE.md)

## 代码归属

| 位置                         | 职责                                                             |
| ---------------------------- | ---------------------------------------------------------------- |
| `src/app`、`src/server`      | Next.js 页面、会话和 HTTP 适配。业务规则交给所属模块。           |
| `src/modules`                | 服务身份、域名绑定、收发、回调、附件、内容清理与阅读等业务模块。 |
| `src/integrations/providers` | 服务商协议、验签和传输适配。对外 API 使用统一结构。              |
| `src/platform`               | 数据库、加密、队列与对象存储等基础设施。                         |
| `src/worker`                 | 用持久化任务标识调用业务用例，处理投递和恢复。                   |

模块通过 `public.ts` 提供服务端能力，通过 `contracts.ts` 提供可在浏览器使用的类型。事务边界由应用层决定，SQL、行锁和数据库字段映射放在仓储实现中。Worker 使用的共享代码不能依赖 Next.js 会话或 `server-only`。

## 开发与验证

先按[本地启动](../../README.zh-CN.md#本地启动)准备环境。`pnpm test:unit` 可离线验证纯逻辑和模拟服务商协议。完整测试需要将 `TEST_DATABASE_ADMIN_URL` 指向可创建和删除临时数据库的专用 PostgreSQL 实例。禁止使用生产数据库。

```bash
pnpm architecture:check
pnpm db:check
pnpm i18n:check
pnpm lint
pnpm typecheck
pnpm test:unit
pnpm test
pnpm build
```

修改数据库时保留所有已执行迁移的原始字节，新增连续编号 SQL 和 SHA-256 记录。同步类型定义与英文数据库注释，运行 `pnpm db:generate` 和 `pnpm db:check`。验证空库初始化、有数据升级、重复执行、漂移拒绝和失败回滚。

修改控制台时同步中英文文案，在窄屏和桌面检查键盘操作、空状态、错误提示和敏感内容。测试发送只使用受控地址。确认重复点击不会重复发送、结果未知时提示风险、回调重放明确列出范围。完整检查项见[控制台验收](../../CONTRIBUTING.md#console-acceptance-checks)。

## 提交与反馈

涉及 API、持久化、服务商或部署方式的改动请先开 Issue 讨论。提交 PR 时写明行为变化、测试结果、配置及恢复步骤。请遵守[行为准则](../../CODE_OF_CONDUCT.md)，尊重其他参与者并保护私人信息。

发现安全问题时，请使用 GitHub 仓库 Security 页的私密报告渠道。如果该功能尚未开启，只公开询问私下联系方式。请勿在公开 Issue 中披露漏洞细节、真实地址、邮件原文、密钥或原始回调。详见[安全政策](../../SECURITY.md)。
