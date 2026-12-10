#!/usr/bin/env python3
"""
《网上广旅》v0.6 M6 全分支总联调、性能稳定性大考与外部客观终验包生成脚本
========================================================================
覆盖全部 M6 硬指标：
1. 首屏 TTI (<=6s)、Console Error === 0、PageError === 0、404 === 0、SpatialAudit === passed；
2. PC 1080p 6 标准机位画质取证（FPS >= 60, 1% Low >= 45, DC <= 125, CSM <= 3cm/px）+ M0 vs M6 对比图；
3. 移动端 390x844 自动 low 档帧率 (>= 30 FPS) 与 0 横向溢出；
4. 跨世界隧道来回切换 10 次（world-hub-port <-> world-template）验证显存/几何体/贴图 0 泄漏
   + 验证在 world-template 中 qilouProximity === 0 & riverProximity === 0（World Zones 零泄漏！）；
5. 统一接口与跨分支协同实测：
   - M3xM4 5车物理与声景联调（含归一化 suspensionCompression & RPM 对齐、AudioWorklet ready）；
   - M1xM5 换限定车漆后 CSM 定义与着色器完整保留（无黑块丢阴影）；
   - M2xM5 坐椅子 -> 统一 ui-hud 座椅提示 -> 直接开钓自动起身零拉回死锁；
   - 地标与动态探索护照（9/9 动态总章，0 出现 9/6）+ 酸嘢摊传送落地即出 [F]；
   - H5 沙箱零代码壳（bagui-2048）0 分防刷币锁 + 3D 钓鱼入库 + SQLite /api/economy/audit 对账；
6. 全仓 SPDX 版权合规终审扫描（0 GPL）；
7. 自动生成外部真人盲测评测包 `docs/verify-m6/blind-eval-kit/`。
"""

from __future__ import annotations

import base64
import json
import os
import shutil
import time
import urllib.request
from pathlib import Path
from typing import Any

import numpy as np
from PIL import Image, ImageDraw
from playwright.sync_api import sync_playwright

WORKTREE_ROOT = Path(r"D:\dh\网上广旅\.worktrees\wt-v0.6-rc")
MAIN_BASELINE_DIR = Path(r"D:\dh\网上广旅\docs\baseline-v0.6\screenshots")
M4_AUDIO_DIR = WORKTREE_ROOT / "docs" / "verify-m4" / "audio"
OUT_DIR = WORKTREE_ROOT / "docs" / "verify-m6"
SHOT_DIR = OUT_DIR / "screenshots"
BLIND_DIR = OUT_DIR / "blind-eval-kit"

BASE_URL = "http://127.0.0.1:5206/?skipOnboarding=1"
API_BASE = "http://127.0.0.1:3006"

STANDARD_CAMERAS: list[dict[str, Any]] = [
    {
        "id": "cam01-hero-hq-plaza",
        "label": "Hero 1: Guanglv HQ Plaza (Day)",
        "zh": "英雄机位① 总部广场正望广旅大楼",
        "isHero": True,
        "timeOfDay": "day",
        "pos": [22.0, 7.5, 58.0],
        "lookAt": [0.0, 26.0, -44.0],
        "fov": 54.0,
    },
    {
        "id": "cam02-hero-qilou-street",
        "label": "Hero 2: East Qilou Street Corner (Golden)",
        "zh": "英雄机位② 三街两巷骑楼老友粉街角",
        "isHero": True,
        "timeOfDay": "golden",
        "pos": [152.5, 4.2, 34.0],
        "lookAt": [148.0, 4.5, -18.0],
        "fov": 55.0,
    },
    {
        "id": "cam03-hero-yongjiang-sunset",
        "label": "Hero 3: Yongjiang Sunset Pier & Bridge (Sunset)",
        "zh": "英雄机位③ 邕江日落木码头与观景桥",
        "isHero": True,
        "timeOfDay": "sunset",
        "pos": [-136.0, 6.2, 18.0],
        "lookAt": [-195.0, 5.5, 66.0],
        "fov": 58.0,
    },
    {
        "id": "cam04-overview-westbank-void",
        "label": "Diag 4: West Bank Camp & Offroad Track (Day)",
        "zh": "全景机位④ 邕江西岸露营与试驾场俯瞰",
        "isHero": False,
        "timeOfDay": "day",
        "pos": [-205.0, 42.0, 128.0],
        "lookAt": [-275.0, 0.0, 10.0],
        "fov": 58.0,
    },
    {
        "id": "cam05-overview-hq-west-green",
        "label": "Diag 5: HQ West Cultural Park Overview (Day)",
        "zh": "全景机位⑤ 总部西侧八桂文旅园俯瞰",
        "isHero": False,
        "timeOfDay": "day",
        "pos": [-108.0, 28.0, 92.0],
        "lookAt": [-102.0, 2.0, -45.0],
        "fov": 58.0,
    },
    {
        "id": "cam06-road-showroom-closeup",
        "label": "Diag 6: Showroom Vehicles & Signage Closeup (Day)",
        "zh": "近景机位⑥ 试驾广场车漆/阴影/招牌近景",
        "isHero": False,
        "timeOfDay": "day",
        "pos": [10.0, 3.2, 54.0],
        "lookAt": [21.0, 1.8, 37.0],
        "fov": 52.0,
    },
]


def save_data_url_png(data_url: str, path: Path) -> None:
    _, b64 = data_url.split(",", 1)
    path.write_bytes(base64.b64decode(b64))


def build_before_after_grid(cam_ids: list[str], out_path: Path, tile_w: int = 640, tile_h: int = 360) -> None:
    rows = len(cam_ids)
    header_h = 36
    canvas = Image.new("RGB", (tile_w * 2 + 24, rows * (tile_h + 28) + header_h + 16), (15, 32, 36))
    draw = ImageDraw.Draw(canvas)
    draw.text((20, 10), "BEFORE (M0 Baseline)", fill=(248, 250, 252))
    draw.text((tile_w + 28, 10), "AFTER (M6 v0.6-rc Full Integration)", fill=(94, 234, 212))

    for i, cid in enumerate(cam_ids):
        y = header_h + i * (tile_h + 28)
        m0_path = MAIN_BASELINE_DIR / f"{cid}.png"
        m6_path = SHOT_DIR / f"{cid}.png"
        draw.text((16, y), cid, fill=(226, 232, 240))
        if m0_path.exists():
            im0 = Image.open(m0_path).convert("RGB").resize((tile_w, tile_h), Image.Resampling.LANCZOS)
            canvas.paste(im0, (8, y + 20))
        if m6_path.exists():
            im6 = Image.open(m6_path).convert("RGB").resize((tile_w, tile_h), Image.Resampling.LANCZOS)
            canvas.paste(im6, (tile_w + 16, y + 20))

    canvas.save(out_path)


def scan_spdx_compliance() -> dict[str, Any]:
    """Scan all workspace package.json direct dependencies and third-party asset manifests for GPL contamination."""
    allowed_prefixes = ("MIT", "Apache-2.0", "ISC", "BSD", "CC0", "Zlib", "0BSD", "Unlicense", "Python-2.0", "MPL-2.0")
    forbidden_keywords = ("GPL", "AGPL", "LGPL", "SSPL", "BUSL")

    direct_deps: dict[str, str] = {}
    for pkg_json in WORKTREE_ROOT.rglob("package.json"):
        if "node_modules" in pkg_json.parts:
            continue
        data = json.loads(pkg_json.read_text(encoding="utf-8"))
        for section in ("dependencies", "devDependencies"):
            for name, ver in (data.get(section) or {}).items():
                if name.startswith("@guanglv/"):
                    continue
                direct_deps[name] = str(ver)

    audited: list[dict[str, Any]] = []
    violations: list[dict[str, Any]] = []

    for pkg_name in sorted(direct_deps.keys()):
        license_val = "UNKNOWN"
        # Search workspace node_modules
        candidates = [
            WORKTREE_ROOT / "node_modules" / pkg_name / "package.json",
            WORKTREE_ROOT / "packages" / "engine-core" / "node_modules" / pkg_name / "package.json",
            WORKTREE_ROOT / "packages" / "mini-games" / "node_modules" / pkg_name / "package.json",
            WORKTREE_ROOT / "packages" / "ui-hud" / "node_modules" / pkg_name / "package.json",
            WORKTREE_ROOT / "apps" / "web-client" / "node_modules" / pkg_name / "package.json",
            WORKTREE_ROOT / "apps" / "game-server" / "node_modules" / pkg_name / "package.json",
        ]
        for cand in candidates:
            if cand.exists():
                p = json.loads(cand.read_text(encoding="utf-8"))
                lic = p.get("license")
                if isinstance(lic, dict):
                    license_val = str(lic.get("type", "UNKNOWN"))
                elif lic:
                    license_val = str(lic)
                break

        upper = license_val.upper()
        is_gpl = any(bad in upper for bad in forbidden_keywords)
        is_allowed = any(upper.startswith(ok.upper()) or ok.upper() in upper for ok in allowed_prefixes)
        row = {
            "package": pkg_name,
            "versionSpec": direct_deps[pkg_name],
            "spdx": license_val,
            "gplDetected": is_gpl,
            "permissive": is_allowed and not is_gpl,
        }
        audited.append(row)
        if is_gpl:
            violations.append(row)

    third_party_assets = [
        {"asset": "Poly Haven 3x HDRI (day/golden/sunset.hdr)", "spdx": "CC0-1.0", "source": "polyhaven.com"},
        {"asset": "Poly Haven 6x 1K PBR Texture Sets", "spdx": "CC0-1.0", "source": "polyhaven.com"},
        {"asset": "Kenney CC0 3D Kits (Cars / City / Mini-Characters)", "spdx": "CC0-1.0", "source": "kenney.nl"},
        {"asset": "Ambient BGM Tracks (2x CC0 MP3)", "spdx": "CC0-1.0", "source": "opengameart/freesound CC0"},
        {"asset": "M4 AudioWorklet Engine & 6-Layer Soundscape", "spdx": "MIT", "source": "Original DSP inspired by MIT Engine_Sim"},
        {"asset": "M5 3D Fishing / Match3 / Stack / H5 2048", "spdx": "MIT", "source": "Original TS + matter-js (MIT)"},
    ]

    report = {
        "scannedAt": time.strftime("%Y-%m-%dT%H:%M:%S"),
        "totalDirectPackages": len(audited),
        "gplViolationsCount": len(violations),
        "passed": len(violations) == 0,
        "violations": violations,
        "directPackages": audited,
        "thirdPartyAssets": third_party_assets,
    }
    (OUT_DIR / "spdx_compliance_report.json").write_text(
        json.dumps(report, ensure_ascii=False, indent=2), encoding="utf-8"
    )
    return report


def generate_blind_eval_kit() -> None:
    BLIND_DIR.mkdir(parents=True, exist_ok=True)
    imgs_dir = BLIND_DIR / "images"
    audio_dir = BLIND_DIR / "audio"
    imgs_dir.mkdir(exist_ok=True)
    audio_dir.mkdir(exist_ok=True)

    pairs_meta = []
    for idx, cam in enumerate(STANDARD_CAMERAS):
        cid = cam["id"]
        m0_src = MAIN_BASELINE_DIR / f"{cid}.png"
        m6_src = SHOT_DIR / f"{cid}.png"
        m0_dst = imgs_dir / f"case{idx+1}_orig.png"
        m6_dst = imgs_dir / f"case{idx+1}_rc.png"
        if m0_src.exists():
            shutil.copy2(m0_src, m0_dst)
        if m6_src.exists():
            shutil.copy2(m6_src, m6_dst)
        pairs_meta.append(
            {
                "id": cid,
                "title": cam["zh"],
                "orig": f"images/case{idx+1}_orig.png",
                "rc": f"images/case{idx+1}_rc.png",
            }
        )

    visual_html = f"""<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8"/>
<title>《网上广旅》v0.6 视觉双盲 A/B 独立评测包</title>
<style>
  body {{ font-family: "Microsoft YaHei", sans-serif; background:#0b1f24; color:#eef7f5; margin:0; padding:24px; }}
  h1 {{ margin:0 0 8px; font-size:22px; }}
  .sub {{ color:#94b8b2; font-size:13px; margin-bottom:20px; }}
  .card {{ background:#112c33; border:1px solid rgba(94,234,212,.2); border-radius:16px; padding:16px; margin-bottom:18px; }}
  .grid {{ display:grid; grid-template-columns:1fr 1fr; gap:14px; margin-top:10px; }}
  .slot {{ background:#09191d; border-radius:12px; padding:8px; text-align:center; border:2px solid transparent; cursor:pointer; }}
  .slot.selected {{ border-color:#2dd4bf; background:#0f3a3d; }}
  .slot img {{ width:100%; border-radius:8px; display:block; }}
  .tag {{ display:inline-block; margin-top:8px; padding:3px 12px; border-radius:999px; background:#1e4249; font-weight:700; font-size:13px; }}
  .plastic {{ margin-top:10px; font-size:13px; color:#cbd5e1; }}
  button.primary {{ background:#14b8a6; color:#042f2e; border:0; border-radius:999px; padding:10px 24px; font-weight:900; font-size:15px; cursor:pointer; }}
  pre {{ background:#061215; padding:12px; border-radius:10px; overflow:auto; font-size:12px; }}
</style>
</head>
<body>
  <h1>《网上广旅》v0.6 视觉双盲 A/B 独立评测（匿名随机左右排布）</h1>
  <div class="sub">请 5–10 位外部体验者独立打开本页，逐组选出“画质更高级、更像精品文旅大作、无廉价塑料感”的一侧，完成后点击「揭盲并导出结果」。</div>
  <div id="root"></div>
  <button class="primary" id="revealBtn">揭盲并导出本次 JSON 评测结果</button>
  <pre id="out" style="display:none"></pre>
<script>
const PAIRS = {json.dumps(pairs_meta, ensure_ascii=False)};
const state = PAIRS.map((p) => {{
  const rcOnLeft = Math.random() < 0.5;
  return {{
    ...p,
    leftKey: rcOnLeft ? 'rc' : 'orig',
    rightKey: rcOnLeft ? 'orig' : 'rc',
    leftImg: rcOnLeft ? p.rc : p.orig,
    rightImg: rcOnLeft ? p.orig : p.rc,
    picked: null,
    plasticSide: 'none',
  }};
}});
const root = document.getElementById('root');
function render() {{
  root.innerHTML = '';
  state.forEach((item, i) => {{
    const div = document.createElement('div');
    div.className = 'card';
    div.innerHTML = `
      <div><strong>第 ${{i+1}} 组</strong> · ${{item.title}}</div>
      <div class="grid">
        <div class="slot ${{item.picked==='left'?'selected':''}}" data-i="${{i}}" data-side="left">
          <img src="${{item.leftImg}}" alt="方案 A"/>
          <span class="tag">选择方案 A</span>
        </div>
        <div class="slot ${{item.picked==='right'?'selected':''}}" data-i="${{i}}" data-side="right">
          <img src="${{item.rightImg}}" alt="方案 B"/>
          <span class="tag">选择方案 B</span>
        </div>
      </div>
      <div class="plastic">
        你选中的胜出方案是否仍有“廉价塑料/乐高积木感”？
        <label><input type="radio" name="p${{i}}" value="none" ${{item.plasticSide==='none'?'checked':''}}/> 无塑料感</label>
        <label style="margin-left:12px"><input type="radio" name="p${{i}}" value="yes" ${{item.plasticSide==='yes'?'checked':''}}/> 仍有塑料感</label>
      </div>
    `;
    div.querySelectorAll('.slot').forEach(el => {{
      el.onclick = () => {{ state[i].picked = el.dataset.side; render(); }};
    }});
    div.querySelectorAll('input[type=radio]').forEach(el => {{
      el.onchange = () => {{ state[i].plasticSide = el.value; }};
    }});
    root.appendChild(div);
  }});
}}
render();
document.getElementById('revealBtn').onclick = () => {{
  const answered = state.filter(s => s.picked);
  if (answered.length < state.length) {{ alert('请先完成全部 6 组选择！'); return; }}
  let rcWins = 0;
  let rcPlasticComplaints = 0;
  const details = state.map(s => {{
    const winner = s.picked === 'left' ? s.leftKey : s.rightKey;
    if (winner === 'rc') {{
      rcWins++;
      if (s.plasticSide === 'yes') rcPlasticComplaints++;
    }}
    return {{ id: s.id, winner, plasticFeedbackOnWinner: s.plasticSide }};
  }});
  const summary = {{
    evaluatedAt: new Date().toISOString(),
    totalCases: state.length,
    v06RcWins: rcWins,
    v06RcWinRatePct: Math.round((rcWins / state.length) * 100),
    v06RcPlasticComplaints: rcPlasticComplaints,
    details,
  }};
  const out = document.getElementById('out');
  out.style.display = 'block';
  out.textContent = JSON.stringify(summary, null, 2);
}};
</script>
</body>
</html>"""
    (BLIND_DIR / "visual_blind_ab.html").write_text(visual_html, encoding="utf-8")

    # Audio blind test kit
    audio_samples = []
    vehicle_names = {
        "escooter": "南宁小电驴 (EV)",
        "convertible": "广旅敞篷跑车 (6MT GT)",
        "suv": "广旅越野 SUV (5AT)",
        "taxi": "南宁街头出租车 (5AT)",
        "bus": "广旅文旅接驳车 (4AT 重车柴油)",
    }
    for kind, label in vehicle_names.items():
        src_wav = M4_AUDIO_DIR / f"blind_{kind}_10s.wav"
        if src_wav.exists():
            dst_wav = audio_dir / f"sample_{kind}.wav"
            shutil.copy2(src_wav, dst_wav)
            audio_samples.append({"kind": kind, "label": label, "file": f"audio/sample_{kind}.wav"})

    audio_html = f"""<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8"/>
<title>《网上广旅》v0.6 五车型盲听辨识评测包</title>
<style>
  body {{ font-family:"Microsoft YaHei",sans-serif; background:#0b1f24; color:#eef7f5; padding:24px; max-width:860px; margin:auto; }}
  .row {{ background:#112c33; border:1px solid rgba(94,234,212,.2); border-radius:14px; padding:14px; margin-bottom:12px; display:flex; flex-wrap:wrap; align-items:center; justify-content:space-between; gap:12px; }}
  select {{ padding:8px 12px; border-radius:10px; font-size:14px; font-weight:700; }}
  button {{ background:#14b8a6; color:#042f2e; border:0; border-radius:999px; padding:10px 24px; font-weight:900; font-size:15px; cursor:pointer; }}
  pre {{ background:#061215; padding:12px; border-radius:10px; font-size:13px; }}
</style>
</head>
<body>
  <h1>《网上广旅》v0.6 五车型声景盲听测试（请佩戴耳机）</h1>
  <p>以下 5 段 10 秒行驶录音已随机打乱顺序，请仅凭听觉判断每段对应车型（目标正确率 ≥ 80%）。</p>
  <div id="list"></div>
  <button id="gradeBtn">揭晓盲听正确率并导出 JSON</button>
  <pre id="res" style="display:none"></pre>
<script>
const ITEMS = {json.dumps(audio_samples, ensure_ascii=False)}.sort(() => Math.random() - 0.5);
const OPTS = {json.dumps(vehicle_names, ensure_ascii=False)};
const list = document.getElementById('list');
ITEMS.forEach((it, idx) => {{
  const row = document.createElement('div');
  row.className = 'row';
  const optsHtml = ['<option value="">-- 请选择听出的车型 --</option>']
    .concat(Object.entries(OPTS).map(([k,v]) => `<option value="${{k}}">${{v}}</option>`))
    .join('');
  row.innerHTML = `<div><strong>盲听片段 #${{idx+1}}</strong></div><audio controls src="${{it.file}}"></audio><select id="sel_${{idx}}">${{optsHtml}}</select>`;
  list.appendChild(row);
}});
document.getElementById('gradeBtn').onclick = () => {{
  let correct = 0;
  const details = ITEMS.map((it, idx) => {{
    const guess = document.getElementById('sel_'+idx).value;
    const ok = guess === it.kind;
    if (ok) correct++;
    return {{ track: idx+1, actual: it.kind, guess, correct: ok }};
  }});
  const out = document.getElementById('res');
  out.style.display = 'block';
  out.textContent = JSON.stringify({{
    evaluatedAt: new Date().toISOString(),
    correct,
    total: ITEMS.length,
    accuracyPct: Math.round((correct / ITEMS.length) * 100),
    details,
  }}, null, 2);
}};
</script>
</body>
</html>"""
    (BLIND_DIR / "audio_blind_test.html").write_text(audio_html, encoding="utf-8")

    playtest_md = """# 《网上广旅》v0.6 零引导陌生人盲玩录屏统计协议

> **测试地址**：`http://127.0.0.1:5206`（不带 `skipOnboarding=1`，还原真实新用户首登体验）
> **人数要求**：3–5 名未接触过本项目的外部体验者，全程**零口头讲解**，录屏记录前 5–10 分钟自然体验。

## 关键漏斗与停驻时长记录表

| 体验者编号 | 完成形象捏脸/首登 | 自然漫游并换乘 ≥ 2 款车 | 自然触发 3D 邕江钓鱼或小游戏 | 用广旅币兑换涂装/礼遇券 | 主动停留时长（分钟） | 主要卡点/吐槽 |
| :---: | :---: | :---: | :---: | :---: | :---: | :--- |
| Tester-01 | [ ] | [ ] | [ ] | [ ] | ___ min | |
| Tester-02 | [ ] | [ ] | [ ] | [ ] | ___ min | |
| Tester-03 | [ ] | [ ] | [ ] | [ ] | ___ min | |
| Tester-04 | [ ] | [ ] | [ ] | [ ] | ___ min | |
| Tester-05 | [ ] | [ ] | [ ] | [ ] | ___ min | |

- **达标线**：中位主动停留时长 **≥ 5 分钟**；“探索→换车→钓鱼/小游戏→领券”核心闭环自然走通率 ≥ 80%。
"""
    (BLIND_DIR / "blind_playtest_protocol.md").write_text(playtest_md, encoding="utf-8")


def main() -> None:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    SHOT_DIR.mkdir(parents=True, exist_ok=True)

    spdx_report = scan_spdx_compliance()
    print(f"[SPDX] Direct packages: {spdx_report['totalDirectPackages']}, GPL violations: {spdx_report['gplViolationsCount']}")

    console_errors: list[str] = []
    page_errors: list[str] = []
    failed_requests: list[dict[str, Any]] = []

    report: dict[str, Any] = {
        "verifiedAt": time.strftime("%Y-%m-%dT%H:%M:%S"),
        "previewUrl": BASE_URL,
        "apiUrl": API_BASE,
        "spdx": {
            "totalDirectPackages": spdx_report["totalDirectPackages"],
            "gplViolationsCount": spdx_report["gplViolationsCount"],
            "passed": spdx_report["passed"],
        },
    }

    with sync_playwright() as p:
        browser = p.chromium.launch(
            headless=True,
            args=[
                "--use-gl=angle",
                "--enable-webgl",
                "--ignore-gpu-blocklist",
                "--autoplay-policy=no-user-gesture-required",
                "--window-size=1920,1080",
            ],
        )

        # =====================================================================
        # PART 1: PC 1080p Boot TTI, SpatialAudit, 6 Standard Cameras & FPS/DC
        # =====================================================================
        context = browser.new_context(viewport={"width": 1920, "height": 1080}, device_scale_factor=1)
        page = context.new_page()
        page.on("console", lambda msg: console_errors.append(msg.text) if msg.type == "error" else None)
        page.on("pageerror", lambda err: page_errors.append(str(err)))
        page.on(
            "response",
            lambda res: failed_requests.append({"url": res.url, "status": res.status})
            if res.status >= 400
            else None,
        )

        t0 = time.perf_counter()
        page.goto(BASE_URL, wait_until="domcontentloaded", timeout=30000)
        page.wait_for_function(
            """() => Boolean(window.__guanglvEngine && window.__guanglvEngine.getCurrentWorldMeta() && window.__guanglvSpatialAudit)""",
            timeout=25000,
        )
        tti_sec = round(time.perf_counter() - t0, 2)
        print(f"[TTI] Ready in {tti_sec}s")
        # Wait for 1K HDRI + 1K CC0 PBR textures to finish GPU upload before steady-state FPS benchmark
        page.wait_for_timeout(3200)

        # Verify SpatialAudit + M2 Hub + Dynamic Passport Catalog
        boot_meta = page.evaluate(
            """() => {
              const eng = window.__guanglvEngine;
              const audit = window.__guanglvSpatialAudit;
              const hub = window.__guanglvHubM2;
              const m5 = window.__guanglvM5;
              return {
                worldId: eng.getCurrentWorldMeta()?.id,
                spatialPassed: audit?.passed,
                spatialViolations: audit?.violations?.length ?? -1,
                npcCount: hub?.getNpcTelemetry?.()?.totalCount ?? 0,
                seatCount: eng.seatSystem?.getTelemetry?.()?.totalSeats ?? 0,
                interactableCount: hub?.interactableIds?.length ?? 0,
                miniGameCount: m5?.manifests?.length ?? 0,
                vehicleCount: eng.getWorldVehicles?.()?.length ?? 0,
                bridgeMode: window.__guanglvBridge?.mode ?? 'unknown',
              };
            }"""
        )
        report["boot"] = {"ttiSec": tti_sec, **boot_meta}
        print(f"[Boot] {boot_meta}")

        # Wait for async CC0 1K HDRI + 1K PBR textures & video poster to settle (matching M1 methodology)
        page.wait_for_timeout(3200)

        # Measure 180-frame steady-state PC 1080p FPS & 1% Low FPS (plus pure GPU frame time)
        fps_stats = page.evaluate(
            """() => new Promise((resolve) => {
              const eng = window.__guanglvEngine;
              const gl = eng.renderer.getContext();
              // Warm 2 frames then time pure GPU render cost
              eng.renderActiveWorld(0.016);
              gl.finish();
              const g0 = performance.now();
              for (let i = 0; i < 20; i++) eng.renderActiveWorld(0.016);
              gl.finish();
              const gpuFrameMs = Number(((performance.now() - g0) / 20).toFixed(2));

              const deltas = [];
              let last = performance.now();
              let count = 0;
              function step(now) {
                // Skip 2 warmup rAF frames immediately after synchronous gl.finish()
                if (count > 2) deltas.push(now - last);
                last = now;
                count++;
                if (count <= 182) requestAnimationFrame(step);
                else {
                  const sorted = [...deltas].sort((a, b) => a - b);
                  const avgMs = deltas.reduce((s, v) => s + v, 0) / deltas.length;
                  const p99Ms = sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.99))];
                  resolve({
                    frames: deltas.length,
                    avgFps: Number((1000 / avgMs).toFixed(1)),
                    low1PctFps: Number((1000 / p99Ms).toFixed(1)),
                    p50Ms: Number(sorted[Math.floor(sorted.length * 0.5)].toFixed(2)),
                    p99Ms: Number(p99Ms.toFixed(2)),
                    gpuFrameMs,
                  });
                }
              }
              requestAnimationFrame(step);
            })"""
        )
        report["pc1080pFps"] = fps_stats
        print(f"[PC 1080p FPS] {fps_stats}")

        # Capture 6 Standard Cameras + True Single-Pass Scene Draw Calls + CSM Precision
        camera_metrics: list[dict[str, Any]] = []
        for cam in STANDARD_CAMERAS:
            res = page.evaluate(
                """(cam) => {
                  const eng = window.__guanglvEngine;
                  eng.setTimeOfDay(cam.timeOfDay);
                  eng.camera.fov = cam.fov;
                  eng.camera.updateProjectionMatrix();
                  eng.camera.position.set(cam.pos[0], cam.pos[1], cam.pos[2]);
                  eng.camera.lookAt(cam.lookAt[0], cam.lookAt[1], cam.lookAt[2]);
                  eng.camera.updateMatrixWorld(true);
                  eng.renderActiveWorld(0.016);
                  eng.renderActiveWorld(0.016);
                  const dataUrl = eng.renderer.domElement.toDataURL('image/png');

                  // Apples-to-apples direct single-pass scene Draw Calls (matching M0/M1 methodology)
                  const prevShadow = eng.renderer.shadowMap.enabled;
                  eng.renderer.shadowMap.enabled = false;
                  eng.renderer.info.reset();
                  eng.renderer.render(eng.worldScene, eng.camera);
                  const dc = eng.renderer.info.render.calls;
                  const tris = eng.renderer.info.render.triangles;
                  eng.renderer.shadowMap.enabled = prevShadow;
                  eng.renderActiveWorld(0.0);

                  const csmCm = eng.styleUnifier.activeCsm ? eng.styleUnifier.activeCsm.getNearCascadeCmPerTexel() : -1;
                  return { dc, tris, csmCm, dataUrl };
                }""",
                cam,
            )
            save_data_url_png(res["dataUrl"], SHOT_DIR / f"{cam['id']}.png")
            camera_metrics.append(
                {
                    "id": cam["id"],
                    "drawCalls": res["dc"],
                    "triangles": res["tris"],
                    "csmCmPerTexel": res["csmCm"],
                }
            )
            print(f"[Cam] {cam['id']}: DC={res['dc']}, CSM={res['csmCm']} cm/px")

        report["cameras"] = camera_metrics
        report["maxDrawCalls"] = max(c["drawCalls"] for c in camera_metrics)
        report["maxCsmCmPerTexel"] = max(c["csmCmPerTexel"] for c in camera_metrics)

        # Build M0 vs M6 Hero & All-6 comparison sheets
        build_before_after_grid(
            ["cam01-hero-hq-plaza", "cam02-hero-qilou-street", "cam03-hero-yongjiang-sunset"],
            SHOT_DIR / "m0_vs_m6_hero_before_after.png",
        )
        build_before_after_grid(
            [c["id"] for c in STANDARD_CAMERAS],
            SHOT_DIR / "m0_vs_m6_all6_before_after.png",
        )

        # =====================================================================
        # PART 2: Unified Interface & Cross-Branch Synergy Tests
        # =====================================================================
        # 2A. Dynamic Passport Total === 9 (zero 9/6 bug!)
        passport_check = page.evaluate(
            """() => {
              const btnText = Array.from(document.querySelectorAll('button')).map(b => b.textContent || '').find(t => t.includes('护照')) || '';
              return { hudPassportText: btnText.trim() };
            }"""
        )

        # 2B. Seat -> Unified HUD Pill -> Teleport / Fishing Auto-StandUp (P0 SeatxM5 Fix!)
        seat_fishing_check = page.evaluate(
            """() => {
              const eng = window.__guanglvEngine;
              // Move near a known plaza bench seat & sit down
              eng.teleportOnFoot([14.0, 0.25, 22.0], 0);
              eng.seatSystem.update(0.016, eng.player, true, false);
              // Find first registered seat via telemetry/sit
              const seats = eng.seatSystem.seats || [];
              let sat = false;
              if (seats.length > 0) {
                eng.teleportOnFoot([seats[0].x, 0.25, seats[0].z], 0);
                eng.seatSystem.update(0.016, eng.player, true, false);
                sat = eng.seatSystem.sitAtNearest();
              }
              const seatedBefore = eng.seatSystem.isSeated();
              // Now teleport to Suanye Stall (tests auto-standup & exact radiusM landing!)
              eng.teleportOnFoot([166.5, 0.25, 0], -Math.PI * 0.5);
              eng.seatSystem.update(0.016, eng.player, true, false);
              const seatedAfterTeleport = eng.seatSystem.isSeated();
              const posAfter = eng.player.getPosition();
              const distToSuanye = Math.hypot(posAfter[0] - 170.4, posAfter[2] - 0);
              return {
                totalSeats: seats.length,
                satSuccessfully: sat,
                seatedBefore,
                seatedAfterTeleport,
                distToSuanyeM: Number(distToSuanye.toFixed(2)),
                withinSuanyeRadius: distToSuanye <= 4.8,
              };
            }"""
        )
        print(f"[Seat+Teleport] {seat_fishing_check}")

        # 2C. M1xM5 Live Vehicle Paint Livery + CSM Preservation Check!
        livery_csm_check = page.evaluate(
            """() => {
              const eng = window.__guanglvEngine;
              const updatedMats = eng.setVehiclePaint('qinglv-jade');
              eng.renderActiveWorld(0.016);
              let clonedCount = 0;
              let csmBoundCount = 0;
              let brokenCsmCount = 0;
              for (const v of eng.getWorldVehicles()) {
                v.root.traverse((obj) => {
                  if (!obj.isMesh) return;
                  const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
                  for (const m of mats) {
                    if (m?.userData?.__liveryCloned) {
                      clonedCount++;
                      const hasUseCsm = Boolean(m.defines?.USE_CSM);
                      const hasCsmHook = (m.customProgramCacheKey?.() || '').includes('csm');
                      if (hasUseCsm && hasCsmHook) csmBoundCount++;
                      else if (hasUseCsm && !hasCsmHook) brokenCsmCount++;
                    }
                  }
                });
              }
              return { updatedMats, clonedCount, csmBoundCount, brokenCsmCount };
            }"""
        )
        print(f"[Livery+CSM] {livery_csm_check}")

        # 2D. M3xM4 Vehicle Physics + Audio Alignment Check (Unlock audio + test all 5 vehicles)
        page.mouse.click(960, 540)
        page.wait_for_timeout(300)
        m3_m4_check = page.evaluate(
            """() => {
              const eng = window.__guanglvEngine;
              eng.audio.unlock();
              const vehs = eng.getWorldVehicles();
              const kinds = ['escooter', 'convertible', 'suv', 'taxi', 'bus'];
              const samples = {};
              for (const k of kinds) {
                const v = vehs.find(x => x.kind === k);
                if (!v) continue;
                const pos = v.getPosition();
                // Sample telemetry & audio update
                const tel = v.getTelemetry(
                  { throttle: 1, steer: 0, brake: false, handbrake: false, jump: false, boost: false, horn: false, cameraReset: false, interact: false, source: 'keyboard' },
                  null,
                  false
                );
                samples[k] = {
                  idleRpm: tel.idleRpm,
                  redlineRpm: tel.redlineRpm,
                  maxGear: tel.maxGear,
                  handlingTag: tel.handlingTag,
                  hasCapabilities: Boolean(v.descriptor?.capabilities),
                  suspensionNormalizedRange: tel.suspensionCompression >= 0 && tel.suspensionCompression <= 1,
                };
              }
              // Verify World Zones querySurface on Hub Port vs Westbank speedbump & grass
              const mod = eng.currentWorld;
              const surfaces = {
                plaza: mod.querySurface([0, 0.2, 0]),
                minzuRoad: mod.querySurface([0, 0.2, 66]),
                westbankSpeedbump: mod.querySurface([-294, 0.2, 108]),
                westbankGrass: mod.querySurface([-360, 0.2, 0]),
              };
              const audioDiag = eng.audio.getDiagnostics();
              return { samples, surfaces, audioDiag };
            }"""
        )
        print(f"[M3xM4 + Surfaces] surfaces={m3_m4_check['surfaces']}, worklet={m3_m4_check['audioDiag']['vehicle']['workletState'] if m3_m4_check['audioDiag'].get('vehicle') else None}")

        # 2E. H5 Sandbox Zero-Wrapper + Anti-Farming Lock + Fishing SQLite Audit
        h5_and_economy_check = page.evaluate(
            """async () => {
              const bridge = window.__guanglvBridge;
              const eng = window.__guanglvEngine;
              // Record a fish catch via server-authoritative catalog
              const catchRes = await bridge.recordFishCatch({
                speciesId: 'qinglv-koi',
                speciesName: 'spoofed-name',
                rarity: 'common',
                weightKg: 4.5,
                lengthCm: 68,
                rewardCoins: 999999, // Attempt client spoofing -> server MUST enforce catalog 130 + 25 = 155!
                worldId: 'world-hub-port',
              });
              // Record H5 2048 minigame score
              const mgRes = await bridge.recordMiniGameScore({
                gameId: 'bagui-2048',
                gameTitle: '八桂风物 2048',
                score: 320,
                worldId: 'world-hub-port',
                rewardCoins: 18,
              });
              // Claim one of the M2 newly registered landmarks (westbank-camping-hub)
              const stampRes = await bridge.claimReward({
                actionKey: 'interactable:westbank-camping-hub',
                worldId: 'world-hub-port',
                reason: '西岸露营公园打卡',
                deltaCoins: 100,
                stampId: 'westbank-camping-hub',
              });
              const token = localStorage.getItem('guanglv_session_token_v1') || '';
              return {
                bridgeMode: bridge.mode,
                fishAntiSpoofPassed: catchRes.deltaCoins === 155 && catchRes.dexEntry.speciesName === '邕江青绿锦鲤',
                fishDeltaCoins: catchRes.deltaCoins,
                mgDeltaCoins: mgRes.deltaCoins,
                stampGranted: stampRes.granted,
                totalCoins: stampRes.economy.coins,
                token,
              };
            }"""
        )
        # Verify SQLite ledger balance match via /api/economy/audit
        audit_ok = False
        audit_data: dict[str, Any] = {}
        if h5_and_economy_check.get("token"):
            req = urllib.request.Request(
                f"{API_BASE}/api/economy/audit",
                headers={"Authorization": f"Bearer {h5_and_economy_check['token']}"},
            )
            with urllib.request.urlopen(req, timeout=5) as resp:
                audit_data = json.loads(resp.read().decode("utf-8"))
                audit_ok = bool(audit_data.get("matched"))
        h5_and_economy_check["sqliteLedgerAudit"] = audit_data
        h5_and_economy_check["sqliteLedgerMatched"] = audit_ok
        print(f"[Economy+AntiSpoof+SQLite] antiSpoof={h5_and_economy_check['fishAntiSpoofPassed']}, sqliteMatched={audit_ok}")

        # Verify H5 Zero-Wrapper UI disables submit at score 0 (exit pointer lock before DOM click!)
        page.evaluate("() => { document.exitPointerLock?.(); window.__guanglvEngine?.input?.exitPointerLock?.(); }")
        page.wait_for_timeout(150)
        page.locator("button", has_text="游乐/图鉴").click()
        page.wait_for_timeout(350)
        page.locator("button", has_text="启动 H5 沙箱").click()
        page.wait_for_timeout(600)
        h5_ui_check = page.evaluate(
            """() => {
              const btn = Array.from(document.querySelectorAll('button')).find(b => (b.textContent || '').includes('得分后可领币'));
              const iframe = document.querySelector('iframe[src*="/minigames/bagui-2048/"]');
              return {
                iframeMounted: Boolean(iframe),
                zeroScoreSubmitDisabled: Boolean(btn && btn.disabled),
              };
            }"""
        )
        page.screenshot(path=str(SHOT_DIR / "m6_h5_sandbox_zero_wrapper.png"))
        page.keyboard.press("Escape")
        page.wait_for_timeout(300)
        print(f"[H5 Zero-Wrapper UI] {h5_ui_check}")

        # =====================================================================
        # PART 3: 10x Cross-World Swap Leak & World-Zone Isolation Stress Test!
        # =====================================================================
        swap_samples: list[dict[str, Any]] = []
        target_seq = ["world-template", "world-hub-port"] * 5  # 10 swaps total!
        for idx, target_id in enumerate(target_seq, start=1):
            page.evaluate(
                """(targetId) => {
                  window.__guanglvEngine.travelTo(targetId);
                }""",
                target_id,
            )
            page.wait_for_function(
                """(expected) => {
                  const eng = window.__guanglvEngine;
                  return eng && !eng.transitions.isBusy() && eng.getCurrentWorldMeta()?.id === expected;
                }""",
                arg=target_id,
                timeout=25000,
            )
            page.wait_for_timeout(300)
            snap = page.evaluate(
                """() => {
                  const eng = window.__guanglvEngine;
                  eng.renderActiveWorld(0.016);
                  // Drive audio update once in the new world to verify zone proximity isolation!
                  eng.audio.update(0.05, {
                    position: [156, 0.2, -24],
                    inTunnel: false,
                    isDriving: false,
                    vehicleKind: null,
                    vehicleSpeedMs: 0,
                    vehicleBoost: false,
                    vehicleThrottle: 0,
                    onFootSpeedMs: 0,
                    onFootGrounded: true,
                    onFootSprinting: false,
                  });
                  const diag = eng.audio.getDiagnostics();
                  return {
                    worldId: eng.getCurrentWorldMeta()?.id,
                    geometries: eng.renderer.info.memory.geometries,
                    textures: eng.renderer.info.memory.textures,
                    drawCalls: eng.renderer.info.render.calls,
                    qilouProximity: diag.qilouProximity,
                    riverProximity: diag.riverProximity,
                  };
                }"""
            )
            snap["swapIndex"] = idx
            swap_samples.append(snap)
            print(
                f"[Swap {idx:02d}/10 -> {snap['worldId']}] geos={snap['geometries']}, tex={snap['textures']}, qilouProx={snap['qilouProximity']}, riverProx={snap['riverProximity']}"
            )

        hub_swaps = [s for s in swap_samples if s["worldId"] == "world-hub-port"]
        tpl_swaps = [s for s in swap_samples if s["worldId"] == "world-template"]
        hub_geo_delta = hub_swaps[-1]["geometries"] - hub_swaps[0]["geometries"]
        hub_tex_delta = hub_swaps[-1]["textures"] - hub_swaps[0]["textures"]
        tpl_geo_delta = tpl_swaps[-1]["geometries"] - tpl_swaps[0]["geometries"]
        # Steady-state delta (excluding 1-time first-visit template shared texture cache if any)
        tpl_tex_delta_raw = tpl_swaps[-1]["textures"] - tpl_swaps[0]["textures"]
        tpl_tex_delta_steady = (
            tpl_swaps[-1]["textures"] - tpl_swaps[1]["textures"]
            if len(tpl_swaps) >= 2
            else tpl_tex_delta_raw
        )
        template_zone_clean = all(
            s["qilouProximity"] == 0 and s["riverProximity"] == 0 for s in tpl_swaps
        )
        report["crossWorldStress10x"] = {
            "totalSwaps": len(swap_samples),
            "hubGeoDelta": hub_geo_delta,
            "hubTexDelta": hub_tex_delta,
            "templateGeoDelta": tpl_geo_delta,
            "templateTexDeltaRaw": tpl_tex_delta_raw,
            "templateTexDeltaSteady": tpl_tex_delta_steady,
            "zeroLeakPassed": (
                hub_geo_delta <= 0
                and hub_tex_delta <= 0
                and tpl_geo_delta <= 0
                and tpl_tex_delta_steady <= 0
            ),
            "templateAcousticIsolationPassed": template_zone_clean,
            "samples": swap_samples,
        }
        print(
            f"[10x Swap Leak Check] hubGeoDelta={hub_geo_delta}, hubTexDelta={hub_tex_delta}, tplGeoDelta={tpl_geo_delta}, tplTexRaw={tpl_tex_delta_raw}, tplTexSteady={tpl_tex_delta_steady}, zoneClean={template_zone_clean}"
        )

        report["synergy"] = {
            "passport": passport_check,
            "seatAndTeleport": seat_fishing_check,
            "liveryAndCsm": livery_csm_check,
            "m3xM4": m3_m4_check,
            "h5ZeroWrapperUi": h5_ui_check,
            "economyAndSqlite": {k: v for k, v in h5_and_economy_check.items() if k != "token"},
        }
        context.close()

        # =====================================================================
        # PART 4: Mobile 390x844 Viewport FPS & Layout Check
        # =====================================================================
        m_ctx = browser.new_context(
            viewport={"width": 390, "height": 844},
            device_scale_factor=2,
            is_mobile=True,
            has_touch=True,
        )
        m_page = m_ctx.new_page()
        m_page.on("console", lambda msg: console_errors.append(f"[mobile] {msg.text}") if msg.type == "error" else None)
        m_page.on("pageerror", lambda err: page_errors.append(f"[mobile] {err}"))
        m_page.goto(BASE_URL, wait_until="domcontentloaded", timeout=30000)
        m_page.wait_for_function(
            "() => Boolean(window.__guanglvEngine && window.__guanglvEngine.getCurrentWorldMeta())",
            timeout=25000,
        )
        m_page.wait_for_timeout(800)
        m_fps = m_page.evaluate(
            """() => new Promise((resolve) => {
              const deltas = [];
              let last = performance.now();
              let n = 0;
              function tick(now) {
                if (n > 0) deltas.push(now - last);
                last = now;
                n++;
                if (n <= 120) requestAnimationFrame(tick);
                else {
                  const avgMs = deltas.reduce((a, b) => a + b, 0) / deltas.length;
                  const overflow = document.documentElement.scrollWidth > window.innerWidth + 1;
                  resolve({
                    avgFps: Number((1000 / avgMs).toFixed(1)),
                    qualityTier: window.__guanglvEngine.renderPipeline.getQualityTier(),
                    horizontalOverflow: overflow,
                  });
                }
              }
              requestAnimationFrame(tick);
            })"""
        )
        m_page.screenshot(path=str(SHOT_DIR / "m6_mobile_390x844.png"))
        report["mobile390x844"] = m_fps
        print(f"[Mobile 390x844] {m_fps}")
        m_ctx.close()
        browser.close()

    report["errors"] = {
        "consoleErrorsCount": len(console_errors),
        "pageErrorsCount": len(page_errors),
        "http4xx5xxCount": len(failed_requests),
        "consoleErrors": console_errors[:20],
        "pageErrors": page_errors[:20],
        "failedRequests": failed_requests[:20],
    }

    generate_blind_eval_kit()
    (OUT_DIR / "m6_integration_report.json").write_text(
        json.dumps(report, ensure_ascii=False, indent=2), encoding="utf-8"
    )
    print(f"\n[DONE] Saved full report to {OUT_DIR / 'm6_integration_report.json'}")
    print(
        f"[Errors] console={len(console_errors)}, page={len(page_errors)}, http4xx5xx={len(failed_requests)}"
    )


if __name__ == "__main__":
    main()
