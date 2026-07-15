/**
 * Telegram-Core 共享常量（对齐 Yunzai：用户/群 ID 带 `tg_` 前缀）
 */

export const TG_PREFIX = "tg_";

/** AgentRuntime API 的 chat.id / user.id 转为 XRK self_id */
export function toSelfId(telegramNumericId) {
  const n = telegramNumericId == null ? "" : String(telegramNumericId).trim();
  return n ? `${TG_PREFIX}${n}` : "";
}

export function resolveServerPort(runtimeConfig) {
  const fromCfg = runtimeConfig?.port ?? runtimeConfig?._port;
  if (fromCfg != null && !Number.isNaN(Number(fromCfg))) return Number(fromCfg);
  const idx = process.argv.indexOf("server");
  if (idx >= 0 && process.argv[idx + 1]) {
    const p = parseInt(process.argv[idx + 1], 10);
    if (!Number.isNaN(p)) return p;
  }
  return null;
}

/** 去掉 `tg_` 前缀，得到 Telegram 侧数字 id 字符串 */
export function stripTgPrefix(id) {
  const s = String(id ?? "").trim();
  if (!s) return "";
  return s.startsWith(TG_PREFIX) ? s.slice(TG_PREFIX.length) : s;
}
