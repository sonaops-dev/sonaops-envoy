# 部署 Sonaops Envoy

[中文首页](../../README.zh-CN.md) · [Deployment](../DEPLOYMENT.md) · [运维与恢复](operations.md)

Docker Compose 项目 `sonaops-envoy` 使用同一份 `sonaops-envoy:production` 镜像，在 `sonaops-envoy-network` 网络运行 Web、Worker 和一次性数据库初始化任务。PostgreSQL 与对象存储单独部署。

已有实例请直接查看[升级现有部署](#升级现有部署)或[仅更新配置](#仅更新配置)。

## 环境要求

- Linux、Git、Docker Engine、Docker Compose v2、curl 和 OpenSSL。
- PostgreSQL 14 或更高版本。使用直连或会话级连接池，Worker 的 `LISTEN` 需要稳定会话。初始化账号须可创建 schema、应用对象和 BullMQ 表。
- 所有容器均可访问的 S3 兼容存储桶，以及由反向代理提供的公网 HTTPS 地址。
- 开启恶意软件扫描时，准备可通过内网访问且病毒库已更新的 ClamAV 服务。

## 首次部署

使用源码目录所有者执行 Git 和文件操作。示例仅对 Docker 命令使用 `sudo`。

```bash
git clone --branch main https://github.com/sonaops-dev/sonaops-envoy.git /data/sonaops-envoy
cd /data/sonaops-envoy
cp .env.example .env.production
chmod 600 .env.production
```

对照[配置模板](../../.env.example)编辑 `.env.production`。

| 配置                                                                      | 要求                                                                                                         |
| ------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| `DATABASE_URL`                                                            | 各容器可访问的独立 PostgreSQL 数据库。容器内的回环地址指向容器自身。                                         |
| `ENVOY_PUBLIC_URL`                                                        | 公网 HTTPS 地址。反向代理转发至 `127.0.0.1:6178`。只有可信代理会覆盖转发头时才能开启 `ENVOY_TRUST_PROXY`。   |
| `ENVOY_ADMIN_EMAIL`、`ENVOY_ADMIN_PASSWORD`                               | 控制台管理员凭据。服务商密钥在控制台内管理。                                                                 |
| `ENVOY_SESSION_SECRET`                                                    | 使用 `openssl rand -hex 32` 生成独立随机值。                                                                 |
| `ENVOY_KEK_BASE64`、`ENVOY_KEK_VERSION`                                   | 首次安装时使用 `openssl rand -base64 32` 生成加密密钥，单独备份各版本密钥。                                  |
| `OBJECT_STORAGE_DRIVER`、`OBJECT_STORAGE_BUCKET`、`OBJECT_STORAGE_REGION` | 驱动设为 `s3`。使用 R2 时区域设为 `auto`，填写账户端点。保持存储前缀稳定。                                   |
| `OBJECT_STORAGE_ENDPOINT`                                                 | 自定义端点需设置 `OBJECT_STORE_ACCESS_KEY_ID` 和 `OBJECT_STORE_SECRET_ACCESS_KEY`。AWS S3 可使用默认凭据链。 |

Web 与 Worker 必须使用相同的[附件策略](operations.md#数据保护)。不配置 `CLAMAV_HOST` 时只校验大小和摘要。远程图片默认关闭。确认可以接受追踪风险后，才能在两个进程中同时设置 `MAIL_READER_REMOTE_IMAGES=true`。

### 构建并启动

```bash
sh scripts/check-deployment-source.sh &&
sudo docker compose config --quiet &&
sudo docker compose build web &&
sudo docker compose run --rm --no-deps migrate &&
sudo docker compose up -d --no-deps --force-recreate web worker
```

源码检查会拒绝修改过的文件和未跟踪文件，请将备份放在仓库之外。一次性任务会初始化数据库、验证校验和，退出时自动删除容器。若失败，先查看输出并修复问题。

启动后执行[上线验证](#上线验证)。

## 升级现有部署

以下流程适用于单机 Compose，包含维护窗口。请在同一终端分段执行，任一步失败就停止。保留现有 `.env.production`，不要重新复制模板或生成密钥。

### 1. 确认目标版本

确认当前源码与运行版本一致。以下命令只获取并比较版本，不会切换代码或重启服务。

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

记下两个提交号。若相同，无需升级。若分支不是 `main`、工作区不干净或无法快进，先排查差异。核对目标提交的 CI 结果、发布说明、配置和迁移，确认有可恢复的备份。

### 2. 暂停写入并备份

暂停业务提交、重试和配置写入，排空在途任务。确保代理能持久保存服务商事件，或确认服务商会在维护窗口内重试。使用当前版本的 Compose 文件停止服务。

```bash
sudo docker compose stop web worker &&
sudo docker compose ps -a
```

确认没有其他 Worker 消费同一队列。备份整个 PostgreSQL 数据库（含 `bullmq` 和 `envoy_meta`）、对象存储、生产配置和所有版本的加密密钥。将备份安全保存在仓库外，并在隔离环境验证可恢复性。

### 3. 更新代码并应用配置

```bash
git merge --ff-only "$target" &&
sh scripts/check-deployment-source.sh
```

对照新版 `.env.example` 手动合并必要配置。保留数据库连接、存储桶与前缀、会话密钥和加密密钥。确认 Web 与 Worker 的存储、附件和阅读策略一致。

### 4. 构建、迁移并启动

```bash
sh scripts/check-deployment-source.sh &&
sudo docker compose config --quiet &&
sudo docker compose build web &&
sudo docker compose run --rm --no-deps migrate &&
sudo docker compose up -d --no-deps --force-recreate web worker
```

只构建一次共享镜像。迁移任务校验已执行的迁移并应用待执行项。只有迁移成功才会启动两个进程。完成[上线验证](#上线验证)后再恢复业务流量，检查积压事件和队列是否正常消化。

## 仅更新配置

仅适用于代码、镜像和数据库结构均未变化的情况。先备份并编辑 `.env.production`。变更共享策略时，先按升级步骤暂停写入、排空任务并停止两个进程。重新创建容器才能加载新环境变量。

```bash
cd /data/sonaops-envoy &&
sudo docker compose config --quiet &&
sudo docker compose up -d --no-deps --no-build --force-recreate web worker
```

## 上线验证

```bash
sudo docker compose ps -a
sudo docker compose logs --tail=100 web worker
curl --fail http://127.0.0.1:6178/api/health
curl --fail http://127.0.0.1:6178/api/health/delivery
```

确认 Web 健康、Worker 正常运行且控制台有心跳。单独验证存储访问、附件处理和受控地址的真实投递。异常时参阅[故障定位](operations.md#先定位故障阶段)。

## 升级失败与回退

- **构建或配置失败，尚未执行迁移**。修复后重新执行构建步骤。若要撤销升级，恢复原配置，执行 `git switch --detach "$previous"` 切回已记录的提交，按首次部署的构建与启动步骤恢复服务并验证。下次升级前先将部署分支恢复到实际运行版本。
- **已开始迁移或启动后验证失败**。保持业务入口关闭，停止已启动的 Web 和 Worker，保存迁移输出和日志，核对实际数据库状态。优先修复后向前部署。只有确认原版本支持当前表结构、迁移记录和队列数据时，才可按上述方法回退。禁止改写迁移或绕过校验。
- **必须恢复数据时**，先在隔离环境恢复一致的数据库、对象和密钥。按原幂等键和服务商回执核对未决发送，避免重复投递。详见[运维与恢复](operations.md)。
