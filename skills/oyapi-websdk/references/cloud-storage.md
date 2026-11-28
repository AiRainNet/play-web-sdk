# 云存档机制细节

`oyapi.CloudStorage` 背后的 localStorage 接管与同步机制。理解这些细节可以避免写出与基座冲突的游戏存档逻辑。

## 双模式

| 模式 | 行为 |
| --- | --- |
| `auto`（默认） | Proxy 接管 `localStorage`，读写自动云同步；已有 default 云存档时数据在首个游戏脚本执行前注入 |
| `disable` | 停止云端读写，`localStorage` 退化为基座提供的沙箱本地持久化（不访问部署节点原生 origin 存储） |

模式按「玩家 ID + 游戏 ID」记录在云端，bootstrap 时下发，玩家下次进入即生效。

## localStorage 接管（auto 模式）

- 实现为 Proxy，原型挂在 `Storage.prototype` 上，`localStorage instanceof Storage` 为真。
- 完整支持 `getItem` / `setItem` / `removeItem` / `clear` / `key` / `length`，以及属性式读写（`localStorage.foo`）、`delete localStorage.foo`、`Object.keys`、`for...in`、`defineProperty`。
- 键与值都会强制字符串化，与浏览器原生行为一致；对象请自行 `JSON.stringify`。
- `setItem` 写入相同值是 no-op，不触发同步。
- **容量上限**：全量数据 JSON 编码后超过 5MiB 时 `setItem` 抛 `QuotaExceededError`（写入前检查，原数据保持不变）。
- **首次使用语义**：第一次任意访问（包括 `getItem`）会标记存档「已使用」；auto 模式且有平台会话时会立即创建 default 云存档。也就是说没有云存档的玩家，第一次碰 `localStorage` 就开档了。

## 同步时机

| 触发源 | 时机 |
| --- | --- |
| 数据写入 | 800ms 防抖后 |
| 页面隐藏（`visibilitychange` → hidden） | 立即（keepalive） |
| 页面卸载（`pagehide`） | 立即（keepalive） |
| 网络恢复（`online` 事件） | 立即 |
| 主动调用 `CloudSync()` | 立即 |
| `Mode` 切换前 | 先冲刷未决同步 |

游戏侧不需要也不应该自建任何同步队列。

## 冲突与版本规则

- 胜者判定：云端 `version` 高者胜；`version` 相同则 `recorded_at_ms` 高者胜。
- 同步响应到达时若本地无新写入（generation 未变），本地数据**整体替换**为云端返回数据；若期间又有写入，保持脏标记并再次同步。
- 初始化（进入游戏）时，浏览器侧存档与云端存档按同一规则择胜，浏览器明显更新时会立即上行。

## 失败重试

- 同步失败后通知基座弹「云存档异常！」，并以 1s 起步的指数退避自动重试，封顶 30s；成功后重置。
- 游戏 UI 无需处理重试，最多在 `OnSync` 里展示最近版本号。

## 基座 UI 提示（游戏不可控，仅供知晓）

| 时机 | 提示 |
| --- | --- |
| 恢复或创建云存档 | 「云存档已启用！」 |
| 同步失败 | 「云存档异常！」 |
| 禁用成功 | 「云存档已禁用」，随后内嵌游戏页自动刷新一次 |

## 给游戏的实践建议

- 存档读写统一走 `localStorage`，一套代码同时覆盖平台与本地直开（本地直开时就是原生 localStorage）。
- 大对象先压缩再存，留意 5MB 整体上限；存档结构里保留一个版本字段便于迁移。
- 需要向玩家展示「已同步」时用 `OnSync` 的 `snapshot.version`，不要自己猜同步状态。
- 切换 `Mode("disable")` 前先把要落盘的数据写完——成功后页面很快会刷新。
