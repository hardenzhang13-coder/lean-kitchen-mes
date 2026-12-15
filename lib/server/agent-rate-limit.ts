const WINDOW_MS = 60 * 1000;
const DEFAULT_LIMIT_PER_WINDOW = Number(
  process.env.AGENT_RATE_LIMIT_PER_MINUTE ?? "60"
);
const MAX_TRACKED_KEYS = 1000;

export interface AgentRateLimitResult {
  allowed: boolean;
  retryAfterSeconds: number;
}

/**
 * Agent 机器令牌限流：单令牌每分钟请求上限。
 *
 * 与 `LoginRateLimiter` 的区别：登录限流按「失败次数 + 用户名/IP」计，
 * 这里按「单枚令牌的请求次数」计——防止令牌泄露后被用于批量抓取或写入。
 *
 * 固定窗口计数，单实例部署下内存计数即可；多实例部署时需改为共享存储。
 */
export class AgentRateLimiter {
  private readonly byCredential = new Map<number, number[]>();

  constructor(private readonly limitPerWindow: number = DEFAULT_LIMIT_PER_WINDOW) {}

  consume(credentialId: number, now = Date.now()): AgentRateLimitResult {
    this.prune(now);
    const hits = (this.byCredential.get(credentialId) ?? []).filter(
      (value) => now - value < WINDOW_MS
    );

    if (hits.length >= this.limitPerWindow) {
      this.byCredential.set(credentialId, hits);
      const oldest = Math.min(...hits);
      return {
        allowed: false,
        retryAfterSeconds: Math.max(
          1,
          Math.ceil((WINDOW_MS - (now - oldest)) / 1000)
        ),
      };
    }

    hits.push(now);
    this.byCredential.set(credentialId, hits);
    return { allowed: true, retryAfterSeconds: 0 };
  }

  reset(credentialId: number): void {
    this.byCredential.delete(credentialId);
  }

  private prune(now: number): void {
    if (this.byCredential.size < MAX_TRACKED_KEYS) return;
    for (const [key, values] of this.byCredential) {
      const kept = values.filter((value) => now - value < WINDOW_MS);
      if (kept.length === 0) this.byCredential.delete(key);
      else this.byCredential.set(key, kept);
    }
  }
}

export const agentRateLimiter = new AgentRateLimiter();
