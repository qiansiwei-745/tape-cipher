# 磁带暗号（Tape Cipher）

双人在线合作听音复述排号游戏：
- **传声员（玩家一）**：限时闭麦盲听原声，停播锁定后开麦语音复述/模仿给搭档。
- **调音师（玩家二）**：手握打乱的匿名磁带池（A–J），全程可自由试听（试听时自动静音防串音）、记录私人便签，并在卡槽 `#01`–`#10` 间排号与随时换位。
- **开奖复盘**：全部轮次提交后逐轮翻牌揭晓原声真名、双方回听对比与调音师便签，一键互换角色再来一局。

## 本地运行

```bash
npm install
npm run dev
```

打开 http://localhost:3000 即可体验；复制邀请链接到第二个浏览器标签页即可本机双开模拟两位玩家。

## 在线部署（0 元免费 + 自动 HTTPS）

本项目采用 Next.js 静态导出（`output: "export"`）+ Supabase 后端，已内置 GitHub Actions 自动部署到 **GitHub Pages**（推送 `main` 分支自动更新），也支持直接导入 Cloudflare Pages / 腾讯云 EdgeOne Pages / Netlify。

### 环境变量

- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
- （可选）`NEXT_PUBLIC_ICE_SERVERS_JSON`：自定义 TURN 服务器 JSON 数组

### 管理员曲库后台

访问 `/admin` 页面上传新音频与管理曲包；管理员口令请在 Supabase Dashboard -> Edge Functions -> Secrets 中配置 `ADMIN_PASSCODE`。
