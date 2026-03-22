/**
 * 与 node-telegram-bot-api `processUpdate` 对齐的更新分类（见包内 src/telegram.js processUpdate）
 *
 * - message-like：可映射为统一 `telegram.message`（带 telegram_ntba_event）
 * - notice / request：映射为 `telegram.notice` / `telegram.request`
 */

/** 与库中 Message 形态一致、可走文本提取与 sendMessage 回复的更新名 */
export const MESSAGE_LIKE_NTBA_EVENTS = new Set([
  "message",
  "edited_message",
  "channel_post",
  "edited_channel_post",
  "business_message",
  "edited_business_message",
]);

/** 库 processUpdate 中除 message-like 外会 emit 的其余事件名（与文档 usage/events 一致） */
export const OTHER_NTBA_UPDATE_EVENTS = [
  "business_connection",
  "deleted_business_messages",
  "message_reaction",
  "message_reaction_count",
  "inline_query",
  "chosen_inline_result",
  "callback_query",
  "shipping_query",
  "pre_checkout_query",
  "poll",
  "poll_answer",
  "chat_member",
  "my_chat_member",
  "chat_join_request",
  "chat_boost",
  "removed_chat_boost",
];

/** @returns {'notice'|'request'} */
export function classifyPostType(ntbaEvent) {
  if (
    ntbaEvent === "inline_query" ||
    ntbaEvent === "chosen_inline_result" ||
    ntbaEvent === "callback_query" ||
    ntbaEvent === "shipping_query" ||
    ntbaEvent === "pre_checkout_query"
  ) {
    return "request";
  }
  return "notice";
}

/** 插件/回复：字符串或 segment 数组 → 纯文本 */
export function messageToString(msg) {
  if (msg == null) return "";
  if (typeof msg === "string") return msg;
  if (Array.isArray(msg)) {
    return msg
      .map((m) => {
        if (typeof m === "string") return m;
        if (m?.type === "text" && m.text != null) return String(m.text);
        return "";
      })
      .join("");
  }
  return String(msg);
}

export function extractDisplayText(msg) {
  if (!msg || typeof msg !== "object") return "";
  let text = msg.text ?? msg.caption ?? "";
  if (text) return text;
  if (msg.sticker) return "[贴纸]";
  if (msg.photo?.length) return "[图片]";
  if (msg.document) return "[文件]";
  if (msg.voice) return "[语音]";
  if (msg.video) return "[视频]";
  if (msg.animation) return "[动画]";
  if (msg.audio) return "[音频]";
  if (msg.poll) return `[投票] ${msg.poll.question ?? ""}`;
  if (msg.contact) return "[联系人]";
  if (msg.location) return "[位置]";
  if (msg.venue) return "[地点]";
  if (msg.game) return "[游戏]";
  if (msg.dice) return `[骰子] ${msg.dice.emoji ?? ""}`;
  if (msg.web_app_data) return "[WebApp数据]";
  return "[消息]";
}
