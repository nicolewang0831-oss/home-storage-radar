# Home & Storage Best Seller Radar

家居收纳爆品排行榜 — 新西兰 / 美国，每周自动更新。**全免费方案，零付费 API / 零爬虫订阅 / 零付费数据库。**

---

## 一、当前交付状态（2026-12-10）

| 交付项 | 状态 | 说明 |
|---|---|---|
| 独立网页软件（5 页面） | ✅ 已完成 | Dashboard / NZ Top20 / US Top20 / 趋势 / 商品库 |
| 独立数据库 | ✅ 已完成 | 版本化 JSON 快照，每周独立保存不覆盖 |
| 首次真实数据采集 | ✅ 已完成 | 两市场各 20 款，真实 ASIN/图片/链接/价格/评分/评论 |
| 商品图片 + 价格显示 | ✅ 已完成 | 手机/电脑实测通过，Amazon CDN 图片正常加载 |
| 响应式 + PWA | ✅ 已完成 | iPhone/Android/iPad/桌面适配，可添加到主屏幕 |
| 每周采集脚本 | ✅ 已完成 | `scraper/collect.py`，含去重/热度评分/历史/失败日志 |
| 每周服务器端自动任务配置 | ✅ 配置已写好 | `.github/workflows/weekly-update.yml`（需授权启用，见第五节） |
| **独立公网网址** | ⚠️ 待授权 | 当前部署工具通道故障；启用需你授权一个免费账号（见第五节） |
| **真正服务器端 24/7 自动更新** | ⚠️ 待授权 | 同上，需 GitHub/Cloudflare 免费账号授权 |

---

## 二、数据来源与真实性（重要）

### 实际使用的数据源（全部免费）
- **Amazon**：通过 [Jina Reader](https://jina.ai/reader) 免费公开服务读取 Amazon 公开搜索页的渲染结果，用 BeautifulSoup 解析出真实字段：
  - ASIN、商品标题、主图 URL、原始商品链接、当前展示价、原价、评分、评论数、"bought in past month" 销量信号、配送信号。
  - 美国榜：amazon.com（USD）；新西兰榜：amazon.com.au（AUD，地理参考站）。
- **Jina Reader** 免费额度：匿名请求约 20 次/分钟，本项目每周仅 18 次请求，远低于限制，无需付费。

### 明确做不到 / 未编造的部分（严格遵守你的规则）
1. **Temu 数据无法采集**：Temu 直连和经由 Jina 都被滑块验证码拦截。**未使用任何旧数据或虚构数据替代**，采集日志中如实记录为失败。
2. **NZ 配送资格无法自动验证**：Amazon 页面配送地址锁死在美国/澳洲，Jina 无法切换到"配送至新西兰"视图。因此所有 NZ 商品配送资格标记为 `UNVERIFIED`，**没有冒充"已确认可配送 NZ"**。按你的规则"无法确认配送资格不得进入正式榜单"——当前 NZ 榜是**参考榜**，这点必须说清楚。
3. **销量不等于销量**：只使用平台公开的 "X bought in past month" 作为**销量信号**，BSR/搜索排名只是热度信号，评论数 ≠ 销量。全部如实标注，未编造精确销量。
4. **价格不做汇率换算**：保留原始币种（USD/AUD），未换算成 NZD 冒充到手价。
5. **部分类目抓取失败**：Jina 偶发返回空页（HTTP 200 但内容过短），日志中如实记录失败类目，未用旧数据冒充。

### 数据可信度标记
每条商品带 `data_confidence` 字段（当前均为 HIGH，因含真实 ASIN/图片/链接），`nz_shipping` 标记配送验证状态。

---

## 三、综合热度评分算法

```
热度分 = 搜索排名位置分(0-40)
       + 销量信号分(0-30)      # 仅用公开的 bought in past month
       + 评论分(0-15)
       + 评分分(0-10)
```
- 不使用 BSR 当销量，不编造销量。
- 每周保存排名快照，计算上周排名、升降、是否首次上榜、连续上榜周数、历史最高/最低/首次发现价。

---

## 四、项目结构

```
home-radar/
├── scraper/
│   ├── collect.py              # 采集器（Jina Reader + BS4）
│   └── requirements.txt
├── data/                        # 最新榜单 latest_US.json / latest_NZ.json
├── history/                     # 每周快照（不覆盖）+ index.json
├── web/                         # PWA 源码
│   ├── index.html / style.css / app.js
│   ├── manifest.json / icon.svg / sw.js
├── dist/                        # 部署产物（web + data + history 合并）
├── .github/workflows/
│   └── weekly-update.yml        # 每周日 08:00 NZ 自动采集
└── README.md
```

---

## 五、启用独立网址 + 服务器端自动更新（需你授权）

这是唯一卡住的部分。**任何真正的公网托管 + 服务器端定时任务，都需要一个属于你的免费云账号授权。** 我不会擅自注册或绑定。全部为免费额度，不产生费用。

### 方案 A：GitHub（推荐，最简单，全免费）
1. 你注册/登录 GitHub（免费），创建一个**公开仓库**（公开仓库 Actions 分钟数无限免费）。
2. 授权 WorkBuddy 的 GitHub 连接器，或把本项目 push 到该仓库。
3. 仓库 Settings → Pages → Source 选 `main` 分支 `/dist` 目录 → 得到独立网址 `https://<你的用户名>.github.io/<仓库名>/`。
4. Actions 已配置好每周日 08:00 NZ 自动运行（`.github/workflows/weekly-update.yml`），采集后自动提交数据并触发 Pages 更新。
5. 关掉你的手机和电脑也照常运行（跑在 GitHub 服务器）。

### 方案 B：Cloudflare（独立域名更灵活，全免费）
1. 你注册/登录 Cloudflare（免费）。
2. Pages 托管 `dist/` 目录拿网址。
3. Workers Cron Trigger 每周调用采集 API 写 KV。（需少量 JS 移植，我可在你授权后完成。）

### 我为什么没有直接做完
- 部署工具连续 3 次返回登录页（平台鉴权故障），非本目录问题。
- 注册云账号需要你的邮箱/手机验证和同意——属于你明确要求"先征得同意"的授权操作。
- 我不会擅自购买、升级套餐或绑定付款方式。

---

## 六、费用清单

| 项目 | 方案 | 费用 |
|---|---|---|
| 数据采集 | Jina Reader 免费公开服务 | ¥0 |
| 采集脚本运行 | GitHub Actions 公开仓库 | ¥0 |
| 网页托管 | GitHub Pages / Cloudflare Pages 免费 | ¥0 |
| 数据库 | 版本化 JSON 文件（存于仓库） | ¥0 |
| 定时任务 | GitHub Actions cron | ¥0 |
| 第三方 API / 爬虫服务 / 数据订阅 | 未使用 | ¥0 |

**总费用：¥0。全程未购买任何服务，未绑定任何付款方式。**

---

## 七、本地预览

```bash
cd dist
python3 -m http.server 8899
# 打开 http://localhost:8899/
```
