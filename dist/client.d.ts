/**
 * 优标宝开放 API TypeScript 客户端 —— 零运行时依赖（原生 fetch）。
 * 生成层在 schema.d.ts（勿手改），本文件实现 SDK-DESIGN.md 的全部体验。
 */
import type { components } from "./schema.js";
import { ResponseMeta } from "./errors.js";
/** 开放 API 默认基地址（`/api/v1/open`）。 */
export declare const DEFAULT_BASE_URL = "https://app.isud.cn/api/v1/open";
/** MCP JSON-RPC 主端点基地址（`/api/v1`）。 */
export declare const MCP_BASE_URL = "https://app.isud.cn/api/v1";
type Schemas = components["schemas"];
/** 单条商标档案记录。 */
export type TrademarkItem = Schemas["TrademarkItem"];
/** 点数余额与用量统计。 */
export type OpenApiUsage = Schemas["OpenApiUsage"];
/** 商标检索与冲突判定结果，含 conclusion 与 summary。 */
export type TrademarkSearchResult = Schemas["TrademarkSearchResult"];
/** 单次调用的请求日志条目。 */
export type RequestLogItem = Schemas["RequestLogItem"];
/** 工作台汇总统计数据。 */
export type WorkbenchStats = Schemas["WorkbenchStats"];
/** 构造 {@link Client} 的可选配置。 */
export interface ClientOptions {
    /** API 密钥；省略时自动读取环境变量 `ISUD_API_KEY`。 */
    apiKey?: string;
    /** 自定义 API 基地址；默认 {@link DEFAULT_BASE_URL}。 */
    baseUrl?: string;
    /** 单次请求超时（毫秒）。 */
    timeout?: number;
    /** 可重试错误的最大重试次数。 */
    maxRetries?: number;
    /** 测试注入；签名与全局 fetch 一致。 */
    fetch?: typeof globalThis.fetch;
}
/**
 * 优标宝开放 API 客户端。
 *
 * 零运行时依赖，基于原生 `fetch`；所有方法自动附带 API Key、解析统一信封、
 * 处理 429/Retry-After 退避，并在 `lastMeta` 回读本次扣点与追踪 ID。
 *
 * @example
 * ```ts
 * const client = new Client(); // 读取 ISUD_API_KEY
 * const r = await client.searchTrademarks({ jurisdictionCode: "CN", keyword: "优标宝" });
 * console.log(r.conclusion, client.lastMeta.creditsCharged);
 * ```
 */
export declare class Client {
    /** 当前生效的 API 基地址。 */
    readonly baseUrl: string;
    /** 当前生效的最大重试次数。 */
    readonly maxRetries: number;
    private readonly apiKey;
    private readonly timeout;
    private readonly fetchFn;
    /** 最近一次调用的响应元数据（追踪 ID / 扣点 / 限流 / 幂等重放）。 */
    lastMeta: ResponseMeta;
    /** 创建客户端；配置项见 {@link ClientOptions}。 */
    constructor(opts?: ClientOptions);
    private buildMeta;
    private request;
    private checkSize;
    /**
     * 商标检索与冲突判定（10 点）。自动附带幂等键，429 时按 Retry-After 退避。
     * @param body 检索条件；`jurisdictionCode` 必填，`keyword`/`owner` 至少一项。
     * @param idempotencyKey 自定义幂等键；省略时自动生成。
     */
    searchTrademarks(body: {
        jurisdictionCode: string;
        keyword?: string;
        owner?: string;
        niceClasses?: string[];
        status?: string[];
        current?: number;
        size?: number;
        saveReport?: boolean;
        reportTitle?: string;
        intentMark?: string;
        connectorCode?: string;
    }, idempotencyKey?: string): Promise<TrademarkSearchResult>;
    /**
     * 外观设计检索（10 点）。按关键词与洛迦诺分类查找外观设计。
     * @param body 检索条件；`jurisdictionCode` 与 `keyword` 必填。
     * @param idempotencyKey 自定义幂等键；省略时自动生成。
     */
    searchDesigns(body: {
        jurisdictionCode: string;
        keyword: string;
        locarnoClasses?: string[];
        status?: string[];
        owner?: string;
        saveReport?: boolean;
        reportTitle?: string;
    }, idempotencyKey?: string): Promise<unknown>;
    /**
     * 商标档案分页列表（读类 1 点）。支持关键词、状态、尼斯类等多维筛选。
     * @param params 筛选与分页条件，默认返回第一页。
     */
    listTrademarks(params?: {
        current?: number;
        size?: number;
        keyword?: string;
        markText?: string;
        ownerName?: string;
        status?: string;
        niceClass?: string;
        markType?: string;
        riskLevel?: string;
        sortBy?: string;
        isOwned?: boolean;
        isWatched?: boolean;
    }): Promise<{
        current: number;
        size: number;
        total: number;
        records: TrademarkItem[];
    }>;
    /**
     * 自动翻页迭代商标档案，逐条 yield，直到取完或到达 `maxPages`。
     * @param filters 与 {@link Client.listTrademarks} 相同的筛选条件。
     * @param size 每页条数（1~100）。
     * @param maxPages 最多翻多少页；省略则翻到结束。
     */
    listTrademarksAll(filters?: Parameters<Client["listTrademarks"]>[0], size?: number, maxPages?: number): AsyncGenerator<TrademarkItem>;
    /** 排查报告分页列表（读类 1 点）。 */
    listReports(current?: number, size?: number): Promise<unknown>;
    /** 工作台汇总统计（读类 1 点）。 */
    getWorkbenchStats(): Promise<WorkbenchStats>;
    /** 查询点数余额与用量明细（读类 1 点）。 */
    getUsage(): Promise<OpenApiUsage>;
    /**
     * 按追踪 ID 回查单次调用的请求日志（读类 1 点）。
     * @param requestId 调用返回的 `requestId`，长度 1~64。
     */
    queryRequestLog(requestId: string): Promise<RequestLogItem | null>;
    /**
     * 图形检索：维也纳 VCL10 分类、关键词换码、分类树、以图搜图（读类 1 点）。
     * @param params 由 `mode` 决定的查询参数，返回 `data` 原始 JSON。
     */
    /**
     * 全球 28 法域商标全库检索（1.57 亿条，读类 1 点）。
     * @param params q（必填）、field、office、status、owner、cls、limit、offset；返回 `data` 原始 JSON。
     */
    queryGlobalTrademarks(params?: Record<string, string | number | boolean | undefined>): Promise<unknown>;
    queryVienna(params?: Record<string, string | number | boolean | undefined>): Promise<unknown>;
    /**
     * 商标公告查询：CN 公告明细与期号、全球多局事件（读类 1 点）。
     * @param params 由 `mode` 决定的查询参数，返回 `data` 原始 JSON。
     */
    queryGazette(params?: Record<string, string | number | boolean | undefined>): Promise<unknown>;
    /**
     * 评审文书查询：CNIPA 裁定书（读类 1 点）。
     * @param params 由 `mode` 决定的查询参数，返回 `data` 原始 JSON。
     */
    queryReview(params?: Record<string, string | number | boolean | undefined>): Promise<unknown>;
    /**
     * 海关备案查询（读类 1 点，可选接入）。
     * @param params 由 `mode` 决定的查询参数，返回 `data` 原始 JSON。
     */
    queryIpr(params?: Record<string, string | number | boolean | undefined>): Promise<unknown>;
    /** MCP 服务探活，返回服务状态与可用工具数（不解析信封，不扣点）。 */
    getMcpHealth(): Promise<{
        status: string;
        toolCount: number;
    }>;
    /**
     * 调用 MCP JSON-RPC 主端点（不解析信封，不扣点）。
     * @param method JSON-RPC 方法名。
     * @param params 方法参数。
     * @param id 请求 ID，默认 1。
     */
    callMcp(method: string, params?: Record<string, unknown>, id?: number): Promise<unknown>;
}
export {};
//# sourceMappingURL=client.d.ts.map