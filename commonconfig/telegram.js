/**
 * Telegram-Core 配置：`data/server_bots/{port}/telegram.yaml`
 */
import path from "path";
import { fileURLToPath } from "url";
import fs from "fs/promises";
import fsSync from "fs";
import ConfigBase from "../../../src/infrastructure/commonconfig/commonconfig.js";
import RuntimeUtil from "../../../src/utils/runtime-util.js";
import { resolveServerPort } from "../shared.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_TEMPLATE = path.join(__dirname, "telegram.default.yaml");

export default class TelegramConfig extends ConfigBase {
  constructor() {
    super({
      name: "telegram",
      displayName: "Telegram 通道配置",
      description: "Telegram AgentRuntime（node-telegram-bot-api 轮询）",
      filePath: (runtimeConfig) => {
        const port = resolveServerPort(runtimeConfig ?? global.runtimeConfig);
        if (!port) throw new Error("TelegramConfig: 需要端口 (global.runtimeConfig.port 或 node app server <port>)");
        return path.join("data", "server_bots", String(port), "telegram.yaml");
      },
      fileType: "yaml",
      schema: {
        fields: {
          enabled: { type: "boolean", label: "启用", default: false, component: "Switch", group: "基础" },
          tokens: { type: "array", label: "AgentRuntime Token 列表", itemType: "string", default: [], component: "Tags", group: "凭证" },
          proxy: { type: "string", label: "HTTP 代理", description: "可选，如 http://127.0.0.1:7890", component: "Input", group: "网络" },
          reverseProxy: { type: "string", label: "API 反代根 URL", description: "可选，自建 Telegram API 时填写", component: "Input", group: "网络" },
          dmPolicy: { type: "string", label: "私聊策略", enum: ["open", "allowlist", "disabled"], default: "open", component: "Select", group: "策略" },
          groupPolicy: { type: "string", label: "群策略", enum: ["open", "allowlist", "disabled"], default: "open", component: "Select", group: "策略" },
          allowFrom: { type: "array", label: "私聊白名单(user id)", itemType: "string", default: [], component: "Tags", group: "策略" },
          groupAllowFrom: { type: "array", label: "群白名单(user id)", itemType: "string", default: [], component: "Tags", group: "策略" },
          responsePrefix: { type: "string", label: "回复前缀", component: "Input", group: "发送" },
        },
      },
    });
  }

  async read(useCache = true) {
    let targetPath;
    try {
      targetPath = this.getFilePath();
    } catch {
      return await super.read(useCache);
    }
    if (!fsSync.existsSync(targetPath) && fsSync.existsSync(DEFAULT_TEMPLATE)) {
      try {
        await fs.mkdir(path.dirname(targetPath), { recursive: true });
        await fs.copyFile(DEFAULT_TEMPLATE, targetPath);
        RuntimeUtil.makeLog("info", `[Telegram] 已从默认模板创建: ${targetPath}`, "TelegramConfig");
      } catch (e) {
        RuntimeUtil.makeLog("warn", `[Telegram] 创建默认配置失败: ${e?.message}`, "TelegramConfig");
      }
    }
    return await super.read(useCache);
  }

  async write(data, options = {}) {
    return await super.write(data, { ...options, cleanEmpty: true });
  }
}
