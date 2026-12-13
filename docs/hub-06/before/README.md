# HUB-06 改前基线

2026-12-13，feat/hub-remake，95e3434 加 HUB-01～05 未提交成果。5310 构建 index-BUdI4NhW.js。备份在 D:/dh/备份/HUB06-20261213-95e3434，files.zip 包含相对工作树根目录的 336 个文件，已逐项核对 sha256.json。恢复时先在独立目录检出 HEAD.txt 所记基线，再解压覆盖。changes.patch 是已跟踪变更的另一份副本，无需重复应用。

用 python -X utf8 docs/hub-06/before/solo.py 在 5310 采样。复测请先复制脚本到同级 after 目录，避免覆盖原图。沿用 HUB-05 相机，所有机位统一晴天 15 时，单帧绘制次数不含阴影。RTX 4070 Ti，1920×1080 Ultra，出生静止 240 帧约 60 FPS，最长帧 16.8 ms。六机位 121、85、72、75、119、123，摊前 86、檐下 69。空间审计违规 0。静止采样无法代表步行流畅度。

[出生](spawn.jpg) · [檐下](arcade.jpg) · [摊前](stall.jpg) · [数据](solo.json)
