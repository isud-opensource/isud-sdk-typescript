"use strict";
/**
 * 优标宝开放 API TypeScript 客户端 —— 零运行时依赖（原生 fetch）。
 * 生成层在 schema.d.ts（勿手改），本文件实现 SDK-DESIGN.md 的全部体验。
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.Client = exports.MCP_BASE_URL = exports.DEFAULT_BASE_URL = void 0;
const errors_js_1 = require("./errors.js");
const retry_js_1 = require("./retry.js");
/** 开放 API 默认基地址（`/api/v1/open`）。 */
exports.DEFAULT_BASE_URL = "https://app.isud.cn/api/v1/open";
/** MCP JSON-RPC 主端点基地址（`/api/v1`）。 */
exports.MCP_BASE_URL = "https://app.isud.cn/api/v1";
function readInt(v) {
    if (v == null)
        return undefined;
    const n = Number(v);
    return Number.isFinite(n) ? n : undefined;
}
/** 跨平台读环境变量，不硬依赖 Node 类型定义（浏览器环境安全）。 */
function readEnvKey() {
    const g = globalThis;
    return g.process?.env?.ISUD_API_KEY;
}
/** 幂等键生成：优先 crypto.randomUUID，回退随机串。 */
function newIdempotencyKey() {
    const c = globalThis.crypto;
    if (c?.randomUUID)
        return c.randomUUID().replace(/-/g, "");
    return `${Date.now().toString(36)}${Math.random().toString(36).slice(2)}`;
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
class Client {
    /** 当前生效的 API 基地址。 */
    baseUrl;
    /** 当前生效的最大重试次数。 */
    maxRetries;
    apiKey;
    timeout;
    fetchFn;
    /** 最近一次调用的响应元数据（追踪 ID / 扣点 / 限流 / 幂等重放）。 */
    lastMeta = (0, errors_js_1.emptyMeta)();
    /** 创建客户端；配置项见 {@link ClientOptions}。 */
    constructor(opts = {}) {
        const key = opts.apiKey ?? readEnvKey();
        if (!key) {
            throw new errors_js_1.ValidationError("缺少 API 密钥：请传入 apiKey 或设置环境变量 ISUD_API_KEY。密钥在控制台创建（注册即送调用次数）。");
        }
        this.apiKey = key;
        this.baseUrl = (opts.baseUrl ?? exports.DEFAULT_BASE_URL).replace(/\/$/, "");
        this.timeout = opts.timeout ?? 30_000;
        this.maxRetries = opts.maxRetries ?? 3;
        this.fetchFn = opts.fetch ?? globalThis.fetch;
    }
    buildMeta(res, env) {
        const h = res.headers;
        return {
            requestId: env.requestId ?? h.get("x-request-id") ?? undefined,
            creditsCharged: readInt(h.get("x-credits-charged")),
            creditsRemaining: readInt(h.get("x-credits-remaining")),
            rateLimit: readInt(h.get("x-ratelimit-limit")),
            rateRemaining: readInt(h.get("x-ratelimit-remaining")),
            idempotentReplay: (h.get("idempotency-replayed") ?? "").toLowerCase() === "true",
            httpStatus: res.status,
        };
    }
    async request(method, path, opts = {}) {
        const root = (opts.baseUrl ?? this.baseUrl).replace(/\/$/, "");
        const url = new URL(root + path);
        if (opts.params) {
            for (const [k, v] of Object.entries(opts.params)) {
                if (v !== undefined)
                    url.searchParams.set(k, String(v));
            }
        }
        const attempts = opts.retries ?? this.maxRetries;
        const headers = {
            "X-API-Key": this.apiKey,
            Accept: "application/json",
            "User-Agent": "isud-tm-ts/1.1.0",
        };
        if (opts.body !== undefined)
            headers["Content-Type"] = "application/json";
        if (opts.idempotent) {
            const key = opts.idempotencyKey ?? newIdempotencyKey();
            if (key.length < 1 || key.length > 128)
                throw new errors_js_1.ValidationError("幂等键长度必须在 1~128 字符之间。");
            headers["Idempotency-Key"] = key;
        }
        const doOnce = async () => {
            let res;
            try {
                res = await this.fetchFn(url.toString(), {
                    method,
                    headers,
                    body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
                    signal: AbortSignal.timeout?.(this.timeout),
                });
            }
            catch (err) {
                throw new errors_js_1.NetworkError(`网络请求失败: ${err.message}`);
            }
            let payload;
            const text = await res.text();
            try {
                payload = text ? JSON.parse(text) : {};
            }
            catch {
                payload = { code: "0001", msg: `HTTP ${res.status} 返回了非 JSON 内容`, data: null };
            }
            if (opts.envelope === false) {
                this.lastMeta = this.buildMeta(res, {});
                if (res.status >= 400)
                    // 已拿到 HTTP 响应（服务端返回的 4xx/5xx）归 ApiError；
                    // 真正的 fetch 失败在上面 catch 分支仍是 NetworkError。
                    throw new errors_js_1.ApiError(`HTTP ${res.status}: ${text.slice(0, 200)}`, {
                        meta: this.lastMeta,
                        statusCode: res.status,
                    });
                return payload;
            }
            const env = (payload && typeof payload === "object" ? payload : {});
            const meta = this.buildMeta(res, env);
            this.lastMeta = meta;
            try {
                (0, errors_js_1.raiseForEnvelope)(env, { httpStatus: res.status, meta });
            }
            catch (err) {
                if (err instanceof errors_js_1.RateLimitError && err.retryAfter == null) {
                    const ra = (0, retry_js_1.parseRetryAfter)(res.headers.get("retry-after"));
                    if (ra != null)
                        err.retryAfter = ra;
                }
                throw err;
            }
            return env.data;
        };
        const safe = method.toUpperCase() === "GET" || !!opts.idempotent;
        return (0, retry_js_1.withRetry)(doOnce, {
            maxRetries: attempts,
            shouldRetry: () => safe,
        });
    }
    // ---------------------------------------------------------------- 本地校验
    checkSize(size) {
        if (!Number.isInteger(size) || size < 1 || size > 100)
            throw new errors_js_1.ValidationError(`size 必须在 1~100 之间（收到 ${size}）。`);
    }
    // ---------------------------------------------------------------- 9 端点
    /**
     * 商标检索与冲突判定（10 点）。自动附带幂等键，429 时按 Retry-After 退避。
     * @param body 检索条件；`jurisdictionCode` 必填，`keyword`/`owner` 至少一项。
     * @param idempotencyKey 自定义幂等键；省略时自动生成。
     */
    async searchTrademarks(body, idempotencyKey) {
        if (body.size != null)
            this.checkSize(body.size);
        if (!body.keyword && !body.owner)
            throw new errors_js_1.ValidationError("keyword 与 owner 至少提供一项。");
        return (await this.request("POST", "/ip/trademark/search", {
            body, idempotent: true, idempotencyKey,
        }));
    }
    /**
     * 外观设计检索（10 点）。按关键词与洛迦诺分类查找外观设计。
     * @param body 检索条件；`jurisdictionCode` 与 `keyword` 必填。
     * @param idempotencyKey 自定义幂等键；省略时自动生成。
     */
    async searchDesigns(body, idempotencyKey) {
        return this.request("POST", "/ip/design/search", {
            body, idempotent: true, idempotencyKey,
        });
    }
    /**
     * 商标档案分页列表（读类 1 点）。支持关键词、状态、尼斯类等多维筛选。
     * @param params 筛选与分页条件，默认返回第一页。
     */
    async listTrademarks(params = {}) {
        if (params.size != null)
            this.checkSize(params.size);
        return (await this.request("GET", "/ip/trademark/list", { params }));
    }
    /**
     * 自动翻页迭代商标档案，逐条 yield，直到取完或到达 `maxPages`。
     * @param filters 与 {@link Client.listTrademarks} 相同的筛选条件。
     * @param size 每页条数（1~100）。
     * @param maxPages 最多翻多少页；省略则翻到结束。
     */
    async *listTrademarksAll(filters = {}, size = 50, maxPages) {
        this.checkSize(size);
        let page = 1;
        let pages = 0;
        while (true) {
            if (maxPages != null && pages >= maxPages)
                return;
            const result = await this.listTrademarks({ ...filters, current: page, size });
            const records = result?.records ?? [];
            for (const r of records)
                yield r;
            pages += 1;
            const total = result?.total ?? 0;
            const totalPages = Math.ceil(total / size);
            if (records.length === 0 || page >= totalPages)
                return;
            page += 1;
        }
    }
    /** 排查报告分页列表（读类 1 点）。 */
    async listReports(current = 1, size = 10) {
        this.checkSize(size);
        return this.request("GET", "/ip/report/list", { params: { current, size } });
    }
    /** 工作台汇总统计（读类 1 点）。 */
    async getWorkbenchStats() {
        return (await this.request("GET", "/ip/workbench/stats"));
    }
    /** 查询点数余额与用量明细（读类 1 点）。 */
    async getUsage() {
        return (await this.request("GET", "/ip/usage"));
    }
    /**
     * 按追踪 ID 回查单次调用的请求日志（读类 1 点）。
     * @param requestId 调用返回的 `requestId`，长度 1~64。
     */
    async queryRequestLog(requestId) {
        if (!requestId || requestId.length > 64)
            throw new errors_js_1.ValidationError("requestId 必须为 1~64 字符。");
        return (await this.request("GET", "/ip/requests", { params: { requestId } }));
    }
    // ---- 数据能力：图形检索 / 商标公告 / 评审文书 / 海关备案（GET，读类 1 点）----
    // 返回 data 原始 JSON，结构随 mode 变化，调用方按传入的 mode 解析。
    /**
     * 图形检索：维也纳 VCL10 分类、关键词换码、分类树、以图搜图（读类 1 点）。
     * @param params 由 `mode` 决定的查询参数，返回 `data` 原始 JSON。
     */
    /**
     * 全球 28 法域商标全库检索（1.57 亿条，读类 1 点）。
     * @param params q（必填）、field、office、status、owner、cls、limit、offset；返回 `data` 原始 JSON。
     */
    async queryGlobalTrademarks(params = {}) {
        return this.request("GET", "/ip/trademark/global", { params });
    }
    async queryVienna(params = {}) {
        return this.request("GET", "/ip/vienna/query", { params });
    }
    /**
     * 商标公告查询：CN 公告明细与期号、全球多局事件（读类 1 点）。
     * @param params 由 `mode` 决定的查询参数，返回 `data` 原始 JSON。
     */
    async queryGazette(params = {}) {
        return this.request("GET", "/ip/gazette/query", { params });
    }
    /**
     * 评审文书查询：CNIPA 裁定书（读类 1 点）。
     * @param params 由 `mode` 决定的查询参数，返回 `data` 原始 JSON。
     */
    async queryReview(params = {}) {
        return this.request("GET", "/ip/review/query", { params });
    }
    /**
     * 海关备案查询（读类 1 点，可选接入）。
     * @param params 由 `mode` 决定的查询参数，返回 `data` 原始 JSON。
     */
    async queryIpr(params = {}) {
        return this.request("GET", "/ip/ipr/query", { params });
    }
    /** MCP 服务探活，返回服务状态与可用工具数（不解析信封，不扣点）。 */
    async getMcpHealth() {
        // /mcp/health 在 openapi 规范中未覆盖 servers，继承全局 /api/v1/open；
        // 只有 MCP JSON-RPC 主端点 /mcp 挂在 /api/v1（见 callMcp）。
        // 这里不传 baseUrl，走默认 DEFAULT_BASE_URL（/api/v1/open）。
        return (await this.request("GET", "/mcp/health", {
            retries: 0, envelope: false,
        }));
    }
    /**
     * 调用 MCP JSON-RPC 主端点（不解析信封，不扣点）。
     * @param method JSON-RPC 方法名。
     * @param params 方法参数。
     * @param id 请求 ID，默认 1。
     */
    async callMcp(method, params, id = 1) {
        return this.request("POST", "/mcp", {
            body: { jsonrpc: "2.0", method, id, ...(params ? { params } : {}) },
            baseUrl: exports.MCP_BASE_URL, retries: 0, envelope: false,
        });
    }
}
exports.Client = Client;
//# sourceMappingURL=client.js.map