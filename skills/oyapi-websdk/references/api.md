# oyapi API 参考

本文是 `OYplay_WebSDK.ts` 声明背后运行时语义的全量参考，依据部署基座实际实现（`game_runtime.js`）整理。

## window.oyapi

- **注入时机**：游戏首个脚本执行之前，因此游戏代码可直接访问，无需等待。
- `oyapi:ready` 事件（`CustomEvent<OYPlayWebSDK>`）在注入完成时同步派发；由于派发早于任何游戏脚本，游戏通常来不及监听，**不要依赖该事件**，直接访问即可。
- 对象经 `Object.freeze` 冻结，`window.oyapi` 属性本身不可重写、不可配置。

## Player

```ts
GetInfo(): OYPlayerInfo | null
```

- 返回 `{ id: number, nickname: string }`（每次调用返回新对象）。
- 无平台会话（未登录，或本地直开等非平台环境）返回 `null`。
- `id` 是 OY-Play 平台用户 ID，可作为云存档等平台能力的玩家标识展示使用。

## CloudStorage

### Mode(mode)

```ts
Mode(mode: "auto" | "disable"): Promise<"auto" | "disable">
```

- 传入其他值 reject `TypeError("mode must be auto or disable")`（大小写不敏感，内部会 lowercase）。
- 无平台会话时 reject `Error("OY-Play cloud session is unavailable")`。
- 多次并发调用在内部按序串行执行，不会交错。
- **disable 路径**：先冲刷未决同步 → 落本地存储 → PUT 云端模式 → 通知基座（弹「云存档已禁用」）→ 约 100ms 后 `location.reload()`。Promise 在刷新前 resolve，resolve 后不要指望还有长执行窗口。
- **auto 路径**：GET bootstrap 重新初始化（合并云端存档，见 cloud-storage.md 的冲突规则）→ 立即调度一次同步。
- 模式按「玩家 ID + 游戏 ID」持久化在云端，下次进入游戏即按上次模式启动。

### CloudSync()

```ts
CloudSync(): Promise<OYCloudSaveSnapshot | null>
```

- 主动触发一次 default 存档同步；有未落盘写入时会连续冲刷直到干净。
- 非 auto 模式或无平台会话 → **resolve `null`**（不 reject）。
- 同步失败 reject：错误来自云端响应透传的 message，或桥接超时（约 20s）。
- 若尚无存档（从未写过数据），调用它会创建 default 存档。

### OnSync(callback)

```ts
OnSync(callback: (snapshot: OYCloudSaveSnapshot) => void): () => void
```

- 每次同步成功（自动同步与主动 `CloudSync` 都算）以最新快照调用一次。
- 单个回调抛错被吞掉，不影响其余回调与同步流程。
- 返回取消注册函数；`callback` 不是函数时返回空函数（不抛错）。

## OYCloudSaveSnapshot

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| `slot_name` | `"default"` | 当前阶段固定为 default，唯一槽位 |
| `data` | `Record<string, string>` | 被接管的 localStorage 完整键值快照 |
| `version` | `number` | 本次同步完成后的云端版本号（单调递增） |
| `recorded_at_ms` | `number` | 胜出数据在客户端记录的毫秒级时间戳 |

## Products（游戏内商品与权益，协议「4.4」）

```ts
List(): Promise<OYProduct[]>
MyEntitlements(): Promise<OYEntitlement[]>
Consume(productId: number): Promise<void>
```

- `List()` 返回本游戏已上架商品（含 `type: "consumable" | "durable" | "dlc"` 与 durable/dlc 的 `owned` 标记），可在游戏内绘制商店。
- 兑换在站点侧完成（游戏页商品区），游戏侧只读与核销。
- `Consume` 在游戏发放道具后调用（服务端权威核销）；无待核销权益时 reject（HTTP 409）。
- 需要玩家平台会话，未登录时 reject（`OY-Play cloud session is unavailable`）。

## DRM（平台 DRM 许可证，协议「4.5」）

```ts
GetLicense(forceRefresh?: boolean): Promise<OYDRMLicense>
HasProduct(sku: string): boolean
GetDLCKey(sku: string): string | null
```

- `GetLicense` 未过期缓存直接复用，剩余不足 1 小时自动换新；`forceRefresh` 强制换发；许可证只含权益清单，不含任何内容密钥。
- 游戏未开启 DRM 时 reject，`error.errorCode === "drm_disabled"`——游戏不应做任何门控。
- `license.test === true` 表示测试模式（该游戏全部已上架商品的调试权益）；生产模式为玩家真实权益。DLC（内容包型商品）仅限无网页形态的游戏，网页游戏不会遇到。
- `HasProduct` 基于最近一次许可证同步查询（未取过许可证时 false）。

## 错误信息对照

| 错误 | 含义 | 建议处理 |
| --- | --- | --- |
| `TypeError: mode must be auto or disable` | `Mode` 参数非法 | 检查调用方传值 |
| `OY-Play cloud session is unavailable` | 无平台会话（未登录/非平台环境） | 引导登录或跳过云能力 |
| `OY-Play cloud request timed out` | 云端桥接约 20s 超时 | 自动重试已在进行，可提示用户稍后 |
| `OY-Play cloud request failed` | 云端业务错误（message 透传） | 按 message 定位 |
| `OY-Play returned an invalid cloud save` | 云端返回畸形数据 | 属平台侧异常，可反馈 |
| `OY-Play browser storage timed out` / `browser storage failed` | 沙箱本地存储桥接失败（约 15s 超时） | disable 模式下写入会抛配额错误 |
| `QuotaExceededError` | 存档超 5MB，或 disable 下本地存储不可用 | 压缩数据、清理键 |
| `DRM is not enabled for this game`（`errorCode="drm_disabled"`） | 游戏未开启平台 DRM | 跳过 DRM 门控，游戏正常运行 |
| `OY-Play license request failed` | 许可证请求业务错误（message 透传） | 按 message 定位 |
