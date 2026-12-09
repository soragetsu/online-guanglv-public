# 《网上广旅》本地托管 BGM 音频资产说明

本目录存放主世界自适应背景音乐（BGM），支持**零代码替换**为决赛正式版权音频。

## 当前内置免版税曲目（CC0 1.0 Public Domain）

| 文件名 | 风格与用途 | 时长 | 体积 | 来源与许可 |
| :--- | :--- | :---: | :---: | :--- |
| `bgm-qinglv-stroll.mp3` | 清新木琴/弦乐轻快文旅漫游（默认主曲） | 01:37 | 1.12 MB | OpenGameArt `TownTheme` (CC0 1.0) |
| `bgm-nanning-breeze.mp3` | 明快活力都市骑行/驾车氛围（备选切换） | 00:53 | 0.81 MB | OpenGameArt `Happy Town` (CC0 1.0) |

## 零代码替换决赛正式版权曲目方法

1. 准备两首 MP3 格式版权配乐（建议单曲 `≤ 1.2 MB`，采样率 `44100 Hz`，立体声 `96–128 kbps`，已做响度均衡 `-16 LUFS`）；
2. 直接覆盖同名文件：
   - 主世界漫游曲 → `apps/web-client/public/assets/audio/bgm-qinglv-stroll.mp3`
   - 活力巡游曲 → `apps/web-client/public/assets/audio/bgm-nanning-breeze.mp3`
3. 无需修改任何 TypeScript/React 代码，重新执行 `pnpm build` 与 `pnpm deploy` 即可生效。
