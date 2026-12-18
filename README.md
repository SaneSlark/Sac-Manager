# SacManager 地动仪数据采集系统

[![CI](https://github.com/SaneSlark/Sac-Manager/actions/workflows/SacManager.yml/badge.svg)](https://github.com/SaneSlark/Sac-Manager/actions/workflows/SacManager.yml)

[下载 v1.1.1](https://github.com/SaneSlark/Sac-Manager/releases/tag/v1.1.1) · [更新日志](CHANGELOG.md) · [使用 JOPENS 采集波形](#jopens-波形采集)

`SacManager` 支持通过 MQTT 和 JOPENS SSS 实时采集地动仪波形，也可以从 JOPENS AWS 获取历史波形。服务按样本时间写入 SAC，内置 Web 管理台用于查看采集健康、台站状态、归档文件和系统设置。

**v1.1.1 已重新发布。** 已安装早期 v1.1.1 的用户请重新下载或拉取镜像。更换缓冲盘后，可在管理台[保存存储设置并恢复采集](#缓冲存储暂停与恢复)。

**从 v1.1.0 更新到 v1.1.1** 请保留原配置、数据库和存储挂载。新增队列参数可选。若使用健康检查自动重启容器，请先核对 [HTTP API](#http-api) 中的停滞告警规则。

**从 v1.0.x 更新需要全新部署。** 请保留旧程序、配置和历史数据。为新版准备独立配置目录、空数据库、本地缓冲目录和归档目录。Docker 部署请使用新的数据卷。新版不转换旧数据库，也不扫描导入外部 SAC 文件。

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

运行阶段只需要二进制文件，首次启动会自动创建配置文件；Node.js 与 Go 仅在构建时需要。

---

## 快速开始

### 1. 首次初始化

首次启动时，如果指定的配置文件和 `.bak` 备份均不存在，程序会创建配置文件和数据目录。填全 `webadmin.username` 和 `webadmin.password` 后可直接登录。

任一项缺失或为空时，服务会在日志中输出随机临时密码（`Initial admin password`）。使用已填的用户名登录，未填时使用 `admin`。登录后必须设置至少 8 位的新密码。临时密码不会写入 YAML，改密前重启会重新生成。请妥善保管配置文件和日志。

首次改密后可在 **系统设置** 中调整本地存储、MQTT 和运行参数。默认暂停 MQTT 订阅。已有配置会继续使用，文件损坏或缺少必填项时不会被默认值覆盖。需要预先配置时可参考 `configs/server.example.yaml`。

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

### 4. 管理台回归测试

完成前端构建后，在安装了 Chrome 且本机 8080 端口空闲的环境执行 `npm --prefix web run test:settings`。测试使用临时服务与数据库，覆盖首次改密、服务设置保存、JOPENS 台站筛选及手动补采时间布局。GitHub Actions 也会执行此测试和 Go 并发检测。

---

## Docker Compose

### 方式一：使用 GitHub 容器镜像（linux/amd64）

使用 GitHub Container Registry（GHCR）发布的镜像，无需克隆仓库或本地编译。在空目录中创建 `compose.yaml`：

```yaml
services:
  sacmanager:
    image: ghcr.io/saneslark/sac-manager:latest
    container_name: SacManager
    restart: unless-stopped
    init: true
    user: "1000:1000"
    stop_grace_period: 105s
    ports:
      - "8080:8080"
    volumes:
      - config:/config
      - data:/data
      - storage:/storage

volumes:
  config:
  data:
  storage:
```

在 `compose.yaml` 所在目录启动，查看首次生成的密码：

```sh
docker compose up -d
docker compose logs sacmanager
```

此示例适用于包含自动初始化功能的镜像。使用 Docker 命名卷保存配置、SQLite 数据和 SAC 文件。**已有部署请保留原有挂载**，切换为空卷不会自动迁移数据。若使用宿主机目录，请确保 UID/GID 1000 对三个目录均有写权限。

访问 `http://服务器IP:8080` 登录管理台。示例将端口绑定到所有网络接口，如仅需本机访问，请将端口映射改为 `"127.0.0.1:8080:8080"`。

更新到最新镜像：

```sh
docker compose pull
docker compose up -d
```

### 方式二：从本地源码构建

在仓库根目录使用自带的 `compose.yaml`。此方式默认将 SQLite 数据保存在 `./data/server`。切换部署方式时，请将原数据库所在目录挂载到 `/data`。

```sh
mkdir -p configs data/server storage
export SAC_UID="$(id -u)" SAC_GID="$(id -g)"
docker compose up -d --build
docker compose logs -f SacManager
```

| 环境变量 | 默认值 | 说明 |
| --- | --- | --- |
| `SAC_UID` / `SAC_GID` | `1000` | 容器运行用户，需对三个挂载目录有写权限 |
| `SAC_STORAGE` | `./storage` | 本地 SAC 缓冲目录（必须是已存在的宿主机路径） |
| `SAC_WEB_BIND` | `127.0.0.1` | 管理台映射到的宿主地址 |
| `SAC_WEB_PORT` | `8080` | 管理台映射到的宿主端口 |

Compose 将 `./configs` 以可写方式挂载到 `/config`（管理台保存设置时需要），SQLite 数据放在 `./data/server`。容器内配置路径固定为 `/config/server.docker.yaml`。

---

## 在线修改配置

在 **系统设置** 保存后自动应用，也可以直接修改当前 YAML 文件。服务监听配置文件变更，并每分钟复查一次。建议先在临时文件中完成编辑，再原子替换原文件。配置目录需要可写权限。

- **服务与账号** 可以修改管理员账号、密码、服务 ID、监听地址、数据库路径和采集参数。二进制部署的监听端口范围为 1–65535。Docker 部署保持容器监听地址不变，通过 Compose 的 `ports` 修改宿主机端口，重新创建容器后生效。
- **MQTT 设置** 中的 **测试连接** 使用临时客户端检查网络和认证。保存连接或订阅修改时，服务最多等待 12 秒确认实际会话的订阅结果。失败时恢复原设置并重新连接。清空 Broker 地址可暂停订阅。首次启动时允许 Broker 离线，后台会继续重连。
- 在线判定时长、接收时限、归档等待期和缓存容量可在管理台调整。已入队报文保留原解码规则。仅修改这些设置不会重建数据库或断开 MQTT。
- 切换数据库、缓冲目录或采集项目时会在进程内重建相关组件。切换期间部分 API 可能暂时返回 503，采集可能短暂中断，QoS 0 消息可能丢失。正在发送的下载文件不阻塞配置保存和健康检查。

### 存储保护与迁移

在 Windows 和 Linux 上，服务将本地缓冲目录的路径和存储卷信息保存在 SQLite，启动时核对挂载，运行时每分钟检查目录是否变化。启动前请确认磁盘已挂载、空间充足并且可写。

迁移已有缓冲目录时，先暂停数据源，等待写入及归档完成，将完整目录复制到目标位置，再更改缓冲路径。同一数据库在线迁移时会比对原文件和目标文件的相对路径、大小和文件内容。校验期间采集暂停，耗时取决于数据量和磁盘速度。请在迁移完成前保留原目录。若原目录为空，可直接切换到空目录。切换路径不会自动搬移数据。

### 缓冲存储暂停与恢复

如果启动时已绑定的目录缺失、不可写或存储身份不符，或运行中检测到挂载被替换，管理台会进入恢复页面。采集、补采、归档和索引清理暂停，`/healthz` 返回 HTTP 503 和 `storage` 标记。请保留原数据库及原文件，避免外部监控持续重启容器。暂停期间不能接收新数据。

登录管理台，核对当前缓冲目录后点击 **保存存储设置** 即可恢复。不需要挂回旧盘、复制文件或再次确认。当前目录必须存在且可写，允许使用空目录。如果只是临时掉盘且希望保留本地索引，请先恢复正确挂载再保存。

保存时程序分批检查数据库记录对应的本地文件，清理缺失文件的索引、小时记录和无效路径预留。仍在本地的文件及已转存的归档记录保留。不会删除旧盘文件，也不会扫描导入外部 SAC。挂载在核对期间发生变化、文件不可访问或数据库出错时，索引和绑定更新会一起回滚。

暂停期间可登录、首次改密或正常停机。若直接修改了 YAML，请核对配置后重启服务。

### 配置保存与恢复

- 主配置为 `server.yaml`，同目录的 `server.yaml.bak` 只保留上一份有效服务配置。两份 YAML 均可能包含密码，请限制访问权限并整体持久化配置目录。
- Web 保存时先校验并尝试应用，成功后备份旧配置、原子替换主文件。应用失败时恢复原设置。运行中直接修改 YAML 失败时，服务尝试还原当前有效文件。错误写入服务日志。
- 启动时主文件缺失或 YAML 校验失败，会尝试从 `.bak` 恢复。端口被占用时启动失败，缓冲存储异常时进入恢复页面，两种情况均不会回退到旧数据目录。
- 修改数据库、缓冲路径或监听地址时，管理台会显示原值和新值供确认。状态栏会显示未保存、应用中、已生效或失败。外部 YAML 校验失败时请检查服务日志。
- 管理台保存时会检查配置版本。其他管理员已修改配置时，请先记下自己的修改，再放弃过期草稿，核对最新设置后重新编辑。

## 配置参考

### 顶层字段

| 字段 | 类型 | 默认值 | 说明 |
| --- | --- | --- | --- |
| `id` | string | `center` | 实例标识，用于 MQTT 客户端 ID `sac-direct-<id>`，同一 Broker 上需唯一 |
| `listen` | string | `127.0.0.1:8080` | 管理台与 API 监听地址 |
| `database` | string | 必填 | SQLite 文件路径，例如 `../data/manager.db` |
| `storage` | string | 必填 | 本地 SAC 缓冲目录 |
| `archive_targets` | list | `[]` | 归档位置列表，见下文 |
| `online` | duration | `1m` | 台站在线判定窗口 |
| `MemoryCache` | integer | `1024` | MQTT 报文回查缓存容量预算（MiB），用于补缺 |
| `mqtt_queue_mib` | integer | `128` | MQTT 接收队列容量（1–16384 MiB），可在线调整 |
| `jopens_queue_packets` | integer | `4096` | JOPENS 实时接收队列容量（1–131072 包），可在线调整 |
| `webadmin.username` | string | 未填时使用 `admin` 并要求改密 | 管理台账号，不能包含 `:` |
| `webadmin.password` | string | 未填时生成临时密码 | 管理台密码（明文保存） |

### `direct` 字段

| 字段 | 类型 | 默认值 | 说明 |
| --- | --- | --- | --- |
| `project` | string | `Default` | 直采 SAC 归属的项目 ID，首次自动创建时名称与编号相同 |
| `topics` | list | `["+/+/+/U"]` | MQTT 订阅过滤器，最多 64 个 |
| `qos` | int | `1` | 订阅请求的 QoS，只能是 0 或 1 |
| `raw_layouts` | map | `{}` | 按 `网络号/台站组/设备号` 指定 RAW24 排列，可选 `blocked` 或 `interleaved` |
| `archivetime` | duration | `24h` | 归档等待期，最小 1 小时，另加 2 小时缓冲 |
| `max_past` | duration | `720h`（30 天） | 允许的最大时间落后，最小 1 小时 |
| `max_future` | duration | `5m` | 允许的最大时间超前，不能为负值 |
| `mqtt.broker` | string | 空时暂停 | 例如 `tcp://192.168.1.119:1885` |
| `mqtt.username` | string | 启用 MQTT 时必填 | MQTT 用户名 |
| `mqtt.password` | string | 启用 MQTT 时必填 | MQTT 密码（明文保存） |

每个时长仅使用一个单位，秒用 `s`，分钟用 `m`，小时用 `h`。保存时优先使用能整除的最大单位，例如 `90s`、`90m`、`24h`、`720h`。配置解析启用严格模式，拼错的字段名会导致启动失败。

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
- 在管理台保存归档位置后，服务会在当前转存批次结束后切换到新配置。已转存的文件仍从原位置读取。本地缓冲路径、归档等待期和 MQTT 接收时限保存后自动应用。

### 完整示例

```yaml
id: SacManager
listen: 127.0.0.1:8080
database: ../data/manager.db
storage: ../storage
online: 1m
MemoryCache: 1024
mqtt_queue_mib: 128
jopens_queue_packets: 4096

webadmin:
  username: admin
  password: "change-me"

direct:
  project: Default
  archivetime: 24h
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
paho 回调 ──► 内存队列（默认 128 MiB） ──► 归档协程
                                      ├─ MiniSEED 3 / Steim-2 / RAW24 解码
                                      ├─ 时间窗口与台站信息校验
                                      ├─ SAC 写入、补 NaN、整点封存
                                      └─ SQLite 索引 + bbolt 文件目录
浏览器 ──► Gin API + 内嵌前端 ──► SAC 下载 / 波形预览
```

### MQTT 订阅

MQTT MiniSEED 分量码固定按协议解码，0 对应 EHZ，1 对应 EHN，2 对应 EHE，3 视为无效并拒绝解码。RAW 通道掩码的低三位依次对应 EHZ、EHN、EHE。

- 主题格式为 `网络号/台站组/设备号/U`，前三段为十六进制，长度上限分别为 2、4、8 个字符，大小写不敏感。
- 默认订阅 `+/+/+/U`，只处理上述四段式主题。
- 客户端 ID 为 `sac-direct-<id>`，使用持久会话。断线重连后 Broker 会重投未确认的 QoS 1 消息。
- `direct.qos` 只影响订阅请求。若发布端使用 QoS 0，Broker 不会重传，可靠性由本服务的落盘行为保证。

### 解码与校验

- 支持 MiniSEED 3（Steim-2 压缩）和 RAW24 波形帧，校验帧头、CRC32C 与采样时间。
- 设备命令帧（`0x58`）不含样本，直接忽略。
- 样本时间必须落在 `[接收时间 - max_past, 接收时间 + max_future]` 内，否则记为 `stale`（时间越界）。
- 时间戳年份或日期无效时记为 `invalid`（格式错误），并保存具体原因。
- RAW 自动处理，无需在 Web 维护排列。多分量数据优先使用 `raw_layouts` 中指定的台站排列。没有指定排列时，若两种解码结果一致或一种排列下的最大通道振幅范围小于另一种的 1/8，则采用对应结果。这是基于信号的推断，无法保证适用于所有设备。其余报文暂存在 SQLite，启动时自动尝试回放。

### SAC 写入与封存

- 目录按北京时间组织，文件名格式：

  ```text
  storage/YYYY-MM-DD/HH/YYYYMMDD.HHmmss_<台站>_<分量>_<采样率>Hz_<每小时点数>_<缺失点数>.sac
  ```

  示例：`storage/2026-12-10/13/20261210.130000_1A18004A_EHZ_1000Hz_3600000_325632.sac`

- 当前小时的文件在封存前不带缺失后缀，封存后追加 `_<缺失点数>`；完整小时的缺失点数为 `0`。
- SAC 头中的时间使用 UTC，目录与文件名使用北京时间。
- 同一台站、分量、采样率共用一个文件；迟到样本按时间戳回填，缺失位置写 NaN，整点后补齐尾部到完整小时点数。
- 每批写入按 SAC 文件合并，同步成功后提交对应的索引。QoS 1 波形报文在相关文件同步和数据库提交成功后确认，暂存的 RAW 报文在 SQLite 提交后确认。高并发采集时请关注磁盘同步延迟和队列积压。
- 封存至少等待整点后两分钟，并在采集积压超过 32 MiB 时让出资源。

### 可靠性与队列

- MQTT 回调只做内存拷贝，不读磁盘、不等 SAC 写入，避免回调阻塞导致 Broker 为所有台站丢弃 QoS 0 报文。
- MQTT 接收队列默认 128 MiB。可缓冲时长取决于实际流量。队列满时按 `dropped` 计数丢弃并告警，不会静默丢失。
- 正常关闭请调用 `POST /api/admin/shutdown`：先停止接收、排空队列、刷盘后退出。
- 断电、强制结束进程或超出停机排空时限时，尚未写稳的内存数据可能丢失；Broker 在服务离线期间丢弃的 QoS 0 报文无法恢复。

### 内存批量写入与分盘部署

MQTT 与 JOPENS 实时流各自维护接收队列和内存待写区。繁忙时合并约 4 秒的数据，同一批达到 16384 条记录或约 32 MiB 数据时提前写入。各批按小时、台站、通道和采样率合并，每组最多 64 个文件，先写入后同步。两路可以同时写入不同文件，封存和移动仍独占对应小时。

管理台的 **系统设置 → 存储设置** 可在线调整两条接收队列，缩容时保留已经排队的数据。队列、解码结果、待写数据和 `MemoryCache` 会分别占用内存。持续写入速度低于收数速度时，扩大队列只能延缓积压。

如容器的 `/data` 在 NVMe 上，`/storage` 在机械盘上，可参考以下配置片段。首次启用前先创建可写的归档子目录。已有数据请按上文的缓冲目录迁移步骤操作，保留原有数据库和采集设置。

```yaml
storage: /data/sac-buffer
archive_targets:
  - id: HDD
    path: /storage/archive
    min_free_gib: 50
direct:
  archivetime: 1h
```

归档任务额外保留 2 小时缓冲，按小时筛选已封存文件。部署时需为采集高峰、归档积压及历史补采预留空间。程序不会自动更换挂载或迁移现有目录。

### 文件索引与删除

- MQTT 和 JOPENS 采集的 SAC 文件封存时自动写入 SQLite 索引。文件列表和统计从索引读取。
- 手动删除已封存文件后，后台每轮结束后间隔 10 分钟分批复核并清理索引与统计；采集积压超过 32 MiB 时复核顺延。
- 实时写入中的文件、正在重新封存的文件不会被复核删除。

---

## 管理台

| 页面 | 内容 |
| --- | --- |
| 运行总览 | MQTT 状态、在线台站、采集健康趋势、被丢弃帧台站及详情、最近 7 天归档量 |
| 项目管理 | 新建和编辑项目、删除普通项目、维护项目台站与台站显示名。普通项目可改编号，删除项目会保留已有 SAC 文件及下载链接 |
| 台站状态 | 在线台站、最近采样时间、项目归属 |
| SAC 文件 | 按日期/关键字/项目检索 SAC，下载、单文件波形、多文件分页对比（共享时间轴） |
| 系统设置 | 存储路径、归档位置、空间与数据库占用、归档等待期和 MQTT 接收时限、MQTT 连接与订阅主题 |

**批量下载** 按所选顺序分批，每包最多 512 MiB 原文件、最多 1000 个文件。点击按钮逐批下载，可取消当前批次。只有一个文件的批次直接下载原文件，不生成 ZIP。每个服务实例同时提供一个 ZIP 下载。Windows 和 Linux 在打包前检查临时盘空间，预留 128 MiB。

**JOPENS 设置** 在当前页面会话内保留草稿，切换菜单或分区后可以继续编辑。退出登录或重新加载网页会丢弃未保存的更改。

### 采集健康

MQTT 按自然分钟独立结算，时间标签为统计区间起点。启动后的第一个区间可能不足一分钟。提交、解码和写入按各自发生的时间计数，积压时可以跨分钟。采集队列每处理最多 256 条就检查定时任务，无需等到队列清空。

统计写入任务最多缓存 60 份待写报表，数据库短时繁忙时按原分钟顺序写入；队列满时丢弃新报表并记录日志，不阻塞采集主循环。分钟汇总保存在 `wave_ingest_stats`，台站明细保存在 `wave_ingest_station_stats`，保留 24 小时。历史缺失分钟不补零。

| 指标 | 含义 |
| --- | --- |
| `submitted` | 成功进入采集队列的报文数 |
| `decoded` | 已从采集队列取出并进入解码流程的报文数 |
| `written` | 已写入 SAC 并提交索引的报文数 |
| `invalid` | 解码失败或时间戳无效的报文数 |
| `stale` | 超出 `max_past`/`max_future` 时间窗口的报文数 |
| `dropped` | 因队列满、写入失败等原因丢弃的报文数 |
| `empty_payload` | 消息体为 0 字节的 MQTT 报文，按台站汇总，单独计数 |
| `acks_dropped` | QoS 1 回执失败或超时的数量 |
| `layout_deferred` | 因 RAW 排列未知而暂存的数量 |
| `layout_overflow` | 暂存区满后丢弃的数量 |
| `queue_bytes` | 当前队列字节数 |
| `push_max_ms` / `push_wait_ms` | 入队耗时峰值 / 等待锁耗时峰值 |
| `sac_write_failures` | 单文件重试后仍失败的次数 |
| `read_gap_max_ms` | 相邻两次报文进入采集提交逻辑的最大间隔 |
| `arrival_gaps` / `arrival_max_ms` | 同一主题到达间隔异常次数 / 最大间隔 |

- `GET /api/ingest/health` 返回最近 60 分钟趋势、当前分钟的实时计数、最近 10 分钟丢弃最多的台站及详情；当前分钟直接读取采集器计数，其余分钟读取 SQLite。
- 本分钟 `dropped > 0` 时页面显示红色告警；接收队列占用达到配置容量的一半 或 `push_max_ms ≥ 500 ms` 时显示黄色提示。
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

## JOPENS 波形采集

实时采集和定时采集默认均关闭。两种方式均支持 MiniSEED 2 大端记录头、整数和 Steim1/2 编码，采样率为 1–5000 Hz 的整数。

新版 JOPENS 独立使用 SQLite 的 `jopens_settings` 表，只接受第 2 版配置。原配置不导入。首次使用时实时和定时采集均关闭，请重新设置服务器和订阅。采集断点、缺测记录和已保存的 SAC 独立于设置。

### SSS 实时采集

1. 打开 **系统设置 → JOPENS**，在顶部连接设置中填写服务器根地址或以 `/jopens-sss/` 结尾的地址。输入有波形下载权限的 SSS 用户名和密码，点击 **测试登录**。
2. 点击 **同步通道**，在 **实时采集** 中搜索并勾选所需台站和分量。通道列表来自同一服务器的 AWS `menu` 接口。
3. 勾选 **启用 SSS 实时采集**，点击顶部 **保存设置**。这个按钮会同时保存连接信息、实时采集、定时采集和自动修复设置。服务通过 SSS 会话持续接收 `retr` 波形流，短列表按台站订阅，编码后超过 960 字节时使用 JOPENS 6.0 手册第 49 页的 `.*` 订阅全部授权台站。仅解码和写入已选通道。全站订阅可能增加网络流量。取消勾选并保存即可停止。启停和修改配置均无需重启主程序。
4. 在 **运行总览** 查看连接状态、收数超时窗口内的在线通道数、接收、新增和重复的数据点数、最近收数时间、最新数据时间和重连次数。时间均为北京时间。断线或连续达到收数超时（默认 30 秒）仍未收到所选通道波形时，服务会尝试重新连接。断线期间缺测可用 AWS 补采。

在 **核查与重连设置** 可启用实验性的 **长台站列表尝试正则订阅**，默认关闭。普通列表超过 960 字节时，程序按共同前缀合并台站，例如用 `^(GU[.]B006[13])$` 选择 B0061 和 B0063。正则编码后仍过长时使用全站订阅。正则连接失败、超时或断开后，当前采集任务的后续连接都使用全站订阅。服务端如果只返回部分台站，程序无法自动区分订阅遗漏与台站离线。启用后请核对在线通道和缺测情况，有异常时关闭此选项并保存。

实时写入时，已有 SAC 样点与新值不同时保留原值。缺测情况请查看完整性核查结果。

遇到长度明确且已收全的 256 或 512 字节 MiniSEED 记录解码失败时，SSS 会跳过该记录，重置对应通道的时间对齐状态，继续处理后续记录。实时采集分钟图可查看失败次数及最近一次失败的通道和原因。坏记录不延长收数超时。记录截断或无法确定边界时会重连。开启自动修复后，缺测仍由 SAC 完整性检查和 AWS 补采处理，能否补齐取决于历史数据是否可用。

实时批次单独计算写入锁等待（30 秒）与写入处理（60 秒）的时间预算。可重试错误会在 200 毫秒后重试一次，两次共用预算。已进入内核的磁盘同步可能超过时限。分钟统计分别显示写入重试次数和最终失败次数。若首次写入部分成功，重试时已落盘的采样点可能计入重复点。

SSS 密码随配置保存在本机 SQLite 数据库中，管理接口仅返回是否已设置密码。同一地址和用户名下，留空沿用已保存的密码。请限制数据库及备份访问权限。SSS 登录协议将凭据放在请求路径中，HTTP 会明文传输，请仅在可信网络中使用，并避免在服务器访问日志中记录凭据。

#### 验证 SSS 序列号回放

生产采集仍依靠 AWS 补缺。若有独立测试账号，可设置环境变量 `SAC_TEST_SSS_URL`、`SAC_TEST_SSS_USER`、`SAC_TEST_SSS_PASSWORD` 和 `SAC_TEST_SSS_STATION`（如 `GU.B0061`），执行 `go test ./internal/jopens -run '^TestSSSReplayLive$' -count=1 -v`。测试完成后清除测试环境变量。未设置 URL 时自动跳过。

测试读取一次 `glsn`，用同一 `sn` 在两个会话中各取最初两条记录，间隔 3 秒，逐字节比对。测试仅识别纯十进制或带 `OK` 前缀的序列号，以及首个块为 Blockette 1000 的 256 或 512 字节记录。通过只表示本次短间隔回放一致，不能证明服务器缓存时长、序号回绕规则或重连期间没有缺测。

### SAC 完整性与自动修复

AWS 波形响应超过 16 MiB 时，程序先缩短请求两端额外读取的时间，再按整秒边界对半拆分目标时段，最多拆分两层。每段仍受 16 MiB 限制，跨界记录只保留各自时段的采样点。

- 开启实时采集后，默认每 30 秒核查一次最近已经结束至少 30 秒的半分钟时段，按通道读取 SAC 的实际样点。NaN 和文件末尾尚未写入的点均计入缺测，数值为零的样点有效。当前小时没有记录时，采用该通道过去 24 小时最近一次采样率。没有可靠采样率或文件不可读的通道单列为未知，不进入完整率分母。
- 运行状态按全部已核查通道的有效样点数除以应收样点数计算完整率。台站列表可以筛选 SAC 缺测和未知通道。实时包之间的缺口和重叠属于到达统计，独立于补采后的文件质量。
- 优先写入 SSS 实时包，实时队列积压时 AWS 后台工作让行。已有更新实时样本的缺口优先补采。实时流尚未到达核查时段末尾时，先等待迟到数据，按通道和 5 分钟时段合并，到期复查 SAC。时段末尾新增缺点触发完整时段复查，无需等待此前的失败退避。任务保存在本地 SQLite。断线期间继续核查，服务重启默认追查最近 24 小时的中断，可设为 1–168 小时。整点后 5 分钟起复查上一小时，次日和归档前一小时再安排不完整文件的核查。自动修复限于尚在本地转存窗口内的文件，不阻塞正常归档。更早的缺测可用历史补采处理。
- 自动修复默认单线程，可配置 1–4 个并发任务。同一通道串行处理。采集积压或本地空间不足时暂缓。各阶段默认最多尝试 3 次，可调为 1–10 次。默认首次尝试后仍缺测的任务分别在 5 分钟、1 小时后重试。源站缺失的样点保留为空。关闭实时采集也会暂停该通道组的自动核查和修复。

- 在 **系统设置 → JOPENS → 实时采集 → 核查与重连设置** 调整核查周期、迟到等待、重试和复核策略。暂停自动修复后仍核查实时通道。运行总览显示最近一小时的完整率和缺测点数，重启或变更实时通道及修复策略后重新统计。

运行状态的「上小时」统计按当前启用的实时和定时通道去重。整小时封存时逐点核验，迟到数据补写后重新封存。待核验及无记录都不计为完整。展开可查看缺测和无记录的通道，选择后预填手动补采时段，由操作员核对后启动。最近一次实时核查只反映短时窗口。重叠写入保留已有值，完整率不能说明原始包从未丢失或时间戳准确。

### AWS 定时采集与手动补采

- 在 **定时采集** 中选择通道，勾选 **启用 AWS 定时采集**，设置周期和延迟，点击顶部 **保存设置**。AWS 使用 `gwfc` 请求指定时间段的波形。实时和定时采集分别选择通道，同一通道写入同一个小时 SAC 文件。默认跳过完整时段。与实时采集重叠的通道始终只补缺，延迟取定时延迟和实时迟到等待中的较大值。取消跳过仅影响定时独占的通道。
- 默认关闭。首次开启从延迟后的最近一个周期开始，重新启用时会从上次进度继续补采，包括停用期间。周期默认 60 秒，延迟默认 60 秒。请求失败会重试，确认无数据或波形不完整时会记录失败时段并继续。可在历史补采中重新获取这些时段。
- **手动补采** 使用当前表单中的地址和通道，可在定时采集关闭时运行。可快速选择 1 天、3 天、7 天、15 天或 1 个月，默认截至北京时间今日零点，也可选择截至现在。1 个月按上月同日计算，若上月没有对应日期则取月末。时间范围包含开始时刻，不含结束时刻。确认时间与通道后点击 **开始补采**。补采到当前时刻时，实时通道先等待迟到数据，等待期间可以暂停。点击 **暂停补采** 保存断点。重启后可点 **继续补采**，按保存的地址、通道和时段继续。清除断点只取消未完成的任务，不删除波形。前后完整率统计首轮已核查的样点，不含后续重试。
- 文件沿用默认采集项目、按北京时间划分的小时目录和已有归档策略。新文件与 MQTT 使用相同命名规则，例如 `20261212.120000_B0061_EHZ_1000Hz_3600000.sac`。台网和位置码保留在 SAC 头中，时间使用 UTC。整点后完成缺测统计并加入文件索引。不同来源占用同一路径时，服务会报告冲突，保留原文件。

### 高频波形时间校正和数据复核

JOPENS 与 MQTT 使用整数纳秒计算采样位置，按 UTC 整点划分 SAC 文件。250、500、1000、2000、4000 Hz 的采样间隔依次是 4000000、2000000、1000000、500000、250000 纳秒。记录时间的实际精度取决于设备。台站接口保留原有秒级字段，并以十进制字符串返回新数据的 seen_ns 和 last_sample_ns。

JOPENS 实时流和归档补采按通道维护连续段基准时间和 64 位累计样本数。下一包起点为基准时间加累计样本数乘以采样间隔。每包按实际解码点数推进，跨整点继续计数，SAC 每小时核验采样率乘以 3600 的应有点数。实时流允许通道交错，跨过的序号必须在同一连接中全部收到。序号从 999999 回到 0 或 1 视为连续。断序、采样率变化、可验证的 Steim 首差不符或时间偏差超限时重新建立基准。精细时间和校正字段保留原有定位。

对 2000、4000 Hz 无精细时间及校正字段的整毫秒包头，算法利用多包的时间和实际点数估计连续段起点。实时流每通道最多暂存 64 包，窗口为 12 秒，每秒检查超时。4000 Hz 的 4096 字节 Steim2 归档记录最多暂存 512 包，用实测的 0 至 7 点包头滞后范围辅助校准。此范围为经验值，时钟锁定标志仅触发重新核验，不能据此确定缺点数。包头精度有限时仍可能有数点定位偏差。自动修复首次请求向前后各扩展 1 分钟，校正后只取目标时段。源数据缺失的样本不会通过插值补齐。

MQTT 的 MiniSEED 3 保留纳秒，RAW 保留微秒并换算成纳秒。仅在 2000 或 4000 Hz 的相邻整毫秒 MiniSEED 记录时钟锁定、Steim 首差能验证上一包末值且偏差小于 1 毫秒时尝试校正。缓存和写入重试保留校正结果。RAW 各分量每包 128、192 或 384 点，在上述五种采样率下均跨整毫秒，按原始时间定位。

需要核对 SSS 原始包时，可将环境变量 `SAC_JOPENS_CAPTURE` 设为已有目录下的绝对文件路径，文件名须为已订阅的通道代码加 `.mseed`，例如 `GU.B3001.00.EHE.mseed`。建立连接后最多记录 3 分钟或 16 MiB。目标文件已存在时跳过，磁盘写入积压时提前停止。默认关闭。

台站列表按小时统计实时到达时的缺口、重叠点数和校正包数，补采后的实际缺测以 SAC 为准。缺口保留 NaN，不插值，重复写入保留原有值。冲突按 SAC 单精度值比较。运行状态的接收数包含重放和重叠，新增只统计主 SAC 补入的样本。

实时、定时和历史补采共用同一套 SAC 写入逻辑。已有值保持不变，缺失点允许补写。已完成、无缺点且索引、路径和大小一致的文件直接跳过。

同一通道在同一小时有多个采样率时，按采样率分别核查 SAC，按各文件的实际缺口补写。完整率按各文件的应有样本数和缺测数合并计算。某个采样率的数据完整时，其他采样率的缺测仍会计入统计。自动修复只核查本地文件。

在单独目录使用同一通道的原始 MiniSEED 记录重建一小时的候选文件。命令中的小时按北京时间填写，可依次提供多个源文件，每个文件至多 128 MiB。工具不需要连接运行中的服务。

```powershell
go run ./service/cmd/jopens-rebuild -channel GU.B3001.00.EHE -hour "2026-12-01 05:00:00" -out candidate.sac input.mseed
```

工具拒绝覆盖已有文件，输出覆盖、缺测、重复、冲突点数和候选文件 SHA-256。相同位置发生冲突时保留按时间排序后先到的值。候选文件需核对原始时间、重叠冲突与三分量同步情况。缺少原始记录时，仅靠旧 SAC 无法还原原始包时间。

定时采集、历史补采和自动修复都先读 SAC，跳过完整时段，按首尾缺口缩小请求范围，写入后再核查。定时和历史任务按整点切分请求，将未解决的窗口存入 SQLite 的 `jopens_gaps`。每轮扩大查询范围最多两次，原窗口之外的点不会写入。历史任务在首轮结束后重试，定时采集每轮最多复查 16 个旧窗口。每个窗口自动处理合计最多三轮，仍然失败的记录保留。新建历史任务会重新计算该任务的尝试次数，暂停后继续则沿用原进度。 `missing` 记录核查时的缺测点数，-1 表示无法确定。

需要允许 30 天内迟到的 MQTT 数据并维持一天后归档时，分别设 `max_past: 720h`、`archivetime: 24h`。两项均在系统设置的存储区域可编辑，保存后自动生效。

### 运行与台站状态

- **运行总览** 中的「JOPENS 运行状态」每 3 秒更新。顶部显示实时通道、收数速度和最近 60 分钟的接收量。柱形颜色区分有收数、重连、写入失败、无收数和无统计。接收队列默认可容纳 4096 包，满时等待写入。页面显示当前积压和本分钟积压峰值、最长入队等待、最长批次写入及时间校正包数。定时采集按轮次统计，包含追赶与重试。下方显示上小时 SAC 核验、实时完整率、自动修复和手动补采，未知通道不参与完整率计算。时间使用北京时间。
- **台站状态 → JOPENS 台站** 按通道显示台网.台站、项目、状态、位置码、分量、采样率、采集模式、SAC 文件数、最近处理波形时间和最新数据包时间。采集模式显示通道已启用的实时采集、定时采集或两者，补采期间另标手动补采中或自动补采中。在线表示当前连接正常且在超时窗口内收到了该通道的实时数据。未开启的通道不参与在线和离线筛选。收数每 3 秒更新，文件数每 20 秒刷新，包含本地和已转存的已封存索引，不含写入中或待重新封存的文件。

---

## HTTP API

所有 `/api/*` 接口使用 HTTP Basic 认证，账号为 `webadmin`。`/healthz` 无需认证。已配置 MQTT 时，超过在线判定时长（至少 60 秒）没有收到报文报告 `mqtt_receive`。持续写入失败、单次写入卡住或队列超过 60 秒没有写入进展报告 `mqtt_write`。已启用的 JOPENS 实时流超过两倍接收超时（至少 60 秒）没有成功写入批次报告 `jopens_stream`。数据源主动静默也会触发告警，请结合日志判断，避免按 503 自动反复重启。

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/healthz` | 采集健康检查。正常返回 200，采集停滞返回 503 并列出 `stalled` 原因 |
| GET | `/api/session` | 校验凭据，成功返回 204，首次需改密时返回 428 |
| PUT | `/api/admin/password` | 使用当前凭据提交新 `password`，可同时指定 `username`，成功返回 204 |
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
| POST | `/api/storage/confirm-volume` | 管理员确认绑定当前归档存储，提交位置 id 及状态中返回的 volume_token |
| GET | `/api/settings` | 读取当前设置、版本号及应用状态 |
| PUT | `/api/settings/mqtt-test` | 传入 `broker`、`username`、`password` 测试连接与认证，成功返回 204 |
| PUT | `/api/settings` | 保存并在线应用设置，成功返回 `restart_required: false` |
| GET | `/api/files` | 检索 SAC，见下表 |
| GET | `/api/files/:id/download` | 下载 SAC |
| POST | `/api/files/batch-download` | 按文件 ID 列表打包下载 ZIP，原文件合计最多 512 MiB |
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

从 GitHub Packages 拉取镜像并用 Docker Compose 启动。以下命令使用仓库自带的 `compose.yaml`，固定运行 `v1.1.1`。

```sh
docker pull ghcr.io/saneslark/sac-manager:v1.1.1
SAC_IMAGE=ghcr.io/saneslark/sac-manager:v1.1.1 docker compose up -d --no-build
```

也可以下载 Release 附件，导入镜像后启动。

```sh
docker load -i SacManager-docker-linux-amd64.tar.gz
SAC_IMAGE=sacmanager:v1.1.1 docker compose up -d --no-build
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
- 500 台 1000 Hz 台站持续采集约 7–8 GB/小时、170 GB/天，规划缓冲盘时必须按 `archivetime` 窗口计算。
- 本地 `storage` 至少要容纳 `archivetime` 窗口内的波形和归档故障期间的积压；归档位置只在 `archivetime + 2 小时` 之后才开始转存。
- 磁盘可用空间低于 10% 时，存储页面显示提示。

### 归档位置

- 每个位置独立转存，空间不足或不可访问时文件保留在本地并等待重试。
- 服务启动或归档位置配置切换后立即检查。每轮结束后间隔一小时再检查；有积压时，同一轮内分批转存并在写入前核对可用空间。
- 复制后校验 SHA-256，写入位置索引，再清理本地副本；文件 ID 保持不变，下载与波形预览不受影响。
- 新转存的文件沿用它在本地缓冲目录下的相对路径。常规 SAC 文件的路径为 `YYYY-MM-DD/HH/原文件名.sac`，日期和小时使用北京时间。目标已有同名文件时，内容一致可复用，内容不一致会保留本地副本并报告冲突。已有归档仍使用原索引路径。
- 首次配置前请创建归档目录，确认 NAS 已挂载且服务账号可读写。首次绑定会将当前存储身份写入本地 SQLite 的 `sac_archive_volumes` 表。新目录无需标识文件。
- Windows 使用卷 GUID 和序列号，网络共享使用解析后的 UNC 路径。Linux 使用挂载点、挂载根目录及文件系统 UUID，在容器内无法读取 UUID 时使用文件系统 ID。NFS 和 SMB 使用挂载源及共享路径。Docker 应将归档存储单独挂载到容器内固定路径，并保留本地数据库。
- 原盘上的子目录被删除时会自动重建。存储身份不匹配、挂载不可用或绑定记录缺失会暂停转存和索引清理，每分钟复查。换盘时请在“系统设置 → 运行状态 → 归档位置运行状态”核对新设备并确认绑定。请先迁移需要保留的文件，切勿把卸载后的空挂载点确认为新存储。
- 每轮索引核对完成 10 分钟后再次分批扫描。存储身份匹配、归档文件两次检查均不存在且本地副本已移除时，自动移除对应索引和转存记录。
- SQLite、WAL 与 `.bolt` 文件目录必须留在采集服务器本地磁盘，不能放在 NAS 上。

### 索引与日志

- Web 文件列表、下载和波形预览读取数据库旁的 `<database>.bolt` 轻量索引（例如 `manager.db.bolt`），索引由 SQLite 变更异步更新。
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
- 服务端对静态文件返回 `Cache-Control: no-cache`，重新加载时浏览器会重新校验资源。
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
- 确需接收历史积压时，可临时增大 `max_past`（最小 1 小时），已经转存的未完整文件可能回迁到缓冲盘。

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

- 确认使用 `webadmin` 中的账号；修改凭据后请重新登录。
- `/healthz` 不需要认证，可用于区分“服务未启动”和“认证失败”。

### 端口被占用

`listen` 默认 `127.0.0.1:8080`。修改后通过新地址访问。对外提供服务时建议放在反向代理之后，并保持 Basic 认证。

### 页面样式或脚本异常

前端资源使用固定文件名，服务端返回 `no-cache`。若浏览器仍使用旧缓存，强制刷新一次（Ctrl+F5）即可。

---

## 已知限制

- 内存队列不落盘：进程崩溃或断电会丢失尚未归档的报文；需要严格不丢数据时，应让发布端使用 QoS ≥ 1 并保证服务优雅重启。
- 采集端不修复台站时间：年份错误或严重偏差的数据会被拒绝并记录原因，需要台站侧校时。
- 归档位置只做复制校验与本地清理，不提供跨位置去重或回迁工具。
