<div align="center">

# ✈️ Telegram-Core

**XRK-AGT 的 Telegram AgentRuntime 通道：基于 [node-telegram-bot-api](https://github.com/yagop/node-telegram-bot-api) 长轮询，事件与库内 `processUpdate` 对齐，经 `e.reply` / 专用应答进入插件。**

[![XRK-AGT](https://img.shields.io/badge/XRK--AGT-runtime-blue.svg)](https://github.com/sunflowermm/XRK-AGT)
[![AgentRuntime API](https://img.shields.io/badge/AgentRuntime%20API-core.telegram.org-26a5e4.svg)](https://core.telegram.org/bots/api)
[![NTBA](https://img.shields.io/badge/NTBA-node--telegram--bot--api-333.svg)](https://github.com/yagop/node-telegram-bot-api)
[![Core](https://img.shields.io/badge/Core-Telegram--Core-555.svg)](./)

</div>

---

## Telegram 侧：凭证从哪来

| 步骤 | 说明 |
|------|------|
| 1. 打开 BotFather | 在 Telegram 中搜索并打开官方账号 **[BotFather](https://t.me/BotFather)**（用户名 `@BotFather`）。 |
| 2. 创建机器人 | 发送 `/newbot`，按提示设置 **显示名称** 与 **用户名**（须以 `bot` 结尾）。 |
| 3. 获取 Token | 创建成功后，BotFather 会返回 **HTTP API Token**（形如 `123456789:AA...`）。也可在 `/mybots` → 选中机器人 → **API Token** 中查看或重置。 |
| 4. 多机器人 | 每个机器人重复上述流程，将多个 Token 填入本端 `tokens` 列表。 |

权威说明以 [Telegram AgentRuntime API 官方文档](https://core.telegram.org/bots/api) 为准。

---

## 本服务：`telegram.yaml` 填什么

| 项 | 值 |
|----|-----|
| CommonConfigRegistry 键 | `telegram` |
| 相对项目根 | `data/server_bots/{port}/telegram.yaml` |
| `{port}` | 与 XRK HTTP 服务端口一致（`global.runtimeConfig.port` 或 `node app server <port>`） |
| 首次缺失 | 从 `commonconfig/telegram.default.yaml` 自动复制（见 `commonconfig/telegram.js`） |

### 必填（启用通道后）

| 配置项 | 说明 |
|--------|------|
| **`enabled: true`** | 否则 Tasker 不连接 Telegram。 |
| **`tokens`** | 至少 **一条** 有效 Token；来源见上表 **BotFather**。无 Token 则无法 `getMe` 与收消息。 |

### 常用可选项

| 配置项 | 说明 |
|--------|------|
| `proxy` | HTTP/HTTPS 代理，如 `http://127.0.0.1:7890`。 |
| `reverseProxy` | 自建 Telegram API 反代根 URL（末尾无 `/`）；留空使用官方 `api.telegram.org`。 |
| `dmPolicy` / `groupPolicy` / `allowFrom` / `groupAllowFrom` | 私聊/群（含频道会话）策略与白名单。 |
| `responsePrefix` | 主动回复统一前缀。 |

### 启动日志说明

若 **`enabled: false`**（默认模板即如此），会出现 **`[Telegram] 未启用，跳过`**，表示本通道未连接 Telegram，**不是错误**。需要使用时在 `data/server_bots/{port}/telegram.yaml` 中设 **`enabled: true`** 并配置 **`tokens`**。

---

## 事件（与 NTBA `processUpdate` 对齐）

| AgentRuntime 事件 | 含义 |
|----------|------|
| `telegram.message` | **Message 型**更新：`message`、`edited_message`、`channel_post`、`edited_channel_post`、`business_message`、`edited_business_message`。用字段 **`telegram_ntba_event`** 区分来源。 |
| `telegram.notice` | 成员、投票、反应、business_connection、boost 等；载荷在 **`telegram_payload`**。 |
| `telegram.request` | `inline_query`、`callback_query`、`shipping_query`、`pre_checkout_query`、`chosen_inline_result`；载荷在 **`telegram_payload`**。 |

### 回复与应答

| 场景 | 用法 |
|------|------|
| `telegram.message` | **`e.reply(...)`** → `sendMessage`（私聊 / 群 / 频道会话）。 |
| `callback_query` | **`e.reply(text, showAlert?)`** → `answerCallbackQuery`。 |
| `inline_query` | **`e.answerInlineQuery(results, form)`**（与 [官方 answerInlineQuery](https://core.telegram.org/bots/api#answerinlinequery) 一致）。 |
| `shipping_query` | **`e.answerShippingQuery(ok, options)`**。 |
| `pre_checkout_query` | **`e.answerPreCheckoutQuery(ok, options)`**。 |

更细的分类见 **`internal/README.md`** 与 **`internal/updates.js`**。

---

## 目录结构

```text
Telegram-Core/
├── README.md
├── package.json
├── shared.js
├── internal/
│   ├── README.md
│   └── updates.js
├── commonconfig/
│   ├── telegram.js
│   └── telegram.default.yaml
├── tasker/Telegram.js
├── events/telegram.js
└── plugin/README.md
```

---

## 依赖

在**仓库根目录**执行 `pnpm install`（workspace 已包含本 Core 的 `node-telegram-bot-api`）。
