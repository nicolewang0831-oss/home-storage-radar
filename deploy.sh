#!/usr/bin/env bash
# Home & Storage Best Seller Radar —— 一键部署到 GitHub（全自动，免费）
# 用法：
#   GITHUB_TOKEN=ghp_xxx GITHUB_USER=你的用户名 ./deploy.sh
# token 只通过环境变量读取，绝不写入文件。需要 repo / workflow 权限。
set -euo pipefail

REPO="${REPO_NAME:-home-storage-radar}"
USER="${GITHUB_USER:?请先设置 GITHUB_USER 环境变量}"
TOKEN="${GITHUB_TOKEN:?请先设置 GITHUB_TOKEN 环境变量}"
API="https://api.github.com"

echo "==> 1/5 检查/创建公开仓库 ${USER}/${REPO}"
HTTP=$(curl -s -o /tmp/hr_repo.json -w "%{http_code}" \
  -H "Authorization: Bearer $TOKEN" -H "Accept: application/vnd.github+json" \
  "$API/repos/$USER/$REPO")
if [ "$HTTP" = "404" ]; then
  curl -s -o /tmp/hr_repo.json \
    -H "Authorization: Bearer $TOKEN" -H "Accept: application/vnd.github+json" \
    -d "{\"name\":\"$REPO\",\"private\":false,\"description\":\"Home & Storage Best Seller Radar - weekly top20 NZ/US\"}" \
    "$API/user/repos"
  echo "    仓库已创建"
else
  echo "    仓库已存在 (HTTP $HTTP)"
fi

echo "==> 2/5 配置 git"
git init -q 2>/dev/null || true
git config user.name "Home Radar Bot"
git config user.email "bot@users.noreply.github.com"
git remote remove origin 2>/dev/null || true
git remote add origin "https://${TOKEN}@github.com/${USER}/${REPO}.git"

echo "==> 3/5 提交全部文件（含 dist/data/history）"
git add -A
git commit -q -m "deploy: Home & Storage Best Seller Radar initial + first real data" || echo "    无新改动"
git branch -M main

echo "==> 4/5 推送到 main"
git push -q -u --force origin main

echo "==> 5/5 开启 GitHub Pages（source = main:/docs）"
curl -s -o /tmp/hr_pages.json -w "    Pages HTTP: %{http_code}\n" -X POST \
  -H "Authorization: Bearer $TOKEN" -H "Accept: application/vnd.github+json" \
  -d '{"source":{"branch":"main","path":"/docs"}}' \
  "$API/repos/$USER/$REPO/pages" || echo "    (Pages 可能已开启，忽略)"

echo ""
echo "✅ 完成！约 1-2 分钟后访问："
echo "   https://${USER}.github.io/${REPO}/"
echo ""
echo "⚠️  安全提示：推送用的 token 残留在 .git/config，现清除："
git remote set-url origin "https://github.com/${USER}/${REPO}.git"
echo "    已清除。"
echo ""
echo "每周日 08:00(NZ) 自动更新已在 .github/workflows/weekly-update.yml 配置，"
echo "首次推送后 Actions 会自动注册定时任务。"
