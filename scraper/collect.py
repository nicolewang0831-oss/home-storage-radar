#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Home & Storage Best Seller Radar - 数据采集器 v2
================================================
数据源（全部免费、合规、无付费 API / 无爬虫服务订阅）：
  - Amazon: Jina Reader (https://r.jina.ai) 免费公开服务，返回 Amazon 公开搜索页的渲染 HTML。
    用 BeautifulSoup 解析出真实 ASIN / 图片 / 链接 / 标题 / 价格 / 评分 / 评论 / bought 信号。
  - Temu: 直连与 Jina 均被滑块验证码拦截；采集器会尝试并明确记录失败，
    绝不使用旧数据冒充，也绝不编造商品。

价格原则：只记录采集当时平台实际展示价；保留原始币种；不做汇率换算冒充到手价。
合规：仅采集公开可见的商品标题、价格、评分、评论数、排名信号，用于个人选品研究。
"""
import os
import re
import json
import time
import random
import argparse
from datetime import datetime, timezone, timedelta

import requests
from bs4 import BeautifulSoup

NZ_TZ = timezone(timedelta(hours=12))
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA_DIR = os.path.join(ROOT, "data")
HISTORY_DIR = os.path.join(ROOT, "history")
os.makedirs(DATA_DIR, exist_ok=True)
os.makedirs(HISTORY_DIR, exist_ok=True)

JINA_BASE = "https://r.jina.ai/"
HEADERS = {"User-Agent": "Mozilla/5.0 (compatible; HomeRadar/1.0; +research)", "Accept": "text/html"}

CATEGORIES = {
    "US": [
        ("Storage Bins & Totes", "storage bins with lids organizer"),
        ("Closet Organization", "closet organizer storage shelves"),
        ("Drawer Organizers", "drawer organizer storage boxes"),
        ("Shoe Storage", "shoe rack organizer storage"),
        ("Kitchen Storage", "kitchen storage organizer containers"),
        ("Bathroom Storage", "bathroom storage organizer shelf"),
        ("Shelving & Racks", "storage shelves unit rack"),
        ("Small Space Furniture", "small space furniture multifunctional storage"),
        ("Under Bed Storage", "under bed storage organizer"),
        ("Garage & Outdoor Storage", "garage storage organization rack"),
    ],
    "NZ": [
        ("Storage Bins & Totes", "storage boxes organizer"),
        ("Closet Organization", "closet organizer storage"),
        ("Drawer Organizers", "drawer organizer storage"),
        ("Shoe Storage", "shoe rack storage organizer"),
        ("Kitchen Storage", "kitchen storage containers organizer"),
        ("Bathroom Storage", "bathroom storage organizer"),
        ("Shelving & Racks", "storage shelf rack organizer"),
        ("Space Saving", "space saving storage organizer"),
    ],
}

CATEGORY_HINT_RE = re.compile(
    r"storage|organiz|organis|bin|tote|basket|shelf|shelves|rack|closet|drawer|"
    r"shoe|kitchen|bathroom|container|cabinet|hanger|under.?bed|caddy|cart|hook|"
    r"holder|space.?saver|tidy|clothes|wardrobe|garage|collapsible|stackable|"
    r"sorter|chest|crate|box|organiser|cube",
    re.I,
)


def fetch_jina_html(target_url, timeout=120, retries=2):
    url = JINA_BASE + target_url
    headers = dict(HEADERS)
    headers["X-Return-Format"] = "html"
    last = ""
    for attempt in range(retries + 1):
        try:
            resp = requests.get(url, headers=headers, timeout=timeout)
            if resp.status_code == 200 and len(resp.text) > 5000:
                low = resp.text[:3000].lower()
                if "security verification" in low or "captcha" in low:
                    last = "BLOCKED_BY_CAPTCHA"
                else:
                    return resp.text, None
            else:
                last = f"HTTP_{resp.status_code}_LEN_{len(resp.text)}"
        except Exception as e:
            last = f"EXC_{type(e).__name__}"
        time.sleep(2 + attempt * 2)
    return None, last


def amazon_search_url(keyword, market):
    base = "https://www.amazon.com/s" if market == "US" else "https://www.amazon.com.au/s"
    return base + "?k=" + requests.utils.quote(keyword) + "&i=home-garden"


def _num(s):
    if not s: return None
    s = str(s).replace(",", "").strip().upper()
    mult = 1
    if "K" in s: mult, s = 1000, s.replace("K", "")
    elif "M" in s: mult, s = 1_000_000, s.replace("M", "")
    s = s.replace("+", "").strip()
    try: return int(float(s) * mult)
    except Exception: return None


def parse_price(txt):
    if not txt: return None
    m = re.search(r"\$\s*([0-9][0-9,]*)\s*\.?\s*([0-9]{2})?", txt)
    if not m: return None
    dec = m.group(2) or "00"
    return round(float(m.group(1).replace(",", "") + "." + dec), 2)


def parse_html(html, market, category):
    soup = BeautifulSoup(html, "lxml")
    out = []
    for it in soup.select("div[data-asin]"):
        asin = it.get("data-asin", "")
        if len(asin) != 10: continue
        img_tag = it.select_one("img.s-image")
        h2 = it.select_one("h2")
        if not img_tag or not h2: continue
        title = h2.get_text(" ", strip=True)
        if len(title) < 15 or not CATEGORY_HINT_RE.search(title): continue

        # 价格：优先 .a-price .a-offscreen
        price_tag = it.select_one(".a-price .a-offscreen")
        price = parse_price(price_tag.get_text(strip=True)) if price_tag else None
        if price is None: continue  # 价格必备

        # 原价（划线价）
        list_tag = it.select_one(".a-price.a-text-price .a-offscreen")
        list_price = parse_price(list_tag.get_text(strip=True)) if list_tag else None

        # 评分
        rating_tag = it.select_one("span.a-icon-alt")
        rating = None
        if rating_tag:
            m = re.search(r"([0-9]\.[0-9])", rating_tag.get_text())
            if m: rating = float(m.group(1))

        # 评论数
        reviews = None
        for sel in ["span.a-size-base.s-underline-text", "a.a-link-normal span.a-size-base", "[aria-label*='rating']"]:
            rt = it.select_one(sel)
            if rt:
                reviews = _num(rt.get_text(strip=True))
                if reviews is not None: break
        if reviews is None:
            m = re.search(r"\(([\d,.KkMm]+)\)", it.get_text(" ", strip=True))
            if m: reviews = _num(m.group(1))

        # bought in past month
        txt = it.get_text(" ", strip=True)
        bm = re.search(r"([\d,.KkMm+]+)\s*bought in past month", txt, re.I)
        bought_text = bm.group(0) if bm else None
        bought_num = _num(bm.group(1)) if bm else None

        # 真实链接
        a = it.select_one("a.s-link-style.a-text-normal") or it.select_one("h2 a") or it.select_one("a[href*='/dp/']")
        href = a.get("href", "") if a else ""
        if href.startswith("/"): href = ("https://www.amazon.com" if market == "US" else "https://www.amazon.com.au") + href
        if href and "/ref=" in href: href = href.split("/ref=")[0]

        img = img_tag.get("src", "")
        # 徽标
        badge = None
        if it.select_one("[aria-label*=\"Amazon's Choice\"]"): badge = "Amazon's Choice"
        elif it.select_one("[aria-label*='Best Seller']"): badge = "Best Seller"

        out.append({
            "asin": asin,
            "title": title,
            "category": category,
            "platform": "Amazon",
            "market": market,
            "currency": "USD" if market == "US" else "AUD",
            "price": price,
            "list_price": list_price,
            "discount_pct": round((1 - price/list_price)*100) if list_price and list_price > price else None,
            "rating": rating,
            "reviews": reviews,
            "bought_text": bought_text,
            "bought_estimate": bought_num,
            "image": img,
            "source_url": href or (("https://www.amazon.com/dp/" if market=="US" else "https://www.amazon.com.au/dp/") + asin),
            "badge": badge,
            "free_delivery": "FREE delivery" in txt,
            "platform_rank_signal": len(out) + 1,
            "nz_shipping": "UNVERIFIED_US_LISTING" if market == "US" else "AMAZON_AU_LISTING_UNVERIFIED",
            "data_confidence": "HIGH",  # 结构化 HTML 解析，含真实 ASIN/图片/链接
        })
    return out


def fetch_temu(market):
    tag = "temu.com" if market == "US" else "temu.com"
    url = f"https://www.{tag}/search_result.html?search_key=home%20storage%20organizer"
    txt, err = fetch_jina_html(url, timeout=60, retries=1)
    if txt and "Security verification" not in txt:
        return [], "PARSE_NOT_IMPLEMENTED"
    return [], err or "BLOCKED"


def compute_heat_score(p):
    rank_component = max(0, 40 - p["platform_rank_signal"])  # 搜索位置信号
    bought = p.get("bought_estimate") or 0
    bought_component = min(30, (8 if bought else 0) + (min(bought, 10000)/10000)*22)
    rev = p.get("reviews") or 0
    review_component = min(15, (min(rev, 5000)/5000)*15)
    rating_component = ((p.get("rating") or 0)/5)*10
    score = rank_component + bought_component + review_component + rating_component
    return round(min(100, score), 1)


def build_ranking(products, market, run_ts):
    cur_week = datetime.now(NZ_TZ).strftime("%G-W%V")
    prev = None
    path = os.path.join(DATA_DIR, f"latest_{market}.json")
    if os.path.exists(path):
        try:
            candidate = json.load(open(path, encoding="utf-8"))
            # 只有上一份快照属于不同周，才当作"上周"基准；
            # 同一周内重复采集（手动触发/重试）视为同一期刷新，不虚增 streak / 排名变化。
            if candidate.get("week") != cur_week:
                prev = candidate
        except Exception:
            prev = None
    prev_map = {it["product_id"]: it for it in (prev.get("products", []) if prev else [])}

    # 用 ASIN 去重（比标题 hash 更准）
    dedup = {}
    for p in products:
        p["product_id"] = p["asin"]
        cur = dedup.get(p["asin"])
        if not cur or (p.get("bought_estimate") or 0) > (cur.get("bought_estimate") or 0):
            dedup[p["asin"]] = p

    scored = list(dedup.values())
    for p in scored: p["heat_score"] = compute_heat_score(p)
    scored.sort(key=lambda x: (-x["heat_score"], x["platform_rank_signal"]))

    final = []
    for idx, p in enumerate(scored[:20], 1):
        old = prev_map.get(p["product_id"])
        p["rank"] = idx
        p["prev_rank"] = old["rank"] if old else None
        p["rank_change"] = (old["rank"] - idx) if old else None
        p["is_new"] = old is None
        p["streak_weeks"] = (old.get("streak_weeks", 1) + 1) if old else 1
        p["first_seen_price"] = old.get("first_seen_price", p["price"]) if old else p["price"]
        # 历史最高/最低价
        p["hist_high"] = max(old.get("hist_high", old.get("price", p["price"])), p["price"]) if old else p["price"]
        p["hist_low"] = min(old.get("hist_low", old.get("price", p["price"])), p["price"]) if old else p["price"]
        p["collected_at"] = run_ts
        final.append(p)
    return final


def collect_market(market, limit=None):
    run_ts = datetime.now(NZ_TZ).isoformat()
    log = {"market": market, "run_at": run_ts, "sources": [], "errors": []}
    allp = []
    cats = CATEGORIES[market][:limit] if limit else CATEGORIES[market]
    for cat, kw in cats:
        url = amazon_search_url(kw, market)
        html, err = fetch_jina_html(url)
        if html:
            items = parse_html(html, market, cat)
            allp.extend(items)
            log["sources"].append({"category": cat, "keyword": kw, "url": url, "status": "ok", "count": len(items)})
        else:
            log["sources"].append({"category": cat, "keyword": kw, "url": url, "status": "fail", "error": err})
            log["errors"].append(f"{cat}: {err}")
        time.sleep(1 + random.random())

    temu_items, temu_err = fetch_temu(market)
    allp.extend(temu_items)
    log["sources"].append({"category": "Temu", "status": "ok" if temu_items else "fail", "count": len(temu_items), "error": None if temu_items else temu_err})
    if not temu_items:
        log["errors"].append(f"Temu {market}: 无法采集({temu_err})——反爬验证码拦截，未使用替代/旧数据")

    ranking = build_ranking(allp, market, run_ts)
    week = datetime.now(NZ_TZ).strftime("%G-W%V")
    snap = {"market": market, "generated_at": run_ts, "week": week,
            "count": len(ranking), "products": ranking, "log": log}
    with open(os.path.join(HISTORY_DIR, f"{market}_{week}.json"), "w", encoding="utf-8") as f:
        json.dump(snap, f, ensure_ascii=False, indent=2)
    with open(os.path.join(DATA_DIR, f"latest_{market}.json"), "w", encoding="utf-8") as f:
        json.dump(snap, f, ensure_ascii=False, indent=2)
    print(f"[{market}] week={week} products={len(ranking)} ok={sum(1 for s in log['sources'] if s['status']=='ok')} errors={len(log['errors'])}")
    return snap


def write_history_index():
    """生成历史文件索引，供前端读取历史曲线。"""
    idx = {"US": [], "NZ": []}
    for mk in idx:
        for f in sorted(os.listdir(HISTORY_DIR)):
            if f.startswith(mk + "_") and f.endswith(".json"):
                idx[mk].append("history/" + f)
    with open(os.path.join(HISTORY_DIR, "index.json"), "w", encoding="utf-8") as fp:
        json.dump(idx, fp, ensure_ascii=False, indent=2)
    print("history index:", {k: len(v) for k, v in idx.items()})


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--market", choices=["US", "NZ", "ALL"], default="ALL")
    ap.add_argument("--limit", type=int, default=None)
    args = ap.parse_args()
    if args.market in ("US", "ALL"): collect_market("US", args.limit)
    if args.market in ("NZ", "ALL"): collect_market("NZ", args.limit)
    write_history_index()


if __name__ == "__main__":
    main()
