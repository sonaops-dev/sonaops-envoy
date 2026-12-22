# 邮件 API 与回调

[中文首页](../../README.zh-CN.md) · [完整英文契约](../API.md) · [运维与恢复](operations.md)

## 连接与授权

业务服务统一访问 `/api/v1`。在应用服务端配置 Envoy 地址和 Service Key。控制台的管理员密码、服务商凭据和回调签名密钥均不能代替 Service Key。

在客户端设置 `ENVOY_SERVICE_KEY` 后查询当前授权。示例使用本地 Web 地址。

```bash
export ENVOY_URL=http://localhost:6178
curl --fail-with-body "$ENVOY_URL/api/v1/capabilities" \
  -H "Authorization: Bearer $ENVOY_SERVICE_KEY"
```

- 核对 `service.id` 和 `mail.domains`。发信需要对应域名的发信权限和可用发信身份。收信需要独立开启接收权限并配置可信来源。
- 同一 Service 的有效密钥共享资源、幂等记录、游标和配额。轮换密钥不会转移归属。暂停 Service 会阻止访问。
- `GET /api/v1/openapi.json` 提供完整接口定义。下文的相对路径均以 `/api/v1` 为前缀。

## 提交和核对

将 `ENVOY_MAILBOX` 设为已授权的发件地址，将 `TEST_RECIPIENT` 设为你控制的收件地址。以下命令会真实发送一封邮件。
`order-123` 代表一个稳定的业务操作 ID，同一次操作始终使用相同的 ID 和请求内容。

```bash
node examples/service-mail.mjs send order-123 "$TEST_RECIPIENT"
```

保存回执中的 `id`，将它赋给 `MESSAGE_ID` 后查询投递状态。该接口只返回信封和收件人投递事实。

```bash
curl --fail-with-body "$ENVOY_URL/api/v1/messages/$MESSAGE_ID/observation" \
  -H "Authorization: Bearer $ENVOY_SERVICE_KEY"
```

| 结果                                               | 处理方式                                                                                                      |
| -------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| HTTP 202                                           | Envoy 已受理。检查每个收件人的状态。`accepted` 表示服务商已受理，`delivered` 表示已送达。                     |
| 429 `SERVICE_RATE_LIMITED` 或 409 `FILE_NOT_READY` | 核对原提交响应的 HTTP 状态、问题码及请求 ID。限流需遵守 `Retry-After`。再次校验权限，用原请求和原键有界重试。 |
| 409 `IDEMPOTENCY_CONFLICT`                         | 停止自动重试，检查同一键对应的请求差异。                                                                      |
| 请求超时或响应不确定                               | 用原键只读查询回执。查不到仍不能断定未提交。                                                                  |
| 收件人状态为 `unknown`                             | 查看历史尝试和诊断。人工重试可能造成重复投递，必须明确确认风险。                                              |

上面的示例把 `send:` 和操作 ID 拼成幂等键。自行接入时，使用最初提交的完整键，只放在请求头中，避免写入 URL 和日志。

```bash
curl --fail-with-body "$ENVOY_URL/api/v1/message-receipt" \
  -H "Authorization: Bearer $ENVOY_SERVICE_KEY" \
  -H "Idempotency-Key: send:order-123"
```

保留 `X-Request-ID`。排查提交失败时，可用同一 Service 查询 `GET /requests/{requestId}`。读取失败只代表本次核对失败，不能覆盖已有投递事实。详细字段见[投递诊断](../MAIL_DIAGNOSTICS.md)。

## 入站邮件与回调

服务商事件由 Envoy 接收。应用若需要即时通知，请为 Service 配置回调 URL 和独立的签名密钥。

1. 校验 `x-envoy-timestamp` 与当前 Unix 秒数的差值不超过 300 秒。使用当前回调密钥，对时间戳、英文句点和未经重新序列化的原始请求体计算 HMAC-SHA256。
2. 使用恒定时间比较验证 `x-envoy-signature` 中的 `v1=` 和小写十六进制签名。核对 `x-envoy-id` 与事件 ID。
3. 持久化事件并按事件 ID 去重后再返回 2xx。使用 Service Key 读取对应资源。参考[回调示例](../../examples/service-mail.mjs)。
4. 为 `GET /inbound-changes` 和 `GET /outbound-changes` 分别保存游标。整页持久化后再推进 `nextCursor`，包括过滤后为空的页。遇到历史缺口时先核对现有资源，再按[恢复流程](operations.md#回调与增量恢复)处理。

邮件按经过验证的信封收件人路由，应用不应根据正文或展示用的 To、Cc 推断归属。全局禁发规则由平台维护。`/suppressions` 仅允许管理本 Service 的收件人和列表规则。

## 附件与阅读会话

- [附件示例](../../examples/attachment-mail.mjs)使用 `ENVOY_SENDING_DOMAIN` 指定已授权的发件域。上传返回 201 后保存文件 ID。仅当 `usage.canSend` 为真时发送，仅当 `usage.canDownload` 为真时下载。
- 阅读入站正文使用 `POST /inbound-messages/{id}/reading-session` 和空 JSON 对象。阅读出站邮件使用 `POST /messages/{id}/reading-session`，请求体中的 `recipient` 必须是原始收件地址。
- 应用后端先校验操作员和邮件归属，再交换有效期 120 秒的会话。浏览器仅接收临时会话信息。不要记录会话 URL。默认禁止远程图片。
- 敏感邮件需指定 `contentPolicy: "sensitive"` 和未来 900 秒内的 `sendBefore`。请勿将秘密放入地址、引用 ID、标签或可复用附件中。详见[敏感内容契约](../API.md#sending-deadline-and-sensitive-content)。
