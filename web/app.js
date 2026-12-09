/* Home & Storage Best Seller Radar — 前端逻辑（无依赖，纯原生） */
const STATE = {
  page: 'dashboard',
  data: { US: null, NZ: null },
  history: {},        // market -> [snapshot,...]
  query: '',
  filter: 'all',      // all / new / up / down
  detail: null,
  loading: false,
};

const MARKET_META = {
  NZ: { flag: '🇳🇿', name: '新西兰', sub: 'Temu NZ + Amazon (US/AU 参考)' },
  US: { flag: '🇺🇸', name: '美国', sub: 'Temu US + Amazon.com US' },
};

// ---------------------------------------------------------------------------
// 数据加载
// ---------------------------------------------------------------------------
async function loadData() {
  STATE.loading = true;
  try {
    const [us, nz] = await Promise.all([
      fetchJSON('data/latest_US.json'),
      fetchJSON('data/latest_NZ.json'),
    ]);
    STATE.data.US = us;
    STATE.data.NZ = nz;
    // 尝试加载历史索引
    try {
      const idx = await fetchJSON('history/index.json');
      STATE.historyIndex = idx;
    } catch (e) { STATE.historyIndex = null; }
    updateBadge();
    render();
  } catch (e) {
    console.error(e);
    document.getElementById('main').innerHTML = `
      <div class="empty"><div class="ico">⚠️</div><h2>数据加载失败</h2>
      <p>无法读取排行榜数据。请确认数据文件已正确部署。</p>
      <p style="font-size:12px;margin-top:8px">${e.message}</p></div>`;
  }
}

async function fetchJSON(path) {
  const r = await fetch(path, { cache: 'no-store' });
  if (!r.ok) throw new Error(`${path} → HTTP ${r.status}`);
  return r.json();
}

function refreshData() {
  loadData().then(() => toast('数据已刷新'));
}

function updateBadge() {
  const ds = [STATE.data.US, STATE.data.NZ].filter(Boolean).map(d => d.generated_at).sort();
  const latest = ds[ds.length - 1];
  if (latest) {
    const d = new Date(latest);
    document.getElementById('updateBadge').textContent = '更新 ' + d.toLocaleString('zh-CN', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' });
  }
}

// ---------------------------------------------------------------------------
// 导航
// ---------------------------------------------------------------------------
function navigate(page) {
  STATE.page = page;
  STATE.query = '';
  STATE.filter = 'all';
  history.replaceState(null, '', '#' + page);
  render();
  window.scrollTo({ top: 0, behavior: 'instant' });
}

function render() {
  document.querySelectorAll('.bottom-nav button').forEach(b => {
    b.classList.toggle('active', b.dataset.nav === STATE.page);
  });
  const map = {
    dashboard: renderDashboard,
    nz: () => renderRanking('NZ'),
    us: () => renderRanking('US'),
    trends: renderTrends,
    library: renderLibrary,
  };
  (map[STATE.page] || renderDashboard)();
}

// ---------------------------------------------------------------------------
// Dashboard
// ---------------------------------------------------------------------------
function renderDashboard() {
  const nz = STATE.data.NZ, us = STATE.data.US;
  const main = document.getElementById('main');
  main.innerHTML = `
    <div class="page-head">
      <h1>📦 家居收纳爆品雷达</h1>
      <p>每周自动更新 · 新西兰 & 美国市场 · Temu + Amazon 综合热度</p>
    </div>
    <div class="market-grid">
      ${marketCard('nz', nz)}
      ${marketCard('us', us)}
    </div>
    <div class="info-card">
      <h3>🕒 更新时间与数据源状态</h3>
      ${statusRow('新西兰榜单', nz)}
      ${statusRow('美国榜单', us)}
    </div>
    <div class="disclaimer">
      ⚠️ <b>数据真实性说明：</b>本榜单价格均为采集时平台实际展示价，未做汇率换算、未编造销量。
      Amazon 的 BSR/搜索排名是热度信号，非精确销量；评论数 ≠ 销量。
      Temu 因反爬验证码暂无法自动采集，当前榜单以公开可获取的 Amazon 数据为主；详见"商品库"中的数据可信度标记。
      新西兰配送资格未获平台自动确认，未标记为"已验证"。
    </div>
  `;
}

function marketCard(key, d) {
  const m = MARKET_META[key.toUpperCase()];
  const ok = d && d.count > 0;
  const newest = d && d.products && d.products[0];
  return `
    <div class="market-card ${key}" onclick="navigate('${key}')">
      <div class="flag">${m.flag}</div>
      <h2>${m.name} Top 20</h2>
      <div class="meta">${m.sub}</div>
      <div class="stat-row">
        <div class="stat"><b>${ok ? d.count : '--'}</b><span>本周商品</span></div>
        <div class="stat"><b>${ok ? (d.products.filter(p=>p.is_new).length) : '--'}</b><span>新上榜</span></div>
        <div class="stat"><b>${ok ? d.week : '--'}</b><span>周次</span></div>
      </div>
      <div class="enter">查看完整榜单 →</div>
    </div>`;
}

function statusRow(label, d) {
  if (!d) return `<div class="kv"><span class="k">${label}</span><span>无数据</span></div>`;
  const errs = (d.log && d.log.errors) || [];
  const okSources = (d.log && d.log.sources || []).filter(s => s.status === 'ok').length;
  const dt = new Date(d.generated_at).toLocaleString('zh-CN');
  return `<div class="kv"><span class="k">${label} · ${d.week}</span><span>${dt}</span></div>
          <div class="kv"><span class="k">采集成功源 / 错误</span><span><span class="status-ok">${okSources} 成功</span> · ${errs.length} 项受限</span></div>`;
}

// ---------------------------------------------------------------------------
// 排行榜页
// ---------------------------------------------------------------------------
function renderRanking(market) {
  const d = STATE.data[market];
  const m = MARKET_META[market];
  const main = document.getElementById('main');
  if (!d || !d.products) {
    main.innerHTML = `<div class="empty"><div class="ico">📭</div><h2>暂无 ${m.name} 数据</h2></div>`;
    return;
  }

  let products = d.products.slice();
  if (STATE.query) {
    products = products.filter(p => p.title.toLowerCase().includes(STATE.query.toLowerCase()));
  }
  if (STATE.filter === 'new') products = products.filter(p => p.is_new);
  if (STATE.filter === 'up') products = products.filter(p => p.rank_change > 0);
  if (STATE.filter === 'down') products = products.filter(p => p.rank_change < 0);

  main.innerHTML = `
    <div class="page-head">
      <h1>${m.flag} ${m.name} Top 20</h1>
      <p>${d.week} · 采集于 ${new Date(d.generated_at).toLocaleString('zh-CN')} · 综合热度排名</p>
    </div>
    <div class="toolbar">
      <div class="search-box"><input type="search" placeholder="搜索商品名称..." value="${esc(STATE.query)}" oninput="STATE.query=this.value; renderRanking('${market}')"></div>
    </div>
    <div class="chip-row" style="margin-bottom:14px">
      ${chip('all','全部', products.length, market)}
      ${chip('new','🆕 新上榜', d.products.filter(p=>p.is_new).length, market)}
      ${chip('up','📈 上升', d.products.filter(p=>p.rank_change>0).length, market)}
      ${chip('down','📉 下降', d.products.filter(p=>p.rank_change<0).length, market)}
    </div>
    <div class="product-grid" id="grid">
      ${products.length ? products.map(p => productCard(p)).join('') : `<div class="empty" style="grid-column:1/-1"><div class="ico">🔍</div><p>没有匹配的商品</p></div>`}
    </div>
  `;
}

function chip(key, label, count, market) {
  return `<button class="chip ${STATE.filter===key?'active':''}" onclick="STATE.filter='${key}'; renderRanking('${market}')">${label} (${count})</button>`;
}

function productCard(p) {
  const img = p.image || placeholder(p.title);
  const change = p.rank_change;
  let changeHtml = '';
  if (p.is_new) changeHtml = `<span class="new-badge">NEW</span>`;
  else if (change > 0) changeHtml = `<span class="rank-change up">▲${change}</span>`;
  else if (change < 0) changeHtml = `<span class="rank-change down">▼${Math.abs(change)}</span>`;
  else changeHtml = `<span class="rank-change">—</span>`;

  const disc = p.discount_pct ? `<span class="disc">-${p.discount_pct}%</span>` : '';
  const list = p.list_price ? `<span class="list">${p.currency} ${p.list_price}</span>` : '';
  return `
    <div class="product-card" onclick="openDetail('${p.product_id}')">
      <div class="card-img-wrap">
        ${changeHtml}
        <span class="rank-badge ${p.rank<=3?'top3':''}">#${p.rank}</span>
        <img class="card-img" src="${img}" alt="${esc(p.title)}" loading="lazy" onerror="this.src='${placeholder(p.title)}'">
      </div>
      <div class="card-body">
        <div class="card-title">${esc(p.title)}</div>
        <div class="card-price"><span class="cur">${p.currency} ${p.price}</span>${list}${disc}</div>
        <div class="card-meta">
          <span class="rating">★ ${p.rating||'-'}</span>
          <span>💬 ${fmtNum(p.reviews)}</span>
          ${p.bought_text ? `<span>🛒 ${esc(p.bought_text.replace(' bought in past month',''))}</span>` : ''}
        </div>
        <div class="card-foot">
          <div class="heat-bar"><i style="width:${p.heat_score||0}%"></i></div>
          <span class="heat-num">🔥 ${p.heat_score||'-'}</span>
        </div>
      </div>
    </div>`;
}

// ---------------------------------------------------------------------------
// 趋势页
// ---------------------------------------------------------------------------
function renderTrends() {
  const main = document.getElementById('main');
  const all = [];
  ['NZ','US'].forEach(mk => {
    const d = STATE.data[mk];
    if (d && d.products) d.products.forEach(p => all.push({ ...p, _market: mk }));
  });
  const newcomers = all.filter(p => p.is_new).sort((a,b)=>a.rank-b.rank);
  const risers = all.filter(p => p.rank_change > 0).sort((a,b)=>b.rank_change-a.rank_change);
  const hot = all.filter(p => p.streak_weeks >= 2).sort((a,b)=>b.streak_weeks-a.streak_weeks);

  main.innerHTML = `
    <div class="page-head"><h1>📈 每周趋势</h1><p>新上榜 · 排名上升 · 持续热门</p></div>
    ${trendSection('🆕 新上榜商品', newcomers, p => `${MARKET_META[p._market].flag} #${p.rank} · 首次进入榜单`)}
    ${trendSection('📈 排名上升', risers.slice(0,10), p => `${MARKET_META[p._market].flag} 上升 ${p.rank_change} 位 → #${p.rank}`)}
    ${trendSection('🔥 持续热门（连续上榜）', hot.slice(0,10), p => `${MARKET_META[p._market].flag} 连续 ${p.streak_weeks} 周 · #${p.rank}`)}
  `;
}

function trendSection(title, items, subFn) {
  if (!items.length) return `<div class="trend-section"><h2>${title}</h2><div class="empty" style="padding:24px"><p>暂无数据（下周采集后显示）</p></div></div>`;
  return `<div class="trend-section"><h2>${title}</h2>
    ${items.map(p => `
      <div class="trend-row" onclick="openDetailById('${p._market}','${p.product_id}')">
        <img src="${p.image||placeholder(p.title)}" alt="" loading="lazy">
        <div class="info"><div class="t">${esc(p.title)}</div><div class="s">${subFn(p)}</div></div>
        <div style="text-align:right"><div class="card-price cur" style="font-size:13px">${p.currency} ${p.price}</div></div>
      </div>`).join('')}
  </div>`;
}

// ---------------------------------------------------------------------------
// 商品库
// ---------------------------------------------------------------------------
function renderLibrary() {
  const main = document.getElementById('main');
  const all = [];
  ['NZ','US'].forEach(mk => {
    const d = STATE.data[mk];
    if (d && d.products) d.products.forEach(p => all.push({ ...p, _market: mk }));
  });
  let rows = all;
  if (STATE.query) rows = rows.filter(p => p.title.toLowerCase().includes(STATE.query.toLowerCase()));

  main.innerHTML = `
    <div class="page-head"><h1>📚 商品库</h1><p>历史商品、排名与价格查询 · 累计 ${all.length} 条当周记录</p></div>
    <div class="toolbar">
      <div class="search-box"><input type="search" placeholder="搜索历史商品..." value="${esc(STATE.query)}" oninput="STATE.query=this.value; renderLibrary()"></div>
    </div>
    <div style="overflow-x:auto">
      <table class="lib-table">
        <thead><tr><th>#</th><th>商品</th><th>市场</th><th>价格</th><th>评分</th><th>热度</th><th>连续</th><th>首次发现价</th></tr></thead>
        <tbody>
          ${rows.map(p => `<tr onclick="openDetailById('${p._market}','${p.product_id}')">
            <td>${p.rank}</td>
            <td style="max-width:220px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(p.title)}</td>
            <td>${MARKET_META[p._market].flag}</td>
            <td style="color:var(--nzc);font-weight:600">${p.currency} ${p.price}</td>
            <td>★${p.rating||'-'}</td>
            <td>${p.heat_score||'-'}</td>
            <td>${p.streak_weeks}周</td>
            <td>${p.currency} ${p.first_seen_price??p.price}</td>
          </tr>`).join('')}
        </tbody>
      </table>
    </div>
    <div class="disclaimer">历史快照每周独立保存于 <code>history/</code> 目录，不覆盖旧数据。历史最高/最低价、历史排名曲线的完整回溯将在累计 2 周以上数据后自动生成。</div>
  `;
}

// ---------------------------------------------------------------------------
// 商品详情
// ---------------------------------------------------------------------------
function openDetailById(market, pid) {
  const d = STATE.data[market];
  const p = d && d.products.find(x => x.product_id === pid);
  if (p) openDetail(pid, market);
}
function openDetail(pid, market) {
  let p = null, mk = market;
  if (mk) {
    const d = STATE.data[mk];
    p = d && d.products.find(x => x.product_id === pid);
  } else {
    for (const m of ['US','NZ']) {
      const d = STATE.data[m];
      if (d && d.products) { const f = d.products.find(x => x.product_id === pid); if (f) { p=f; mk=m; break; } }
    }
  }
  if (!p) return;
  STATE.detail = { ...p, _market: mk };
  const d = STATE.data[mk];

  const hist = [{ week: p.week||d.week, rank: p.rank, price: p.price }];
  const img = p.image || placeholder(p.title);
  const change = p.rank_change;
  const changeStr = p.is_new ? '新上榜' : (change>0?`↑ 上升 ${change} 位`:(change<0?`↓ 下降 ${Math.abs(change)} 位`:'持平'));

  document.getElementById('detailContent').innerHTML = `
    <div class="modal-head"><h2>商品详情 · ${MARKET_META[mk].flag} ${MARKET_META[mk].name}</h2><button class="close-btn" onclick="closeModal()">×</button></div>
    <div class="modal-body">
      <img class="detail-img" src="${img}" alt="${esc(p.title)}" onerror="this.src='${placeholder(p.title)}'">
      <div style="font-size:13px;color:var(--text-muted);margin-bottom:4px">#${p.rank} · ${esc(p.category||'家居收纳')}</div>
      <h2 style="font-size:15px;line-height:1.4;margin-bottom:10px">${esc(p.title)}</h2>
      <div class="detail-price">${p.currency} ${p.price}</div>
      ${p.list_price ? `<div style="font-size:12px;color:var(--text-muted)">原价 ${p.currency} ${p.list_price}${p.discount_pct?` · 折扣 ${p.discount_pct}%`:''}</div>` : ''}
      <div class="detail-grid">
        <div class="cell"><div class="l">本周排名</div><div class="v">#${p.rank}</div></div>
        <div class="cell"><div class="l">排名变化</div><div class="v">${changeStr}</div></div>
        <div class="cell"><div class="l">综合热度</div><div class="v">🔥 ${p.heat_score}</div></div>
        <div class="cell"><div class="l">上周排名</div><div class="v">${p.prev_rank?('#'+p.prev_rank):'—'}</div></div>
        <div class="cell"><div class="l">评分 / 评论</div><div class="v">★${p.rating||'-'} · ${fmtNum(p.reviews)}</div></div>
        <div class="cell"><div class="l">销量信号</div><div class="v">${esc(p.bought_text||'平台未提供')}</div></div>
        <div class="cell"><div class="l">连续上榜</div><div class="v">${p.streak_weeks} 周</div></div>
        <div class="cell"><div class="l">数据可信度</div><div class="v">${p.data_confidence||'MEDIUM'}</div></div>
      </div>
      <div class="section-title">📉 价格 / 排名历史</div>
      <div id="histBox">
        <svg class="mini-chart" viewBox="0 0 400 120" preserveAspectRatio="none">${drawSparkline(hist)}</svg>
        <ul class="history-list">
          ${hist.map(h => `<li><span>${h.week} · 排名 #${h.rank}</span><span style="font-weight:600;color:var(--nzc)">${p.currency} ${h.price}</span></li>`).join('')}
        </ul>
      </div>
      <div class="section-title">🔗 原始链接与来源</div>
      <div style="font-size:12px;color:var(--text-muted);word-break:break-all">${esc(p.source_url||'')}</div>
      <a class="btn-link" href="${p.source_url||'#'}" target="_blank" rel="noopener">前往平台查看 ↗</a>
      <div class="disclaimer" style="margin-top:14px">
        来源：${p.platform} · ${MARKET_META[mk].name}<br>
        NZ 配送资格：${p.nz_shipping||'—'}（未自动验证）<br>
        采集时间：${new Date(p.collected_at||d.generated_at).toLocaleString('zh-CN')}<br>
        价格说明：原始币种展示，未做汇率换算。BSR/搜索排名为热度信号，非精确销量。
      </div>
    </div>`;
  document.getElementById('detailModal').classList.add('open');
  loadProductHistoryAsync(mk, pid, p);
}

// 异步加载该商品在所有历史周快照中的排名与价格
async function loadProductHistoryAsync(market, pid, current) {
  const idx = STATE.historyIndex;
  if (!idx || !idx[market] || idx[market].length < 1) return;
  const rows = [];
  for (const file of idx[market]) {
    try {
      const snap = await fetchJSON(file);
      const hit = (snap.products||[]).find(x => x.product_id === pid || x.asin === current.asin);
      if (hit) rows.push({ week: snap.week, rank: hit.rank, price: hit.price, date: snap.generated_at });
    } catch (e) {}
  }
  rows.sort((a,b) => (a.date||'').localeCompare(b.date||''));
  const box = document.getElementById('histBox');
  if (!box || !rows.length) return;
  box.innerHTML = `
    <svg class="mini-chart" viewBox="0 0 400 120" preserveAspectRatio="none">${drawSparkline(rows)}</svg>
    <ul class="history-list">
      ${rows.map(h => `<li><span>${h.week} · 排名 #${h.rank}</span><span style="font-weight:600;color:var(--nzc)">${current.currency} ${h.price}</span></li>`).join('')}
    </ul>
    <div style="font-size:11px;color:var(--text-muted);margin-top:6px">历史最高 <b>${current.currency} ${current.hist_high??current.price}</b> · 历史最低 <b>${current.currency} ${current.hist_low??current.price}</b> · 首次发现价 <b>${current.currency} ${current.first_seen_price??current.price}</b></div>`;
}

function drawSparkline(hist) {
  if (hist.length < 2) return '';
  const prices = hist.map(h => h.price);
  const min = Math.min(...prices), max = Math.max(...prices);
  const range = (max - min) || 1;
  const pts = prices.map((p, i) => {
    const x = (i / (prices.length - 1)) * 380 + 10;
    const y = 100 - ((p - min) / range) * 80;
    return `${x},${y}`;
  }).join(' ');
  return `<polyline points="${pts}" fill="none" stroke="#e11d48" stroke-width="2.5" stroke-linejoin="round"/>`;
}

function closeModal(e) {
  if (e && e.target !== document.getElementById('detailModal')) return;
  document.getElementById('detailModal').classList.remove('open');
}

// ---------------------------------------------------------------------------
// 工具函数
// ---------------------------------------------------------------------------
function placeholder(title) {
  const txt = encodeURIComponent((title||'?').slice(0,18));
  return `data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='200' height='200'><rect width='200' height='200' fill='%23f0f2f5'/><text x='100' y='105' font-size='14' fill='%239ca3af' text-anchor='middle'>📦</text></svg>`;
}
function esc(s) { return String(s??'').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }
function fmtNum(n) {
  if (n == null) return '-';
  if (n >= 1000000) return (n/1000000).toFixed(1)+'M';
  if (n >= 1000) return (n/1000).toFixed(1)+'K';
  return String(n);
}
function toast(msg) {
  const t = document.getElementById('toast');
  t.textContent = msg; t.classList.add('show');
  setTimeout(() => t.classList.remove('show'), 2000);
}

// ---------------------------------------------------------------------------
// 启动
// ---------------------------------------------------------------------------
window.addEventListener('DOMContentLoaded', () => {
  const hash = location.hash.replace('#','');
  if (['dashboard','nz','us','trends','library'].includes(hash)) STATE.page = hash;
  loadData();
});
