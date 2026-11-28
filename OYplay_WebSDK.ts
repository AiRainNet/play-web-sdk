export type OYCloudStorageMode = "auto" | "disable";

/** 云存档同步成功回调；snapshot 为同步完成后的最新快照。 */
export type OYCloudSyncCallback = (snapshot: OYCloudSaveSnapshot) => void;

export interface OYPlayerInfo {
  /** OY-Play 平台用户 ID。 */
  id: number;
  /** 当前玩家在 OY-Play 上的昵称。 */
  nickname: string;
}

export interface OYCloudSaveSnapshot {
  /** 当前阶段固定为 default。 */
  slot_name: "default";
  /** 被接管的 localStorage 完整键值快照。 */
  data: Record<string, string>;
  /** 本次同步完成后的云端版本号。 */
  version: number;
  /** 胜出数据在客户端记录的毫秒级时间戳。 */
  recorded_at_ms: number;
}

export interface OYCloudStorage {
  /**
   * 切换云存档模式。auto 会接管 localStorage 并自动同步；disable 会停止
   * 云端读写并继续使用浏览器本地持久化的 localStorage 兼容接口。设置按当前玩家和游戏记录在云端。
   */
  Mode(mode: OYCloudStorageMode): Promise<OYCloudStorageMode>;

  /** 主动触发一次 default 存档同步。 */
  CloudSync(): Promise<OYCloudSaveSnapshot | null>;

  /**
   * 注册云存档同步成功回调：每次同步成功（含自动同步与主动 CloudSync）都会以
   * 最新快照调用一次，游戏内某个回调抛错不会影响其余回调与同步流程。
   * 返回用于取消注册的函数。
   */
  OnSync(callback: OYCloudSyncCallback): () => void;
}

export interface OYPlayer {
  /** 获取当前玩家的 OY-Play 用户 ID 和昵称；无平台会话时返回 null。 */
  GetInfo(): OYPlayerInfo | null;
}

/** 游戏内商品（协议「4.4」）。兑换在站点侧完成，游戏侧只读与核销。 */
export interface OYProduct {
  id: number;
  game_id: number;
  sku: string;
  /** consumable（可重复兑换）/ durable（永久）/ dlc（永久 + 密钥随许可证下发）。 */
  type: "consumable" | "durable" | "dlc";
  name_zh: string;
  name_en: string;
  description: string;
  icon_url: string;
  price_coins: number;
  /** durable/dlc 商品当前玩家是否已拥有（仅登录会话下有意义）。 */
  owned?: boolean;
}

/** 当前玩家的一件有效权益（消耗型每条对应一次待核销兑换）。 */
export interface OYEntitlement {
  id: number;
  product_id: number;
  sku: string;
  type: "consumable" | "durable" | "dlc";
  name_zh: string;
  name_en: string;
}

export interface OYProducts {
  /** 本游戏已上架商品列表（含 durable/dlc 的 owned 标记）。 */
  List(): Promise<OYProduct[]>;

  /** 当前玩家的有效权益。 */
  MyEntitlements(): Promise<OYEntitlement[]>;

  /** 核销一件消耗型权益（服务端权威：游戏发放道具后调用）；无待核销时 reject（HTTP 409）。 */
  Consume(productId: number): Promise<void>;
}

/** DRM 许可证内的一件权益商品（协议「4.5」）。 */
export interface OYLicenseProduct {
  sku: string;
  type: "consumable" | "durable" | "dlc";
  name_zh: string;
  name_en: string;
  product_id: number;
}

/** DRM 许可证：只含权益清单，不含任何内容密钥。 */
export interface OYDRMLicense {
  /** production 或 test。 */
  mode: "production" | "test" | string;
  /** 测试许可证为 true（该游戏全部已上架商品的调试权益）。 */
  test?: boolean;
  game_id: number;
  user_id: number;
  issued_at: number;
  /** 过期时间（Unix 秒）；过期后必须重新在线换发。 */
  expires_at: number;
  /** false 时不得离线缓存（Web 基座为内存缓存，天然满足）。 */
  offline_allowed: boolean;
  products: OYLicenseProduct[];
}

export interface OYDRM {
  /**
   * 换发许可证：未过期缓存直接复用（剩余不足 1 小时自动换新），forceRefresh 强制换发。
   * 游戏未开启 DRM 时 reject，错误对象的 errorCode 为 "drm_disabled"（游戏不应做任何门控）。
   */
  GetLicense(forceRefresh?: boolean): Promise<OYDRMLicense>;

  /** 基于最近一次许可证同步查询：玩家是否拥有指定 sku 的权益。 */
  HasProduct(sku: string): boolean;
}

export interface OYPlayWebSDK {
  readonly CloudStorage: OYCloudStorage;
  readonly Player: OYPlayer;
  readonly Products: OYProducts;
  readonly DRM: OYDRM;
}

declare global {
  interface Window {
    /** 由 OY-Play Web 游戏基座在游戏首个脚本执行前注入。 */
    readonly oyapi: OYPlayWebSDK;
  }

  interface WindowEventMap {
    "oyapi:ready": CustomEvent<OYPlayWebSDK>;
  }
}

export {};
