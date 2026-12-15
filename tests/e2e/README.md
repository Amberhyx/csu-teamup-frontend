# 麓伴浏览器回归

Playwright 启动前端生产预览，逐例启动 Go 测试二进制。测试要求两个仓库位于同一父目录，或由 `TEAMUP_BACKEND_DIR` 指向对应后端目录。请使用支持项目版本的 Node.js、Go、Chrome 或 Chromium，以及独立的本地 PostgreSQL 与 Redis。测试只接受回环地址，数据库角色需要在这台测试实例上创建和删除临时数据库的权限。

## 运行方法

在前端目录执行以下命令，连接信息用本机测试实例的值替换。已安装 Chromium 时也可以把 `TEAMUP_CHROME` 设置为浏览器可执行文件的绝对路径。

```powershell
npm ci
npx playwright install chromium
npm run build
$env:TEAMUP_E2E_POSTGRES = 'postgresql://test_user:test_password@127.0.0.1:5432/postgres?sslmode=disable'
$env:TEAMUP_E2E_REDIS = 'redis://127.0.0.1:6379/15'
npm run test:e2e -- 02-applications
npm run test:e2e -- --repeat-each=2
```

默认预览端口为 25931，API 端口为 28910。需调整时设置 `TEAMUP_E2E_PORT` 和 `TEAMUP_E2E_API_PORT`。默认结果目录为 `test-results`，可用 `TEAMUP_E2E_OUTPUT` 指向独立测试目录。该目录仅用于本次 Playwright 输出，每次执行会自动重建。

每次用例由夹具创建随机名称的 `teamup_e2e_` 数据库并执行实际迁移。Redis 读写带有相同随机前缀。文件和邮件只保存在测试进程内。浏览器与 API 关闭后，夹具删除当次创建的数据库和缓存键。失败时保留本地截图和跟踪文件。跟踪文件含测试账号的登录请求和响应，勿公开发布。
