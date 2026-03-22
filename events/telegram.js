/**
 * Telegram 事件监听：`telegram.message` / `telegram.notice` / `telegram.request` → `plugins.deal`
 * 与 node-telegram-bot-api `processUpdate` 分类一致（见包内 src/telegram.js）
 */
import EventListenerBase from "../../../src/infrastructure/listener/base.js";
import { errorHandler, ErrorCodes } from "../../../src/utils/error-handler.js";

function messageToString(msg) {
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

export default class TelegramEvent extends EventListenerBase {
  _listenersInitialized = false;

  constructor() {
    super("telegram");
  }

  async init() {
    if (this._listenersInitialized) return;
    const bot = this.bot || Bot;
    bot.on("telegram.message", (e) => this.handleMessage(e));
    bot.on("telegram.notice", (e) => this.handleNotice(e));
    bot.on("telegram.request", (e) => this.handleRequest(e));
    this._listenersInitialized = true;
  }

  normalizeBase(e) {
    e.bot = e.bot || (e.self_id ? Bot[e.self_id] : null);
    if (!e.bot) {
      Bot.makeLog("warn", `[Telegram] Bot 不存在: ${e.self_id}`, e.self_id);
      return false;
    }
    this.ensureEventId(e);
    if (!this.markProcessed(e)) return false;
    this.markAdapter(e, { isTelegram: true });
    return true;
  }

  setupReplyMessage(e) {
    if (e.reply || !e.bot?.tasker) return;
    const tasker = e.bot.tasker;
    e.reply = async (msg = "") => {
      if (msg == null) return false;
      try {
        if (e.message_type === "group" && (e.group_id || e.chat_id)) return await tasker.sendGroupMsg(e, msg);
        if (e.message_type === "private" && e.user_id) return await tasker.sendFriendMsg(e, msg);
        Bot.makeLog("warn", "[Telegram] 无法发送", e.self_id);
        return false;
      } catch (err) {
        errorHandler.handle(err, { context: "TelegramEvent.reply", selfId: e.self_id, code: ErrorCodes.SYSTEM_ERROR }, true);
        return false;
      }
    };
  }

  /**
   * callback / shipping / pre_checkout / inline 等与 sendMessage 不同的应答，走 Bot API 对应方法
   */
  setupReplyRequest(e) {
    if (e.reply || !e.bot?.telegram) return;
    const api = e.bot.telegram;
    const ev = e.telegram_ntba_event;

    if (ev === "callback_query") {
      const cq = e.telegram_payload;
      e.reply = async (msg = "", showAlert = false) => {
        if (!cq?.id) return false;
        const text = messageToString(msg).slice(0, 200);
        await api.answerCallbackQuery(cq.id, { text, show_alert: Boolean(showAlert) });
        return true;
      };
      return;
    }

    if (ev === "shipping_query") {
      const sq = e.telegram_payload;
      e.answerShippingQuery = (ok, options = {}) => {
        if (!sq?.id) return Promise.resolve(false);
        return api.answerShippingQuery(sq.id, ok, options);
      };
      return;
    }

    if (ev === "pre_checkout_query") {
      const pq = e.telegram_payload;
      e.answerPreCheckoutQuery = (ok, options = {}) => {
        if (!pq?.id) return Promise.resolve(false);
        return api.answerPreCheckoutQuery(pq.id, ok, options);
      };
      return;
    }

    if (ev === "inline_query") {
      const iq = e.telegram_payload;
      e.answerInlineQuery = (results, form = {}) => {
        if (!iq?.id) return Promise.resolve(false);
        return api.answerInlineQuery(iq.id, results, form);
      };
    }
  }

  async handleMessage(e) {
    try {
      if (!this.normalizeBase(e)) return;
      if (e.post_type === "message") this.setupReplyMessage(e);
      await this.plugins.deal(e);
    } catch (err) {
      errorHandler.handle(err, { context: "TelegramEvent.handleMessage", selfId: e?.self_id, code: ErrorCodes.SYSTEM_ERROR }, true);
      Bot.makeLog("error", `[Telegram] 处理失败: ${err?.message}`, e?.self_id, err);
    }
  }

  async handleNotice(e) {
    try {
      if (!this.normalizeBase(e)) return;
      await this.plugins.deal(e);
    } catch (err) {
      errorHandler.handle(err, { context: "TelegramEvent.handleNotice", selfId: e?.self_id, code: ErrorCodes.SYSTEM_ERROR }, true);
      Bot.makeLog("error", `[Telegram] notice 处理失败: ${err?.message}`, e?.self_id, err);
    }
  }

  async handleRequest(e) {
    try {
      if (!this.normalizeBase(e)) return;
      this.setupReplyRequest(e);
      await this.plugins.deal(e);
    } catch (err) {
      errorHandler.handle(err, { context: "TelegramEvent.handleRequest", selfId: e?.self_id, code: ErrorCodes.SYSTEM_ERROR }, true);
      Bot.makeLog("error", `[Telegram] request 处理失败: ${err?.message}`, e?.self_id, err);
    }
  }
}
