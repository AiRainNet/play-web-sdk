/**
 * OY-Play oyapi 兼容辅助（可直接复制进工程后按需裁剪）。
 *
 * 作用：在 OY-Play 基座内安全访问 window.oyapi；本地直开或其他平台环境下
 * 返回 null / 空操作，让游戏逻辑无差别调用并优雅降级。
 * 前提：工程已包含 OYplay_WebSDK.ts（它通过 declare global 扩展了 Window，
 * 因此下面的类型直接从 Window["oyapi"] 推导，无需关心 SDK 文件的具体路径）。
 * 注意：数据读写本身仍直接使用 localStorage，无需经过本文件——
 * auto 模式下基座已透明接管，本地直开时则是浏览器原生实现。
 */

type OYApi = Window["oyapi"];
type OYPlayerInfo = NonNullable<ReturnType<OYApi["Player"]["GetInfo"]>>;
type OYCloudSaveSnapshot = NonNullable<Awaited<ReturnType<OYApi["CloudStorage"]["CloudSync"]>>>;

/** 平台基座内返回注入的 oyapi；否则返回 null。 */
export function getOYApi(): OYApi | null {
  return typeof window !== "undefined" && "oyapi" in window ? window.oyapi : null;
}

/** 获取当前玩家信息；未登录或非平台环境返回 null。 */
export function getOYPlayer(): OYPlayerInfo | null {
  return getOYApi()?.Player.GetInfo() ?? null;
}

/**
 * 注册云存档同步回调；非平台环境注册空操作。
 * 返回值始终是取消函数，调用方无需判断环境即可使用。
 */
export function onOYCloudSync(callback: (snapshot: OYCloudSaveSnapshot) => void): () => void {
  return getOYApi()?.CloudStorage.OnSync(callback) ?? (() => {});
}

/**
 * 主动同步一次云存档；非平台环境直接返回 null（与 SDK 行为一致）。
 */
export function syncOYCloud(): Promise<OYCloudSaveSnapshot | null> {
  return getOYApi()?.CloudStorage.CloudSync() ?? Promise.resolve(null);
}
