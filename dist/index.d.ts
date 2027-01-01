/** 优标宝商标数据开放 API TypeScript SDK 入口。 */
export { Client, DEFAULT_BASE_URL, MCP_BASE_URL } from "./client.js";
export type { TrademarkItem, OpenApiUsage, TrademarkSearchResult, RequestLogItem, WorkbenchStats, ClientOptions, } from "./client.js";
export { SdkError, AuthenticationError, RateLimitError, ValidationError, CapabilityError, ApiError, NetworkError, raiseForEnvelope, } from "./errors.js";
export type { ResponseMeta, EnvelopeLike } from "./errors.js";
export { parseRetryAfter, exponentialBackoff } from "./retry.js";
export * from "./helpers.js";
/** SDK 版本号。 */
export declare const VERSION = "1.1.0";
//# sourceMappingURL=index.d.ts.map