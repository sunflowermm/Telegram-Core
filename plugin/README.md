# Telegram-Core 插件目录

业务插件放在此目录下的 `*.js`，由 `PluginLoader` 扫描加载（与 `core/system-Core/plugin/` 相同约定）。

Telegram 消息经 `events/telegram.js` 注入 `e.reply` 后进入 `plugins.deal`。

- 基类：`src/infrastructure/plugins/plugin-base.js`
- 示例：`core/system-Core/plugin/*.js`
