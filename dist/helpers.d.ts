/** 结果展示与导出 helper —— 与 Python SDK extras 对齐，示例直接复用。 */
import type { TrademarkSearchResult } from "./client.js";
/**
 * 把毫秒时间戳格式化为 `YYYY-MM-DD`。
 * @param ms 毫秒时间戳；为空或非法时返回 `"未知"`。
 */
export declare function formatDateMs(ms?: number | null): string;
/**
 * 生成风险统计单行摘要（命中数 + 高/中/低风险分布）。
 * @param data 检索结果；为空时返回 `"无结果"`。
 */
export declare function riskSummary(data?: Partial<TrademarkSearchResult> | null): string;
/**
 * 把检索结果排版成可读的多行文本（含法域、关键词、风险、结论、前 N 条记录）。
 * @param data 检索结果；为空时返回占位提示。
 * @param limit 最多展示的记录条数，默认 10。
 */
export declare function formatSearchResult(data?: Partial<TrademarkSearchResult> | null, limit?: number): string;
/**
 * 把对象数组转成 CSV 文本（含 UTF-8 BOM，便于 Excel 打开中文）。
 * @param rows 数据行；空数组返回空串。
 * @param columns 指定列及顺序；省略时取第一行的键。
 */
export declare function toCsv(rows: Record<string, unknown>[], columns?: string[]): string;
//# sourceMappingURL=helpers.d.ts.map