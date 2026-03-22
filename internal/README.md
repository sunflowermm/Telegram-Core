# `internal/` — 与 node-telegram-bot-api 对齐

## `updates.js`

- **`messageToString`**：插件回复用，将字符串或 segment 数组压成纯文本（Tasker / `events/telegram.js` 共用，避免重复实现）。

对照包内 **`node_modules/node-telegram-bot-api/src/telegram.js`** 的 **`processUpdate(update)`**：

| 库 emit 的更新 | 本 Core 派发 |
|----------------|-------------|
| `message` / `edited_message` / `channel_post` / `edited_channel_post` / `business_message` / `edited_business_message`（Message 形态） | **`telegram.message`**，字段 **`telegram_ntba_event`** 标明具体类型 |
| `inline_query`、`callback_query`、`shipping_query`、`pre_checkout_query`、`chosen_inline_result` | **`telegram.request`** |
| 其余（`chat_member`、`poll`、`business_connection` 等） | **`telegram.notice`** |

不在此重复监听库的 **按消息子类型** 事件（如 `text`、`photo`），避免与 `message` 重复；与库文档「先 `message` 再 `text`」行为一致时，业务只消费 **`telegram.message`** 即可。
