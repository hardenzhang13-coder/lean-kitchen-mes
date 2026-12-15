/**
 * Agent 对外接入协议常量（前后端共用，勿放服务端私有逻辑）。
 */

/**
 * Agent 对外接口前缀。
 * 机器令牌只对本前缀放行；带机器令牌访问任何业务 API 一律 401。
 */
export const AGENT_API_PREFIX = "/api/agent/";

/** 机器令牌前缀，便于人眼辨认与日志排查。 */
export const AGENT_TOKEN_PREFIX = "kmes_";
