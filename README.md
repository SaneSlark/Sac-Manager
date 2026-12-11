# SacManager 地动仪数据采集系统

[![CI](https://github.com/SaneSlark/Sac-Manager/actions/workflows/SacManager.yml/badge.svg)](https://github.com/SaneSlark/Sac-Manager/actions/workflows/SacManager.yml)

`SacManager` 是一个单文件的地动仪数据采集服务：直接订阅现场 MQTT Broker，在内存中解码波形并按样本时间写入 SAC，同时提供 Vue 管理台用于查看采集健康、台站状态、归档文件和系统设置。它不需要额外的采集程序，也不需要外部数据库。

- **直采入库**：MQTT 回调只把报文复制进内存队列，归档协程负责解码与写盘，慢磁盘不会阻塞收包。
- **完整 SAC**：按小时、台站、分量、采样率合并；迟到样本回填，缺失采样点补 NaN，文件名标注缺失点数。
- **可诊断**：每分钟统计提交、解码、写入与丢弃，并按台站记录时间越界、解码失败的具体原因。
- **可扩展存储**：本地缓冲盘 + 多个 NAS/磁盘归档位置，复制校验后清理本地副本。
- **部署简单**：前端通过 Go embed 打进二进制，运行时只需要可执行文件和一个 YAML 配置。

---

## 目录结构

```text
Sac-Manager/
├── service/
│   ├── cmd/SacManager/            # 服务入口（flag: -config）
│   ├── deploy/systemd/            # systemd 单元示例
│   └── bin/                       # 构建产物（git 忽略）
├── internal/
│   ├── broker/                    # MQTT 连接、订阅与重连
│   ├── config/                    # YAML 加载、校验与原子保存
│   ├── protocol/                  # 主题/标识校验、文件 ID
│   ├── sac/                       # SAC 头解析、网格写入、重采样
│   ├── server/                    # HTTP API、文件索引、归档目标
│   ├── state/                     # SQLite 连接、WAL 检查点与回收
│   └── wave/                      # 采集队列、解码、SAC 写入、封存对账
├── web/
│   ├── src/                       # Vue 3 + Element Plus 管理台
│   ├── dist/                      # 构建产物，随仓库提交以供 go build 内嵌
│   └── assets.go                  # go:embed dist
├── configs/                       # 配置模板（实际配置 git 忽略）
├── data/                          # 运行数据：SQLite、日志（git 忽略）
├── storage/                       # 本地 SAC 缓冲目录（git 忽略）
├── .github/workflows/SacManager.yml
├── Dockerfile
├── compose.yaml
├── Makefile
└── README.md
```

`service/bin`、`data`、`storage`、`configs/server.yaml`、`configs/server.docker.yaml` 都在 `.gitignore` 中，不会被提交。

---

## 系统要求

| 组件 | 要求 |
| --- | --- |
| Go | 1.26 或更新（以 `go.mod` 为准；Docker 构建镜像使用 1.27） |
| Node.js | 22.12 或更新（仅构建前端；CI 使用 24） |
| 数据库 | 无外部依赖，使用内置 `modernc.org/sqlite` |
| MQTT Broker | 支持 MQTT 3.1.1/5.0 与持久会话，例如 EMQX、Mosquitto |

运行阶段只需要二进制文件和配置文件；Node.js 与 Go 仅在构建时需要。

---

## 快速开始

### 1. 准备配置

```sh
cp configs/server.example.yaml configs/server.yaml
```

编辑 `configs/server.yaml`，至少填写：

- `webadmin.username`、`webadmin.password`：管理台登录账号。
- `direct.mqtt.broker`、`direct.mqtt.username`、`direct.mqtt.password`：Broker 地址和订阅账号。
- `database`、`storage`：SQLite 文件和 SAC 缓冲目录。

YAML 中的相对路径以**配置文件所在目录**为基准解析；`archive_targets` 必须使用绝对路径。

### 2. 构建

```sh
make            # npm ci + 前端构建 + 当前平台二进制
```

Windows 下产物为 `service/bin/SacManager.exe`，Linux/macOS 下为 `service/bin/SacManager`。也可以手动执行：

```sh
npm --prefix web ci
npm --prefix web run build
go build -trimpath -o service/bin/SacManager.exe ./service/cmd/SacManager   # Windows
```

### 3. 运行

```sh
mkdir -p data storage
./service/bin/SacManager -config configs/server.yaml
```

Windows：

```powershell
.\service\bin\SacManager.exe -config configs\server.yaml
```

浏览器打开 `http://127.0.0.1:8080`，使用 `webadmin` 中的账号登录。

---

## Docker Compose

```sh
cp configs/server.docker.example.yaml configs/server.docker.yaml
mkdir -p data/server storage
export SAC_UID="$(id -u)" SAC_GID="$(id -g)"
docker compose up -d --build
docker compose logs -f SacManager
```

| 环境变量 | 默认值 | 说明 |
| --- | --- | --- |
| `SAC_UID` / `SAC_GID` | `1000` | 容器运行用户，需对 `storage` 有写权限 |
| `SAC_STORAGE` | `./storage` | 本地 SAC 缓冲目录（必须是已存在的宿主机路径） |
| `SAC_WEB_BIND` | `127.0.0.1` | 管理台映射到的宿主地址 |
| `SAC_WEB_PORT` | `8080` | 管理台映射到的宿主端口 |

Compose 将 `./configs` 以可写方式挂载到 `/config`（管理台保存设置时需要），SQLite 数据放在 `./data/server`。容器内配置路径固定为 `/config/server.docker.yaml`。

---

## 配置参考

### 顶层字段

| 字段 | 类型 | 默认值 | 说明 |
| --- | --- | --- | --- |
| `id` | string | `center` | 实例标识，用于 MQTT 客户端 ID `sac-direct-<id>`，同一 Broker 上需唯一 |
| `listen` | string | `127.0.0.1:8080` | 管理台与 API 监听地址 |
| `database` | string | 必填 | SQLite 文件路径，例如 `../data/manager-fresh.db` |
| `storage` | string | 必填 | 本地 SAC 缓冲目录 |
| `archive_targets` | list | `[]` | 归档位置列表，见下文 |
| `online` | duration | `60s` | 台站在线判定窗口 |
| `frame_cache_mib` | integer | `1024` | 波形缓存容量预算（MiB），在 Web 系统设置中保存后在线生效，直接编辑 YAML 则在下次启动时生效 |
| `webadmin.username` | string | 必填 | 管理台账号，不能包含 `:` |
| `webadmin.password` | string | 必填 | 管理台密码（明文保存） |

### `direct` 字段

| 字段 | 类型 | 默认值 | 说明 |
| --- | --- | --- | --- |
| `project` | string | `Default` | 直采 SAC 归属的项目 ID，首次自动创建时名称与编号相同 |
| `topics` | list | `["+/+/+/U"]` | MQTT 订阅过滤器，最多 64 个 |
| `qos` | int | `1` | 订阅请求的 QoS，只能是 0 或 1 |
| `channel_mapping` | string | `collector` | 分量映射方式：`collector` 或 `protocol` |
| `raw_layout` | string | 空 | 多分量 RAW 的默认排列：`blocked` 或 `interleaved` |
| `raw_layouts` | map | `{}` | 按 `网络号/台站组/设备号` 指定排列 |
| `max_past` | duration | `720h`（30 天） | 允许的最大时间落后，最小 1 小时 |
| `max_future` | duration | `5m` | 允许的最大时间超前，不能为负值 |
| `mqtt.broker` | string | 必填 | 例如 `tcp://192.168.1.119:1885` |
| `mqtt.username` | string | 必填 | MQTT 用户名 |
| `mqtt.password` | string | 必填 | MQTT 密码（明文保存） |

duration 使用 Go 语法：`90s`、`5m`、`24h`、`720h`。配置解析启用严格模式，拼错的字段名会导致启动失败。

全新部署请将 `database` 指向尚不存在的 SQLite 文件，并配置新的 `storage` 目录。首次启动会初始化数据库和文件索引，默认采集项目为 `Default`。

### 归档位置

```yaml
storage: /data/sac-buffer
archive_targets:
  - id: nas-east
    path: /mnt/nas-east/sac
    min_free_gib: 100
  - id: nas-west
    path: /mnt/nas-west/sac
    min_free_gib: 100
```

- 最多 32 个位置，`id` 不能重复，路径必须为绝对路径。
- 归档路径不能与 `storage` 或其他归档路径重叠。
- `min_free_gib` 是继续向该位置转存所需的最低剩余空间，`0` 表示不限制。
- 在管理台保存归档位置后，服务会在当前转存批次结束后切换到新配置。已转存的文件仍从原位置读取。本地缓冲路径和迟到补写窗口在服务重启后生效。

### 完整示例

```yaml
id: SacManager
listen: 127.0.0.1:8080
database: ../data/manager-fresh.db
storage: ../storage
online: 60s
frame_cache_mib: 1024

webadmin:
  username: admin
  password: "change-me"

direct:
  project: Default
  raw_layouts: {}
  mqtt:
    broker: tcp://192.168.1.119:1885
    username: data-sub
    password: "change-me"
  topics:
    - "+/+/+/U"
```

---

## 工作流程

```text
MQTT Broker
    │  QoS 0/1 报文
    ▼
paho 回调 ──► 内存队列（128 MiB） ──► 归档协程
                                      ├─ MiniSEED 3 / Steim-2 / RAW24 解码
                                      ├─ 时间窗口与台站信息校验
                                      ├─ SAC 写入、补 NaN、整点封存
                                      └─ SQLite 索引 + bbolt 文件目录
浏览器 ──► Gin API + 内嵌前端 ──► SAC 下载 / 波形预览
```

### MQTT 订阅

- 主题格式为 `网络号/台站组/设备号/U`，前三段为十六进制，长度上限分别为 2、4、8 个字符，大小写不敏感。
- 默认订阅 `+/+/+/U`；如现场主题带 `ide/` 前缀，服务会自动兼容旧格式，但新配置无需再订阅该前缀。
- 客户端 ID 为 `sac-direct-<id>`，使用持久会话。断线重连后 Broker 会重投未确认的 QoS 1 消息。
- `direct.qos` 只影响订阅请求。若发布端使用 QoS 0，Broker 不会重传，可靠性由本服务的落盘行为保证。

### 解码与校验

- 支持 MiniSEED 3（Steim-2 压缩）和 RAW24 波形帧，校验帧头、CRC32C 与采样时间。
- 设备命令帧（`0x58`）不含样本，直接忽略。
- 样本时间必须落在 `[接收时间 - max_past, 接收时间 + max_future]` 内，否则记为 `stale`（时间越界）。
- 时间戳年份或日期无效时记为 `invalid`（格式错误），并保存具体原因。
- 多分量 RAW 可通过 `raw_layouts` 指定 `blocked`/`interleaved`；未配置排列的报文暂存在 SQLite，配置后重启即可补写。

### SAC 写入与封存

- 目录按北京时间组织，文件名格式：

  ```text
  storage/YYYY-MM-DD/HH/YYYYMMDD.HHmmss_<台站>_<分量>_<采样率>Hz_<每小时点数>_<缺失点数>.sac
  ```

  示例：`storage/2026-12-10/13/20261210.130000_1A18004A_EHZ_1000Hz_3600000_325632.sac`

- 当前小时的文件在封存前不带缺失后缀，封存后追加 `_<缺失点数>`；完整小时的缺失点数为 `0`。
- SAC 头中的时间使用 UTC，目录与文件名使用北京时间。
- 同一台站、分量、采样率共用一个文件；迟到样本按时间戳回填，缺失位置写 NaN，整点后补齐尾部到完整小时点数。
- 每个文件最多每 5 秒执行一次 `fsync`，新建文件立即同步；进程崩溃不会丢失已提交的归档数据，断电最多丢失最后 5 秒。
- 封存至少等待整点后两分钟，并在采集积压超过 32 MiB 时让出资源。

### 可靠性与队列

- MQTT 回调只做内存拷贝，不读磁盘、不等 SAC 写入，避免回调阻塞导致 Broker 为所有台站丢弃 QoS 0 报文。
- 内存队列容量 128 MiB（约 70 秒满速流量）。队列满时按 `dropped` 计数丢弃并告警，不会静默丢失。
- 正常关闭请调用 `POST /api/admin/shutdown`：先停止接收、排空队列、刷盘后退出。
- 进程被强杀或崩溃会丢失尚未归档的内存队列（通常不足 1 秒）；Broker 在服务离线期间丢弃的 QoS 0 报文无法恢复。

### 外部文件与删除

- 将外部 SAC 放入 `storage/_import/`，后台会增量索引；台站属于哪些项目，文件就归入哪些项目。
- 手动删除已封存文件后，后台会分批复核并清理索引与统计；采集积压超过 32 MiB 时复核顺延。
- 实时写入中的文件、正在重新封存的文件不会被复核删除。

---

## 管理台

| 页面 | 内容 |
| --- | --- |
| 运行总览 | MQTT 状态、在线台站、采集健康趋势、被丢弃帧台站及详情、最近 7 天归档量 |
| 项目管理 | 新建和编辑项目、删除普通项目、维护项目台站与台站显示名。普通项目可改编号，删除项目会保留已有 SAC 文件及下载链接 |
| 台站状态 | 在线台站、最近采样时间、项目归属 |
| SAC 文件 | 按日期/关键字/项目检索 SAC，下载、单文件波形、多文件分页对比（共享时间轴） |
| 系统设置 | 存储路径、归档位置、空间与数据库占用、迟到补写窗口、MQTT 连接与订阅主题 |

### 采集健康

每分钟把以下指标写入 `wave_ingest_stats`，台站级丢弃原因写入 `wave_ingest_station_stats`（保留 24 小时）：

| 指标 | 含义 |
| --- | --- |
| `submitted` | 收到的报文数 |
| `decoded` | 成功解码的报文数 |
| `written` | 已写入 SAC 并提交索引的报文数 |
| `invalid` | 解码失败或时间戳无效的报文数 |
| `stale` | 超出 `max_past`/`max_future` 时间窗口的报文数 |
| `dropped` | 内存队列满而丢弃的报文数 |
| `acks_dropped` | QoS 1 回执失败或超时的数量 |
| `layout_deferred` | 因 RAW 排列未知而暂存的数量 |
| `layout_overflow` | 暂存区满后丢弃的数量 |
| `queue_bytes` | 当前队列字节数 |
| `push_max_ms` / `push_wait_ms` | 入队耗时峰值 / 等待锁耗时峰值 |
| `sac_write_failures` | 单文件重试后仍失败的次数 |
| `read_gap_max_ms` | 相邻两次报文进入采集提交逻辑的最大间隔 |
| `arrival_gaps` / `arrival_max_ms` | 同一主题到达间隔异常次数 / 最大间隔 |

- `GET /api/ingest/health` 返回最近 60 分钟趋势、最新一分钟计数、最近 10 分钟丢弃最多的台站及详情。
- 上一分钟 `dropped > 0` 时页面显示红色告警；`queue_bytes ≥ 64 MiB` 或 `push_max_ms ≥ 500 ms` 时显示黄色提示。
- “详情”列给出最近一次丢弃原因，例如：

  ```text
  时间越界：时间落后 172.3天（2026-06-20 22:30:28.751）
  解码失败：采样时间无效（2000-11-14 00:00:51.542437000）
  ```

- `stale` 集中在个别台站，通常是该台站时钟偏差；`invalid` 中年份异常通常是台站 RTC/GNSS 未同步，需要台站侧校时。

至少 8 个台站在同一 100 ms 采样区间出现短缺口时，日志会输出 `SAC shared gap` 和 `MQTT gap timeline`。这记录的是写入时观察到的缺口，迟到报文仍可回填。两条日志都包含北京时间。时间线以约 100 ms 为间隔，记录连接读到的字节数、完整 MQTT PUBLISH 数、回调次数及耗时、入队和出队数量、队列拒收、写入数量及队列积压。应用层读包时间可以与 Broker 发送日志或抓包时间对齐。入队后的台站在线统计由独立任务处理，统计任务积压时会单独记录 `MQTT station activity updates skipped`。

`SAC gap frame coverage` 对其中最多五个台站给出通道、采样率和连续缺口位置，并记录该范围内可在 MQTT 报文头、入队、解码和 SAC 写调用中找到的采样点数。逐帧诊断使用限量内存，报文回调只复制固定头部，记录落后或溢出时日志会显示积压和丢弃计数。判定某帧未收到前，需要核对诊断历史覆盖范围和这些计数。

通过解码和时间检查的原始报文会继续留在本进程的回查缓存中。缓存按需增长，容量预算默认为 1 GiB，满后按接收顺序淘汰最早的报文和索引。SAC 实时写入或封包扫描发现缺口后，后台按台站、分量、采样率和位置查询缓存，并将找到的原始样本交回同一个写入器补缺。日志中的 `frame_cache_bytes` 和 `frame_cache_packets` 分别记录缓存用量和报文数，`frame_cache_replayed_windows` 记录成功重放的样本区间数，`frame_cache_gap_dropped` 记录补写通知溢出数。缓存只在进程运行期间有效。

周期巡检每 5 秒分批调度一个已经稳定的接收窗口，由只读任务检查近期 SAC 的实际样本，包括写入时未报告的内部缺点。实时队列积压时巡检暂停，发现缺口后走同一个缓存补写流程。日志 `SAC periodic cache audit` 记录已检查窗口、发现的缺口、读取失败和积压溢出数，`frame_cache_span_seconds` 是当前缓存中最早到最新报文的接收时间跨度。

Web「采集健康」的波形缓存区显示当前用量、实际留存、报文数、每分钟淘汰和回补区间，并绘制最近 60 分钟的占用与留存趋势。缺失的统计分钟用斜纹标记。

---

## HTTP API

所有 `/api/*` 接口使用 HTTP Basic 认证，账号为 `webadmin`。`/healthz` 无需认证。

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/healthz` | 存活检查，返回 `{"ok":true}` |
| GET | `/api/session` | 校验凭据，成功返回 204 |
| POST | `/api/admin/shutdown` | 优雅停机（排空队列后退出） |
| GET | `/api/mqtt/status` | 连接与订阅状态 |
| GET | `/api/stations/live` | 在线台站 |
| GET | `/api/overview` | 总览统计与最近 7 天归档量 |
| GET | `/api/ingest/health` | 采集健康趋势与丢弃详情 |
| GET | `/api/projects` | 项目列表与文件统计 |
| PUT | `/api/projects/:id` | 新建或更新项目。提供 `new_id` 可修改已存在的普通项目编号，提供 `create_only: true` 可防止覆盖同编号项目 |
| DELETE | `/api/projects/:id` | 删除普通项目，保留已有 SAC 文件。默认采集项目不可删除或改编号 |
| GET | `/api/projects/:id/stations` | 项目台站 |
| PUT | `/api/projects/:id/stations/:station` | 新增或更新项目台站 |
| GET | `/api/stations` | 台站列表 |
| GET | `/api/stations/projects` | 台站与项目对应关系 |
| GET | `/api/storage` | 存储、归档位置、数据库与待处理统计 |
| GET | `/api/settings` | 读取可编辑设置 |
| PUT | `/api/settings` | 保存设置（返回 `restart_required`） |
| GET | `/api/files` | 检索 SAC，见下表 |
| GET | `/api/files/:id/download` | 下载 SAC |
| GET | `/api/files/:id/waveform` | 波形 JSON，可选 `interval_ms`、`sampling=decimate\|extrema` |

`GET /api/files` 参数：

| 参数 | 默认值 | 说明 |
| --- | --- | --- |
| `from` / `to` | 最近 7 天 | 北京时间日期 `YYYY-MM-DD`，单次最多 31 天 |
| `q` | 空 | 按文件名或台站搜索 |
| `project` | 空 | 按项目过滤 |
| `limit` | `50` | 1–1000 |
| `cursor` | 空 | 上一页响应中的 `next_cursor` |

示例：

```sh
curl -u admin:secret http://127.0.0.1:8080/api/ingest/health
curl -u admin:secret "http://127.0.0.1:8080/api/files?from=2026-12-01&to=2026-12-10&q=1A18&limit=20"
```

---

## 部署

### Linux systemd

`service/deploy/systemd/SacManager.service` 假定：

- 二进制：`/opt/SacManager/bin/SacManager`
- 配置：`/etc/SacManager/server.yaml`
- 运行用户：`sacmanager`

```sh
sudo useradd --system --home /opt/SacManager --shell /usr/sbin/nologin sacmanager
sudo install -d -o sacmanager -g sacmanager /opt/SacManager/bin /etc/SacManager
sudo install -m 0755 service/bin/SacManager /opt/SacManager/bin/SacManager
sudo install -m 0640 -o sacmanager -g sacmanager configs/server.yaml /etc/SacManager/server.yaml
sudo install -m 0644 service/deploy/systemd/SacManager.service /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable --now SacManager
```

停止服务优先调用优雅停机接口，再执行 `systemctl stop`，避免丢弃内存队列。

### Windows

```powershell
.\service\bin\SacManager.exe -config configs\server.yaml
```

仓库未内置 Windows 服务包装。需要开机自启时，可用“任务计划程序”或 NSSM 把上述命令注册为服务，并确保工作目录为仓库根目录或使用绝对配置路径。

### 发布与跨平台构建

在 GitHub Actions 中运行 `SacManager` 工作流并填写 `vX.Y.Z`。测试和构建通过后，工作流会创建 GitHub Release 及对应标签。附件包含 Windows amd64、Linux amd64、Linux arm64 二进制、Linux amd64 Docker 镜像和 SHA-256 校验文件。同一个 Docker 镜像会发布到 GitHub Packages，最新正式发行版也会更新镜像的 `latest` 标签。

从 GitHub Packages 拉取镜像并用 Docker Compose 启动。以下命令以 `v1.0.1` 为例。

```sh
docker pull ghcr.io/saneslark/sac-manager:v1.0.1
SAC_IMAGE=ghcr.io/saneslark/sac-manager:v1.0.1 docker compose up -d --no-build
```

也可以下载 Release 附件，导入镜像后启动。

```sh
docker load -i SacManager-docker-linux-amd64.tar.gz
SAC_IMAGE=sacmanager:v1.0.1 docker compose up -d --no-build
```

```sh
make release
```

生成：

- `service/bin/SacManager.exe`（Windows amd64）
- `service/bin/linux-amd64/SacManager`
- `service/bin/linux-arm64/SacManager`

三个产物都内嵌同一份 `web/dist`，部署时只需拷贝对应二进制和配置。

---

## 运行与容量

### 磁盘占用

- 1000 Hz 单分量台站每小时约 14.4 MB（3600 秒 × 4 字节 + 头），每天约 345 MB。
- 500 台 1000 Hz 台站持续采集约 7–8 GB/小时、170 GB/天，规划缓冲盘时必须按 `max_past` 窗口计算。
- 本地 `storage` 至少要容纳 `max_past` 窗口内的波形和归档故障期间的积压；归档位置只在 `max_past + 2 小时` 之后才开始转存。
- 磁盘可用空间低于 10% 时，存储页面显示提示。

### 归档位置

- 每个位置独立转存，空间不足或不可访问时文件保留在本地并等待重试。
- 服务启动或归档位置配置切换后立即检查。每轮结束后间隔一小时再检查；有积压时，同一轮内分批转存并在写入前核对可用空间。
- 复制后校验 SHA-256，写入位置索引，再清理本地副本；文件 ID 保持不变，下载与波形预览不受影响。
- 新转存的文件沿用它在本地缓冲目录下的相对路径。常规 SAC 文件的路径为 `YYYY-MM-DD/HH/原文件名.sac`，日期和小时使用北京时间。目标已有同名文件时，内容一致可复用，内容不一致会保留本地副本并报告冲突。已有归档仍使用原索引路径。
- 首次使用前确认 NAS 已挂载且服务账号可读写。服务会写入 `.sac-archive-volume` 标识，标识丢失时暂停该位置的转存。
- SQLite、WAL 与 `.bolt` 文件目录必须留在采集服务器本地磁盘，不能放在 NAS 上。

### 索引与日志

- Web 文件列表、下载和波形预览读取数据库旁的 `<database>.bolt` 轻量索引（例如 `manager-fresh.db.bolt`），索引由 SQLite 变更异步更新。
- SQLite WAL 达到 32 MiB 时尝试截断；达到 128 MiB 且回收受阻时输出告警。
- 日志输出到 stdout/stderr，建议由 systemd/journald、Docker 或重定向文件收集。

---

## 构建、测试与 CI

```sh
npm --prefix web ci
npm --prefix web run build
go build ./...
go vet ./...
go test ./...
```

`make test` 会先构建前端再执行 `go test ./...`。

CI 工作流为 [`.github/workflows/SacManager.yml`](.github/workflows/SacManager.yml)，使用 Go 1.27.5 和 Node 24，依次执行 `npm ci`、前端构建、`go build`、`go vet`、`go test`。

前端构建约定：

- 产物文件名固定为 `assets/index.js`、`assets/index.css`、`assets/dialog.js`、`assets/wave-chart.js`，不带内容哈希。
- JavaScript 和 CSS 均以可读的多行格式输出。
- 服务端对静态文件返回 `Cache-Control: no-cache`，升级后浏览器会重新校验资源。
- `web/dist` 随仓库提交，保证没有 Node.js 的环境也能直接 `go build`。

---

## 常见问题

### MQTT 显示未连接

- 返回码 `5`（Not authorized）：检查 `direct.mqtt.username/password`，以及 Broker 的 ACL 是否允许订阅配置的主题。
- 连接超时但主机 `ping` 正常：检查 Broker 端口、防火墙、VPN 和端口映射；服务会自动重连。
- 订阅后没有数据：确认主题过滤器与现场主题层级一致，例如 `+/+/+/U` 对应 `A/1A18/1A18004A/U`。

### 时间越界（stale）

- 详情会给出偏差方向和样本时间，例如“时间越界：时间落后 172.3天（2026-06-20 22:30:28.751）”。
- 多为台站时钟未校准或 RTC 电池失效；先在台站侧校时。
- 确需接收历史积压时，可临时增大 `max_past`（最小 1 小时），但会延长保留窗口并增加磁盘占用。

### 格式错误（invalid）

- 详情显示“采样时间无效（2000-…）”通常是台站 RTC/GNSS 未同步，年份超出可接受范围，需要在台站侧修复。
- 显示 `instrument frame checksum mismatch` 表示报文校验失败，检查链路质量、串口/网络丢包或设备固件。
- 大量同类错误集中在一个台站时，优先排查该台站，不影响其他台站采集。

### 丢弃（dropped）或归档落后

- `dropped > 0` 表示内存队列已满：检查 `storage` 磁盘是否写满、NAS 是否掉线、单文件写入是否持续失败。
- `queue_bytes` 持续升高或 `push_max_ms` 超过 500 ms 时，页面显示黄色提示；优先恢复磁盘性能。
- `sac_write_failures > 0` 表示某个 SAC 文件在本轮写入中失败。其他台站继续写入，可检查对应路径权限与磁盘错误。
- 成功入队的 QoS 0 报文遇到 SAC 写入失败时会进入独立的补写队列，上限 16 MiB。实时积压较低时按小批次重试。采集日志记录 `sac_retry_pending`、`sac_retry_bytes`、`sac_retry_recovered` 和 `sac_retry_dropped`。队列满或停机时仍无法写入的报文会计入丢弃。

### 页面无法登录或接口 401

- 确认使用 `webadmin` 中的账号；修改配置后需重启服务。
- `/healthz` 不需要认证，可用于区分“服务未启动”和“认证失败”。

### 端口被占用

`listen` 默认 `127.0.0.1:8080`。修改配置后重启；对外提供服务时建议放在反向代理之后，并保持 Basic 认证。

### 升级后页面样式或脚本异常

前端资源使用固定文件名，服务端返回 `no-cache`。若浏览器仍使用旧缓存，强制刷新一次（Ctrl+F5）即可。

---

## 已知限制

- 内存队列不落盘：进程崩溃或断电会丢失尚未归档的报文；需要严格不丢数据时，应让发布端使用 QoS ≥ 1 并保证服务优雅重启。
- 采集端不修复台站时间：年份错误或严重偏差的数据会被拒绝并记录原因，需要台站侧校时。
- 归档位置只做复制校验与本地清理，不提供跨位置去重或回迁工具。
