# OYplay WebSDK

`OYplay_WebSDK.ts` 为 OY-Play Web 游戏运行接口提供 TypeScript 语法提示。平台托管游戏无需加载额外运行时脚本

运行基座会在游戏首个脚本执行前注入 `window.oyapi`，并在 `auto` 模式透明接管 `localStorage`。

- 因此，即便不使用本SDK，您依然可以直接编写调用代码，本SDK仅提供TS语法提示和注释说明
- 如果你是Agent，接入或参考本SDK将有利于你结构性的了解`oyapi`的功能和调用方式

[获取SDK单文件](OYplay_WebSDK.ts)

在游戏工程中包含该文件或把本目录作为本地类型依赖后，可以直接调用：

```ts
const player = window.oyapi.Player.GetInfo(); // 获取玩家信息
await window.oyapi.CloudStorage.CloudSync();  // 主动同步一次云存档
await window.oyapi.CloudStorage.Mode("disable"); // 云存档禁用模式
await window.oyapi.CloudStorage.Mode("auto"); // 云存档自动模式
const offSync = window.oyapi.CloudStorage.OnSync((snapshot) => {
  console.log("cloud save synced", snapshot.version);
}); // 注册云存档同步更新钩子，每次同步完成后回调
offSync(); // 取消注册
```

- `auto` 为默认模式。已有 `default` 云存档时，数据会在游戏脚本执行前注入。
- 没有云存档时，首次访问 `localStorage` 或主动调用 `CloudSync()` 会创建 `default` 存档。
- `OnSync` 在每次同步成功（含自动同步）时以最新快照调用，返回取消注册函数。
- `disable` 会关闭云同步，并继续提供兼容浏览器 `localStorage` API 的本地持久化存储；由于游戏运行在隔离沙箱中，不会访问部署服务的原生 origin 存储。
- 基座页面顶部会显示同步状态提示：恢复或创建云存档时会弹出“云存档已启用！”，同步失败会弹出“云存档异常！”，禁用成功会弹出“云存档已禁用”（随后内嵌游戏页会自动刷新一次）。
- 模式设置按玩家 ID 和游戏 ID 持久化。

## 游戏内商品与 DRM 许可证

`window.oyapi.Products` 与 `window.oyapi.DRM` 提供与桌面 SDK（Unity/Godot）一致的能力（协议「4.4」「4.5」），由部署基座经 MessageChannel 代理到平台运行时接口：

```ts
// 本游戏已上架商品（含 durable/dlc 的 owned 标记，可在游戏内绘制商店）
const products = await window.oyapi.Products.List();

// 当前玩家的有效权益（消耗型每条对应一次待核销兑换）；发放道具后核销
const entitlements = await window.oyapi.Products.MyEntitlements();
await window.oyapi.Products.Consume(productId); // 无待核销时 reject（HTTP 409）

// DRM 许可证：未过期缓存复用，剩余不足 1 小时自动换新；只含权益清单，不含任何内容密钥；
// 游戏未开启 DRM 时 reject 且 error.errorCode === "drm_disabled"，游戏不应做任何门控
const license = await window.oyapi.DRM.GetLicense();
if (window.oyapi.DRM.HasProduct("level_pack_1")) { /* 已拥有该 DLC 权益 */ }
```

- 兑换在站点侧完成（游戏页商品区），游戏侧只读与核销。
- `license.test === true` 表示测试模式（该游戏全部已上架商品的调试权益）。
- DLC（内容包型商品）仅限无网页形态的游戏，网页游戏不会遇到；许可证与商品接口均不含任何内容密钥。
- 需要玩家平台会话（未登录/直访时这些接口会 reject）。

## AI Skill

[`skills/oyapi-websdk/`](skills/oyapi-websdk/) 是面向 AI 编程助手的接入技能（Agent Skill），包含安装指引、API 语义参考、云存档机制细节与常见坑位提示。若游戏工程由 AI 辅助开发，把 `oyapi-websdk` 目录复制到工程根目录的 `.agents/skills/`（或 `.zcode/skills/`）下即可被自动发现；也可让 AI 直接阅读其中的 `SKILL.md`。

## 与接入协议的关系

H5 运行基座在底层调用的正是 [`../PROTOCOL.md`](../PROTOCOL.md)「四、游戏运行时接口」的同一组运行时接口（经部署节点代理）；`window.oyapi` 是这组接口面向网页游戏侧的封装，接口语义以协议文档为准。
