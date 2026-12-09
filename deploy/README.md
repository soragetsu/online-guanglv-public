# 《网上广旅》服务器部署与本地更新同步指南

## 1. 一键同步本地最新代码到测试服务器

每次本地修改并测试完毕后，在仓库根目录直接运行：

```powershell
# 标准发布（含 typecheck + build + 原子上传切换 + 线上校验）
pnpm deploy

# 快速热同步（跳过 typecheck，直接 build + 同步，约 5 秒完成）
pnpm deploy:fast

# 若修改了 Nginx 配置，同步刷新服务端 Nginx：
powershell -ExecutionPolicy Bypass -File deploy/sync-server.ps1 -SyncNginx
```

## 2. 服务端目录布局（零停机原子发布 + 保留最近 5 个版本可秒级回滚）

- 站点根目录符号链接：`/srv/online-guanglv/current`
- 历史版本归档目录：`/srv/online-guanglv/releases/<timestamp>-<gitSha>/`
- Nginx 站点配置：`/etc/nginx/sites-available/online-guanglv`（见 [nginx-online-guanglv.conf](nginx-online-guanglv.conf)）
- 线上版本核验接口：`/deploy-meta.json` 与 `/healthz`

## 3. 安全约定

- 服务器 IP、登录用户与本机 SSH 私钥路径保存在 gitignored 文件 `deploy/.env.deploy.local` 中（参考 `deploy/.env.deploy.example`），绝不提交到 Git 仓库。
- 服务器原有 `/srv/dsh` 服务（`127.0.0.1:3082`、`127.0.0.1:3083`）完全隔离，不受本项目发布影响。
