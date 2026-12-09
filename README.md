# Home & Storage Best Seller Radar

家居收纳爆品排行榜 — 新西兰 / 美国，每周自动更新。**全免费方案，零付费 API / 零爬虫订阅 / 零付费数据库。**

---

## 🌐 线上访问

**https://nicolewang0831-oss.github.io/home-storage-radar/**

- 手机 Safari / Chrome / 桌面浏览器均实测通过；可"添加到主屏幕"当 PWA 用。
- 仓库：https://github.com/nicolewang0831-oss/home-storage-radar （公开，免费）
- Pages 托管于 `main` 分支 `/docs` 目录（GitHub Pages 只接受 `/` 或 `/docs`，不接受 `/dist`）。
- 每周自动更新：GitHub Actions `weekly-update.yml`，每周日 08:00 NZ 时间采集并自动提交，Pages 随之刷新。

---

## 一、当前交付状态（2026-12-10；线上部署于同日 10:23 完成）

| 交付项 | 状态 | 说明 |
|---|---|---|
| 独立网页软件（5 页面） | ✅ 已完成 | Dashboard / NZ Top20 / US Top20 / 趋势 / 商品库 |
| 独立数据库 | ✅ 已完成 | 版本化 JSON 快照，每周独立保存不覆盖 |
| 首次真实数据采集 | ✅ 已完成 | 两市场各 20 款，真实 ASIN/图片/链接/价格/评分/评论 |
| 商品图片 + 价格显示 | ✅ 已完成 | 手机/电脑实测通过，Amazon CDN 图片正常加载 |
| 响应式 + PWA | ✅ 已完成 | iPhone/Android/iPad/桌面适配，可添加到主屏幕 |
| 每周采集脚本 | ✅ 已完成 | `scraper/collect.py`，含去重/热度评分/历史/失败日志 |
| 每周服务器端自动任务配置 | ✅ 配置已写好 | `.github/workflows/weekly-update.yml`（需授权启用，见第五节） |
| **独立公网网址** | ✅ 已上线 | `https://nicolewang0831-oss.github.io/home-storage-radar/` |
| **真正服务器端 24/7 自动更新** | ✅ 已启用 | GitHub Actions 每周日 08:00(NZ) 自动采集，实测触发成功 |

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
├── dist/                        # 部署产物副本（本地预览用）
├── docs/                        # GitHub Pages 实际托管目录（web + data + history 合并）
├── deploy.sh                    # 一键部署脚本（已执行）
├── .github/workflows/
│   └── weekly-update.yml        # 每周日 08:00 NZ 自动采集
└── README.md
```

---

## 五、独立网址 + 服务器端自动更新（已用方案 A 完成）

你授权了一个 GitHub Personal Access Token（`repo` + `workflow` 权限，无过期），据此已全自动完成：

1. 创建公开仓库 `nicolewang0831-oss/home-storage-radar`（公开仓库 Actions 分钟无限免费）。
2. `deploy.sh` 推送全部代码与首次真实数据到 `main`。
3. 通过 GitHub REST API 开启 Pages，source = `main:/docs`（**注意：Pages 不接受 `/dist`，只接受 `/` 或 `/docs`**）。
4. 拿到独立网址 `https://nicolewang0831-oss.github.io/home-storage-radar/`，实测公网可访问、手机渲染正常。
5. 手动触发一次 `workflow_dispatch` 验证服务器端采集流程；`weekly-update.yml` 已随仓库注册，每周日 08:00 NZ 自动运行。

**token 安全**：仅通过环境变量传入脚本，推送后已从 `.git/config` 清除，未写入任何项目文件。你可随时在 GitHub Settings → Developer settings → Tokens 撤销它（撤销后自动更新会失效，届时改用 GitHub App 或重新授权）。

### 未来若要换 Cloudflare（可选，非必需）
Pages 托管 + Workers Cron 免费方案可行，但需现场移植采集器为 JS，且同样需要你的 CF API Token 授权。当前 GitHub 方案已满足全部需求，无需变更。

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
