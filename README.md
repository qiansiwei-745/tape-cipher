# 磁带暗号（Tape Cipher）

双人在线合作听音复述排号游戏：
- **传声员（玩家一）**：限时闭麦盲听原声，停播锁定后开麦语音复述/模仿给搭档。
- **调音师（玩家二）**：手握打乱的匿名磁带池（A–J），全程可自由试听（试听时自动静音防串音）、记录私人便签，并在卡槽 `#01`–`#10` 间排号与随时换位。
- **开奖复盘**：全部轮次提交后逐轮翻牌揭晓原声真名、双方回听对比与调音师便签，一键互换角色再来一局。

## 本地运行

```bash
npm install --legacy-peer-deps
npm run dev
```

打开 [http://localhost:3000](http://localhost:3000) 即可体验；复制邀请链接到第二个浏览器标签页即可本机双开模拟两位玩家。

## 部署到 Vercel（0 元免费 + 自动 HTTPS）

1. 将 `tape-cipher` 目录推送到 GitHub 仓库并在 Vercel 导入。
2. 在 Vercel Project Settings -> Environment Variables 配置以下 2 个公开环境变量（无需暴露任何后端密钥，所有管理员写操作均通过 Supabase Edge Function 执行）：
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
   - （可选）`NEXT_PUBLIC_ICE_SERVERS_JSON`：如需为严格校园网/企业内网补充免费 TURN 服务器（如 Cloudflare Realtime TURN / Metered），填入标准 JSON 数组即可。
3. 在 Supabase Dashboard -> Edge Functions -> Secrets 中设置 `ADMIN_PASSCODE` 作为 `/admin` 曲库管理页的管理员口令。
