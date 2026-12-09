# 《网上广旅》v0.6 M4 电影级 6 层车载声景与空间环境音效验收档案

> **分支 / 工作树**：`.worktrees/wt-audio` (`feat/audio-soundscape`)
> **取证环境**：Windows / Chromium Headless WebAudio `48000 Hz` / `AudioWorklet = ready` / `1920×1080`
> **预览入口**：`http://127.0.0.1:5204/?skipOnboarding=1`（戴耳机按 `[F]` 依次试驾 5 款车型 + 鸣笛 `H` + `Shift` Boost + `Space` 急刹/漂移 + 穿过骑楼/邕江/跨世界隧道体验完整 6 层声景）

---

## 一、M0 基线 vs M4 新版核心声学对比（6 秒同激励标准化实测）

| 车型 | M0 响度 (LUFS) | **M4 响度 (LUFS)** | M4 峰值 (dBFS) | 削波采样数 | M0 主频峰 (Hz) | **M4 主频峰 (Hz)** | **M4 频谱质心 (Hz)** | 低/中/高频能量比 (`20-180` / `180-1k` / `1k-8k`) |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| `escooter` 小电驴 | -28.79 | **-14.60** | -6.45 | **0** | 632.8 | **351.6** | **799.0** | `2.6% / 62.4% / 35.0%` |
| `convertible` 敞篷跑车 | -29.16 | **-14.30** | -4.73 | **0** | 140.6 | **304.7** | **1318.9** | `2.1% / 75.6% / 22.3%` |
| `suv` 越野 SUV | -29.77 | **-14.77** | -5.08 | **0** | 93.8（三车重合） | **70.3** | **201.4** | `50.3% / 48.4% / 1.3%` |
| `taxi` 街头出租车 | -29.91 | **-15.17** | -3.85 | **0** | 93.8（三车重合） | **140.6** | **336.4** | `38.8% / 57.1% / 4.1%` |
| `bus` 文旅接驳车 | -30.77 | **-14.10** | -6.58 | **0** | 93.8（三车重合） | **93.8** | **127.6** | `92.5% / 6.9% / 0.6%` |

### 关键突破结论
1. **彻底根治 M0 三车声纹死锁 `93.8 Hz`**：5 款车型频谱质心形成清晰无重叠阶梯——**接驳大巴 `127.6 Hz` < 越野 SUV `201.4 Hz` < 出租车 `336.4 Hz` < 小电驴 `799.0 Hz` < 敞篷跑车 `1318.9 Hz`**；
2. **响度 100% 精准达标**：5 车 6 秒标准测试（`-14.10 ~ -15.17 LUFS`）与 5 车 10 秒盲听测试（`-14.72 ~ -15.88 LUFS`）**全部落入 `-14 ~ -16 LUFS` 黄金标准区间**，峰值 `-3.56 ~ -6.58 dBFS`，**0 削波、0 爆音**；
3. **运行引擎与性能**：实测 `AudioWorkletNode`（内联 Blob URL 加载，0 外部音频文件新增、0 网络 404）稳定就绪，并保留纯 Web Audio 节点自动降级链路；180 帧实测 **`avg 60.2 FPS`**、0 PageError、0 AudioContext 报错、0 资产 404。

---

## 二、5 段 10 秒盲听实录素材清单（供盲听辨车核验）

每段 10 秒素材均完整包含：**点火启动（起动机马达 / 电驴开机音）→ 多档加速换挡 → Boost / 路面切换 / 过减速带悬挂闷响 → 漂移急刹 / 跑车回火与 BOV / 大巴气刹放气“嘶——” → 各车专属双音喇叭**：

| 盲听样本文件 | 时长 | 体积 | 集成响度 (LUFS) | 峰值 (dBFS) | 削波 | 听觉辨识核心指纹 |
| :--- | :---: | :---: | :---: | :---: | :---: | :--- |
| `audio/blind_escooter_10s.wav` | 10.58s | 992 KB | **-14.78** | -3.84 | 0 | 柔和三音电子开机 + 细腻 PWM 逆变器边带 + 轮毂沙沙声 + 脆响“滴滴” |
| `audio/blind_convertible_10s.wav` | 10.58s | 992 KB | **-15.18** | -4.57 | 0 | 急促点火轰鸣 + 6 速高转 V6 换挡跌落 + 排气回火“啪啪” + 涡轮啸叫 & BOV“呲” + 漂移胎叫 |
| `audio/blind_suv_10s.wav` | 10.58s | 992 KB | **-15.23** | -4.52 | 0 | 浑厚 60–180 Hz 胸腔共振 + 宽带进气咆哮 + 砂石路颗粒胎噪 + 悬挂“咚咚” |
| `audio/blind_taxi_10s.wav` | 10.54s | 988 KB | **-15.88** | -3.56 | 0 | 轻快顺滑四缸机舱声 + 温润中频换挡 + 清亮双音蜗牛喇叭 |
| `audio/blind_bus_10s.wav` | 10.54s | 988 KB | **-14.72** | -3.76 | 0 | 沉稳柴油起动 + 极低转重型柴油节拍敲缸 + 停稳高压气刹“嘶——” + 双管低沉气喇叭 |

---

## 三、子系统与音频文件体积统计

- **新增运行时外部音频资产体积**：**`0 KB`**（100% Web Audio `AudioWorklet` + 程序化脉冲响应 IR + 实时 Foley 合成；既有 BGM 保持原 2 首 CC0 MP3 共 `1.92 MB`，0 版权风险）；
- **空间分区环境音实测**：骑楼街区 `qilouProximity = 1.0`（市井人声 + 周期性老友粉炒锅“滋啦”）、邕江岸 `riverProximity = 1.0`（双层水浪 + 远方游船低鸣汽笛）；
- **隧道早期反射混响 & BGM 频段闪避实测**：进入跨世界隧道 `inTunnel = true` 自动切入 1.05s 立体声金属/混凝土早期反射 `ConvolverNode`；高负载加速时 BGM 190 Hz 低中频自动闪避 **`-6.63 dB`**，主总线 `DynamicsCompressorNode` 动态护航压限。

---

## 四、公共入口最小改动点（供 M6 联调参考）

- **音频专属领地（零冲突）**：
  - `packages/engine-core/src/vehicle-audio-worklet.ts`（新增）
  - `packages/engine-core/src/vehicle-audio.ts`（新增）
  - `packages/engine-core/src/audio-manager.ts`（重构）
  - `packages/engine-core/src/index.ts`（追加导出 `vehicle-audio`）
- **公共入口最小挂载**：
  - `packages/engine-core/src/engine.ts`：仅新增 `extractExtendedAudioTelemetry()` 兼容透传 M3 扩展遥测（`rpm / gearIndex / isDrifting / slipRatio / surfaceKind / shiftKick / suspensionCompression` 等，缺省时由 `VehicleAudioEngine` 自动物理推算）以及驾驶态非刹车速度骤降触发 `audio.playVehicleCollision()`。

---

## 五、图表与证据索引

- `audio/m0_vs_m4_fft_comparison.png` — M0 vs M4 五车型声谱图 & 平均功率谱对比大图
- `audio/m4_5vehicles_spectral_profile.png` — 5 车响度校准靶心（`-14 ~ -16 LUFS`）、频谱分离度与三频段能量分布图
- `audio/blind_<kind>_10s.wav` — 5 段 10 秒盲听 WAV 样本
- `audio/m4_<kind>_engine_6s.wav` — 5 段 6 秒同激励对比 WAV
- `audio_verify_report.json` — 完整自动化实测原始 JSON
