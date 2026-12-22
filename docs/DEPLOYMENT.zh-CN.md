# Sonaops Envoy Docker 部署

Compose 项目 `sonaops-envoy` 统一使用镜像 `sonaops-envoy:production`。生产环境包含 Web、Worker 和一次性数据库迁移三个容器任务，统一加入
`sonaops-envoy-network` bridge 网络；PostgreSQL 和 R2 使用外部服务。
以下命令以源码目录所有者执行，示例已为每条 Docker 命令加上 `sudo`。
`cd`、Git、源码检查脚本以及整段 `&&` 命令链前都不要加 `sudo`；`cd` 是 Shell 内置命令，`sudo cd` 会报错。
如果当前用户已具有 Docker 权限，可以只省略 Docker 命令前的 `sudo`。

现有部署升级与 Compose 文件纳入版本管理的步骤见 [RELEASE_V1.md](RELEASE_V1.md)。

## Compose 项目切换

旧项目 `envoy` 迁移到 `sonaops-envoy` 时执行一次。Docker 会将两者视为独立项目。
即使新 Web 因 6178 端口冲突启动失败，新 Worker 仍可能与旧 Worker 同时消费队列。

1. 确认新仓库的 `main` 已包含审核后的发布版本。用 `sudo docker compose ls` 核对旧项目名和配置文件，
   记录运行版本，暂停自动部署和自动拉起任务。保留旧源码和镜像，备份 PostgreSQL、对象存储和密钥。
2. 按第 2 节准备新源码。将现有生产配置安全复制到 `/data/sonaops-envoy/.env.production`，权限设为 600。
   保持数据库、队列、对象前缀、加密密钥、域名与端口不变。清除项目名覆盖配置，检查新网络与外部依赖的连通性。
   先检查源码和 Compose 配置并构建 Web，暂不启动容器。
3. 暂停入口和新提交，排空在途任务，停止所有旧 Web 和 Worker。以下命令在旧生产目录使用原 Compose 文件执行。
   如曾覆盖项目名，请将 `envoy` 改成实际旧项目名。

```bash
sudo docker compose -p envoy stop web worker &&
sudo docker compose -p envoy ps -a &&
sudo docker ps --filter publish=6178
```

4. 确认所有主机上的旧 Worker 均已停止、6178 端口已释放，再到新目录按第 4 节执行迁移、启动和健康检查。
   更新部署任务、监控及外部网络连接。确认只有新 Worker 在消费、队列推进正常后再恢复流量。
5. 若切换失败，先停新项目。仅当数据库和配置仍兼容时才可重新启动旧项目，否则保持停流并按数据库恢复方案处理。
   切换期间禁止使用 `down -v`，验收后再退役旧容器。

## 1. 环境要求

服务器需要安装：

- Git
- Docker Engine
- Docker Compose v2

检查版本：

```bash
git --version
sudo docker --version
sudo docker compose version
```

## 2. 拉取源码

首次部署：

```bash
git clone --branch main https://github.com/sonaops-dev/sonaops-envoy.git /data/sonaops-envoy &&
cd /data/sonaops-envoy
```

如果源码已经存在：

```bash
cd /data/sonaops-envoy &&
git switch main &&
git pull --ff-only &&
sh scripts/check-deployment-source.sh
```

## 3. 配置环境变量

新安装只需创建一个生产环境配置文件。

```bash
cp .env.example .env.production &&
chmod 600 .env.production
```

直接使用仓库中的 docker-compose.yml。Web、Worker 和迁移容器统一读取 .env.production。
Web、Worker 和迁移共用一个 DATABASE_URL。该账号需具有升级已有结构的权限。还需填写公开 HTTPS 域名、管理员登录信息、Session Secret、
KEK 密钥环和 S3/R2 存储配置，并设置 OBJECT_STORAGE_DRIVER=s3。

已有服务器保留原 .env.production 并按需补充新配置项，保留已有加密密钥、对象前缀和数据库。
该文件继续被 Git 忽略并排除在镜像之外。本地开发从同一模板创建 .env.local。

## 4. 构建并启动

```bash
sh scripts/check-deployment-source.sh &&
sudo docker compose config --quiet &&
sudo docker compose build web &&
sudo docker compose run --rm --no-deps migrate &&
sudo docker compose up -d --no-deps --force-recreate web worker
```

此全新项目的 `db/migrations/001_initial.sql` 已包含完整应用结构和出站变更流。后续结构变更追加连续版本 SQL，并在 `db/migrations/checksums.json` 登记 SHA-256。
修改类型化定义、数据库行为或英文业务备注后，执行 `pnpm db:generate` 更新 `db/schema.sql`，执行 `pnpm db:check` 验证；生成器不改写迁移文件，并拒绝缺表、缺字段或空备注的输出。

迁移在同一个事务与 advisory lock 下验证已执行版本的完整 catalog、校验 checksum、应用缺少版本并核对目标快照。执行记录写入 `envoy_meta.migrations`，BullMQ 单独维护其内部结构。
统一 V1 使用有序迁移原地升级生产数据库并保留历史数据。非空但没有迁移记录的数据库会被拒绝。不得为 API 归并重建生产库。SQL 失败、结构漂移或 checksum 不符会拒绝执行并回滚，不会自动修复或清库。

未来执行需要表锁的迁移前，先备份并停止、排空 Web/Worker 写入；遇到锁冲突时排空写入后重试。
迁移成功后再启动对应 Web/Worker，健康检查与 Worker 启动要求迁移记录达到当前版本。

Compose 默认只将服务绑定到本机 `127.0.0.1:6178`。请在同一主机上配置 HTTPS 反向代理，不要直接将 Compose 端口暴露到公网。
健康检查：

```text
http://127.0.0.1:6178
```

会话 Cookie 会按浏览器访问协议自动设置；通过 HTTPS 反向代理部署时，请转发 `X-Forwarded-Proto`。公网环境必须使用
HTTPS。

查看状态和健康检查：

```bash
sudo docker compose ps
curl --fail http://127.0.0.1:6178/api/health
```

## 5. 更新版本

```bash
cd /data/sonaops-envoy &&
git switch main &&
git pull --ff-only &&
sh scripts/check-deployment-source.sh &&
sudo docker compose config --quiet &&
sudo docker compose build web &&
sudo docker compose run --rm --no-deps migrate &&
sudo docker compose up -d --no-deps --force-recreate web worker
```

命令用 `&&` 串联，源码检查、配置检查、构建或迁移失败就停止，不会继续替换容器。
镜像只构建一次；数据库迁移或结构校验成功后才会更新 Web 和 Worker，`--no-deps` 避免重复运行迁移。

`git pull --ff-only` 可以继续使用：它更新受 Git 管理的文件，并在分支历史分叉时拒绝合并，但不会删除未跟踪文件。
Docker 的 `COPY . .` 会将未被 `.dockerignore` 排除的旧源码一并加入构建。源码检查脚本只读检查已跟踪修改和未跟踪文件，
发现差异立即拒绝部署；生产环境配置文件仍被 Git 忽略。`docker-compose.yml` 随仓库更新，修改它会被部署检查识别。
脚本不会删除文件或修改权限。应用改动应先提交到仓库，不要直接在部署目录编辑或上传覆盖源码。

### 构建仍引用已删除的旧接口

先执行 `git status --short --untracked-files=all`。`??` 表示未跟踪文件，不会由 `git pull` 清理，
`docker compose build --no-cache` 也不会删除它们。核实后只删除确认退役的精确路径，再重新运行源码检查和构建。

如果删除时报 `Permission denied`，用 `ls -ld` 检查文件及父目录权限；确需管理员权限时，对已确认路径使用
`sudo rm -- '精确的旧文件路径'`。不要用全仓库 `git clean -fdx`、`git reset --hard` 或递归修改权限来处理来源不明的差异，
以免影响服务器配置和其他本地数据。

## 6. 常用命令

```bash
# 查看容器
sudo docker compose ps

# 查看日志
sudo docker compose logs -f web
sudo docker compose logs -f worker

# 重启
sudo docker compose restart web worker

# 停止
sudo docker compose down
```

修改 .env.production 后，重新创建容器：

```bash
sudo docker compose config --quiet &&
sudo docker compose up -d --no-deps --force-recreate web worker
```

## 7. 回滚

```bash
cd /data/sonaops-envoy &&
git checkout REPLACE_WITH_PREVIOUS_COMMIT &&
source_status=$(git status --porcelain=v1 --untracked-files=all) &&
test -z "$source_status" &&
sudo docker compose config --quiet &&
sudo docker compose build web &&
sudo docker compose run --rm --no-deps migrate &&
sudo docker compose up -d --no-deps --force-recreate web worker
```

回滚只替换兼容当前数据库结构的应用代码，不会自动恢复数据库；如需恢复数据，请使用经过验证的备份恢复流程。
回滚命令直接检查 Git 状态，兼容尚未包含源码检查脚本的旧提交；检查失败时用 `git status --short --untracked-files=all` 查看差异。

默认一个 Web 与一个 Worker 的连接预算最多为 48（另留迁移、监控及余量）；增加副本时同步调整数据库连接上限。迁移命令按版本建立或升级业务结构，再调用 BullMQ 官方 API 初始化队列 schema；Web 和 Worker 不执行结构变更。R2 使用桶默认加密，不设置 AWS 专用 SSE 请求头。
