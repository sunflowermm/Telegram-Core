/**
 * Telegram Tasker：对齐 node-telegram-bot-api `processUpdate` 的全部更新类型。
 * - Message 类：`message` / `edited_*` / `channel_post` / `business_*` → 统一 `telegram.message`（`telegram_ntba_event` 区分）
 * - 其余更新 → `telegram.notice` 或 `telegram.request`（`telegram_ntba_event` + `telegram_payload`）
 *
 * ID：`tg_${id}`（与 Yunzai 插件约定一致）
 */
process.env.NTBA_FIX_350 = "1";

import TelegramBot from "node-telegram-bot-api";
import RuntimeUtil from "../../../src/utils/runtime-util.js";
import { TaskerBase } from "../../../src/infrastructure/tasker/tasker-base.js";
import { EventNormalizer } from "../../../src/utils/event-normalizer.js";
import { stripTgPrefix, toSelfId } from "../shared.js";
import {
  MESSAGE_LIKE_NTBA_EVENTS,
  OTHER_NTBA_UPDATE_EVENTS,
  classifyPostType,
  extractDisplayText,
  messageToString,
} from "../internal/updates.js";

function normalizeAllowEntry(raw) {
  return stripTgPrefix(String(raw ?? "").trim());
}

function isAllowedByAllowlist(allowFrom, userId) {
  const list = Array.isArray(allowFrom) ? allowFrom.map(normalizeAllowEntry).filter(Boolean) : [];
  if (list.length === 0) return false;
  if (list.includes("*")) return true;
  const uid = normalizeAllowEntry(userId);
  return uid ? list.includes(uid) : false;
}

function buildPollingOptions(runtimeConfig) {
  const opts = { polling: true };
  const p = (runtimeConfig?.proxy ?? "").trim();
  if (p) opts.request = { proxy: p };
  const base = (runtimeConfig?.reverseProxy ?? "").trim().replace(/\/+$/, "");
  if (base) opts.baseApiUrl = base;
  return opts;
}

/** 从 Message 解析发送者侧 user_id（频道无 from 时用 sender_chat） */
function resolveActorUserPrefixed(msg) {
  if (msg.from) return toSelfId(msg.from.id);
  if (msg.sender_chat) return toSelfId(msg.sender_chat.id);
  if (msg.chat) return toSelfId(msg.chat.id);
  return null;
}

class TelegramTasker {
  id = "Telegram";
  name = "Telegram";
  path = "telegram";

  async _getCfg() {
    const config = global.CommonConfigRegistry?.get?.("telegram");
    if (!config?.read) return null;
    try {
      return await config.read(true);
    } catch (e) {
      AgentRuntime.makeLog("warn", `[Telegram] 读取配置失败: ${e?.message}`, "Telegram");
      return null;
    }
  }

  async load() {
    const runtimeConfig = await this._getCfg();
    if (!runtimeConfig?.enabled) {
      AgentRuntime.makeLog("info", "[Telegram] 未启用，跳过", "Telegram");
      return;
    }
    const tokens = Array.isArray(runtimeConfig.tokens) ? runtimeConfig.tokens.map((t) => String(t).trim()).filter(Boolean) : [];
    if (!tokens.length) {
      AgentRuntime.makeLog("warn", "[Telegram] tokens 为空", "Telegram");
      return;
    }
    const opts = buildPollingOptions(runtimeConfig);
    for (let i = 0; i < tokens.length; i++) {
      if (i > 0) await RuntimeUtil.sleep(5000);
      try {
        await this._connectToken(tokens[i], opts, runtimeConfig);
      } catch (err) {
        AgentRuntime.makeLog("error", `[Telegram] 连接失败: ${err?.message}`, "Telegram", err);
      }
    }
  }

  /**
   * 绑定库会发出的全部更新事件（与 src/telegram.js processUpdate 一致，message 类不重复监听子类型如 text/photo）
   */
  _bindNtbaUpdateEvents(api, selfId) {
    for (const name of MESSAGE_LIKE_NTBA_EVENTS) {
      api.on(name, (msg) => {
        void this._dispatchMessageLike(selfId, msg, name);
      });
    }

    for (const name of OTHER_NTBA_UPDATE_EVENTS) {
      api.on(name, (payload) => {
        this._emitStructuredUpdate(selfId, name, payload);
      });
    }
  }

  _emitStructuredUpdate(selfId, ntbaEvent, payload) {
    const postType = classifyPostType(ntbaEvent);
    const channel = postType === "request" ? "telegram.request" : "telegram.notice";
    const data = {
      post_type: postType,
      self_id: selfId,
      time: Math.floor(Date.now() / 1000),
      telegram_ntba_event: ntbaEvent,
      telegram_payload: payload,
      tasker: "telegram",
      isTelegram: true,
    };
    data.bot = AgentRuntime[selfId] || null;
    data.event_id = `tg_${selfId}_${ntbaEvent}_${data.time}_${Math.random().toString(36).slice(2, 10)}`;
    AgentRuntime.em(channel, data);
  }

  async _connectToken(token, pollingOpts, runtimeConfig) {
    const api = new TelegramBot(token, pollingOpts);
    api.on("polling_error", (err) => AgentRuntime.makeLog("error", `[Telegram] polling_error: ${err?.message}`, "Telegram", err));

    let me;
    try {
      me = await api.getMe();
    } catch (err) {
      AgentRuntime.makeLog("error", `[Telegram] getMe 失败: ${err?.message}`, "Telegram", err);
      try {
        await api.stopPolling();
      } catch {
        /* ignore */
      }
      return;
    }
    if (!me?.id) {
      AgentRuntime.makeLog("error", "[Telegram] getMe 无 id", "Telegram");
      return;
    }

    const selfId = toSelfId(me.id);
    TaskerBase.createBotInstance(
      {
        id: selfId,
        name: me.username ? `@${me.username}` : me.first_name || "Telegram",
        type: "telegram",
        info: {
          avatar: null,
          telegram_username: me.username,
          telegram_id: me.id,
          version: { id: "telegram", name: "Telegram", version: "node-telegram-bot-api" },
        },
        tasker: this,
      },
      AgentRuntime
    );

    const inst = AgentRuntime[selfId];
    inst.telegram = api;
    inst._ready = true;

    this._bindNtbaUpdateEvents(api, selfId);

    AgentRuntime.makeLog("mark", `[Telegram] 已连接 ${selfId} (${me.username || me.first_name})，已订阅全部 NTBA 更新事件`, selfId);
    AgentRuntime.em(`connect.${selfId}`, { self_id: selfId });
  }

  async _dispatchMessageLike(selfId, msg, ntbaEvent) {
    const runtimeConfig = await this._getCfg();
    const merged = runtimeConfig ?? {};
    const chat = msg.chat;
    if (!chat) return;

    const chatType = chat.type;
    const isPrivate = chatType === "private";
    const isGroup = chatType === "group" || chatType === "supergroup";
    const isChannel = chatType === "channel";

    if (!isPrivate && !isGroup && !isChannel) return;

    const userPrefixed = resolveActorUserPrefixed(msg);
    if (!userPrefixed) return;

    if (isGroup || isChannel) {
      if (merged.groupPolicy === "disabled") return;
      if (merged.groupPolicy === "allowlist" && !isAllowedByAllowlist(merged.groupAllowFrom, userPrefixed)) return;
    } else {
      if (merged.dmPolicy === "disabled") return;
      if (merged.dmPolicy === "allowlist" && !isAllowedByAllowlist(merged.allowFrom, userPrefixed)) return;
    }

    const text = extractDisplayText(msg);
    const groupId = !isPrivate ? toSelfId(chat.id) : null;

    const data = {
      post_type: "message",
      message_type: isPrivate ? "private" : "group",
      self_id: selfId,
      user_id: userPrefixed,
      group_id: groupId,
      chat_id: groupId,
      message_id: msg.message_id,
      raw_message: text,
      msg: text,
      message: [{ type: "text", text }],
      time: msg.date || Math.floor(Date.now() / 1000),
      telegram_chat_type: chatType,
      telegram_ntba_event: ntbaEvent,
      telegram_message: msg,
    };
    data.bot = AgentRuntime[selfId] || null;
    if (!data.bot) {
      AgentRuntime.makeLog("warn", `[Telegram] AgentRuntime 不存在: ${selfId}`, selfId);
      return;
    }
    data.event_id = `tg_${selfId}_${ntbaEvent}_${msg.message_id}_${data.time}`;
    data.tasker = "telegram";
    data.isTelegram = true;
    data.isGroup = !isPrivate;
    data.isPrivate = isPrivate;

    const from = msg.from;
    data.sender = {
      user_id: userPrefixed,
      nickname: from
        ? [from.first_name, from.last_name].filter(Boolean).join(" ") || from.username || userPrefixed
        : msg.sender_chat?.title || userPrefixed,
      card: from?.username ? `@${from.username}` : userPrefixed,
    };
    EventNormalizer.normalize(data, {
      defaultPostType: "message",
      defaultMessageType: data.message_type,
      defaultSubType: isPrivate ? "friend" : "normal",
      defaultUserId: userPrefixed,
    });
    AgentRuntime.makeLog("info", `[Telegram] ${ntbaEvent} ${selfId} <= ${groupId || userPrefixed}`, selfId);
    AgentRuntime.em("telegram.message", data);
  }

  async sendFriendMsg(data, msg) {
    const selfId = data?.self_id;
    const uid = stripTgPrefix(data?.user_id);
    if (!selfId || !uid) return null;
    return this._sendText(selfId, uid, msg, data);
  }

  async sendGroupMsg(data, msg) {
    const selfId = data?.self_id;
    const gid = stripTgPrefix(data?.group_id ?? data?.chat_id);
    if (!selfId || !gid) return null;
    return this._sendText(selfId, gid, msg, data);
  }

  async _sendText(selfId, chatId, msg, data) {
    const inst = AgentRuntime[selfId];
    const api = inst?.telegram;
    if (!api) throw new Error(`Telegram 实例不可用: ${selfId}`);

    const runtimeConfig = await this._getCfg();
    let text = messageToString(msg);
    const prefix = runtimeConfig?.responsePrefix;
    if (prefix && typeof prefix === "string") text = prefix.trim() + text;
    text = text.slice(0, 4096);

    const opts = {};
    if (data?.message_id != null) opts.reply_to_message_id = data.message_id;

    const sent = await api.sendMessage(chatId, text, opts);
    return { message_id: sent?.message_id };
  }
}

const _telegramTasker = new TelegramTasker();
if (!AgentRuntime.tasker?.some((t) => t?.path === _telegramTasker.path)) AgentRuntime.tasker.push(_telegramTasker);
