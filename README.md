<img src="public/brand/lumate.svg" width="72" height="72" alt="" />

# 麓伴 · 校园组队平台前端

麓伴（LuMate）帮助同学发起校园招募，找到一起参赛、运动或自习的队友。标志中的两座山峰也代表并肩同行的两位同学。

[矢量标志](public/brand/lumate.svg) · [透明 PNG](docs/brand/lumate.png) · [中文组合标志](docs/brand/lumate-wordmark.png) · [主屏幕图标](public/brand/apple-touch-icon.png)

React、TypeScript、Vite 和 React Router。学生端遵循后端 `design` 中的移动 H5 设计，管理端按 PRD 提供桌面运营工作台。

## 本地运行

需要 Node.js 22.12 或以上版本。先按后端 README 启动 Go 服务及其依赖，再运行：

```sh
npm ci
npm run dev
```

默认打开 Vite 提示的地址，`/` 进入学生端，`/admin` 进入运营后台。开发代理默认将 `/api/v1` 和 `/admin/api/v1` 请求转发到 `http://127.0.0.1:8080`。后端使用其他地址时，可在项目的 `.env.local` 配置 `TEAMUP_BACKEND=http://127.0.0.1:8081`。

后台账号由后端初始化，初始账号首次登录须修改密码。管理员需拥有对应业务角色。首次联调通常需要先在后台维护城市、学校和校区，学生使用邮箱验证码注册并设置用户名和密码，之后使用用户名或邮箱加密码登录；登录后可在账号设置中绑定手机号。存量邮箱账号可在注册页用原邮箱验证后补设用户名和密码，再提交并审核校园认证。

## 登录会话

配套 Go 服务需支持 [Cookie 会话补丁](patches/refresh-cookie.patch)。在前端项目根目录运行以下命令后重启后端。如果已有相同改动，请跳过。

```sh
git -C ~/GolandProjects/csu-teamup apply "$PWD/patches/refresh-cookie.patch"
```

浏览器使用 `X-Session-Mode: cookie` 请求登录、注册和刷新。Go 服务通过 `Set-Cookie` 写入或轮换 HttpOnly、Secure、SameSite=Lax 的刷新凭证，学生端和管理端使用独立的名称与路径。页面启动时向当前端的 `/auth/refresh` 发送空 JSON 对象，Access Token 仅保存在内存。退出登录时服务端撤销会话并清除 Cookie。旧版浏览器存储的令牌将被移除，升级后需重新登录。

开发时使用 localhost 代理。生产环境使用 HTTPS，建议同源部署。若使用同站跨源 API，后端 origins 需明确允许前端源，并允许凭证和上述请求头。

## 源码结构

从 [main.tsx](src/main.tsx) 进入应用。新增页面时，先在对应业务目录实现，再到学生端或管理端注册路由。

| 目录 | 职责 |
| --- | --- |
| [app](src/app) | 根路由、学生端布局与导航，按需加载管理端 |
| [features](src/features) | 按业务组织页面、组件、Hooks 和数据逻辑 |
| [shared](src/shared) | 请求客户端、通用 Hooks、数据模型、导航工具和复用 UI |
| [styles](src/styles) | 学生端及公共样式，由 index.css 统一控制加载顺序 |

学生端分为发现（discover）、招募详情与队伍管理（recruitment）、发布（publish）、账号（account）、个人中心（personal）、意见反馈（feedback）和私聊（chat）。管理端的路由、页面和独立样式放在 [admin](src/features/admin)。

仅在单个业务内使用的代码就近放置。跨业务复用且不依赖具体页面的组件放入 [shared/ui](src/shared/ui)。保持 shared 不引用 features 或 app。提交前运行 `npm test`、`npm run lint` 和 `npm run build`。

## 发现页定位

通过 HTTPS 部署学生端，并使用支持 `preferred_city_id` 的后端。将业务覆盖城市的 WGS84 行政区边界放入 `public/city-boundaries.json`。文件是城市对象数组，每项包含 `name`、`bounds: [西, 南, 东, 北]` 和 `polygons`。每个多边形包含一个外环和零个或多个内环，每个环由 `[经度, 纬度]` 坐标组成。`name` 应与后端城市字典一致，可省略末尾的「市」。

首次打开发现页立即加载可见招募。默认范围下，如果有可用的城市边界文件，浏览器会在后台请求定位并在本机匹配城市，组队接口只收到匹配的城市 ID。定位失败或缺少边界文件时仍可搜索和手动选择地区。滚动阅读或应用筛选后，本次定位结果不会重新排列列表。

## 意见反馈

从首页「反馈」或「我的 → 帮助与反馈」打开提交窗口。游客登录后会回到原页面继续反馈，无需校园认证。每条可填写最多 1000 字，上传最多 3 张 JPG 或 PNG 图片，每张不超过 10 MB。文字和图片任选一种，也可以一起发送。

后台「工作概览」显示待处理数量。「用户反馈」页（`/admin/feedback`）默认显示待处理记录，可按状态筛选。两个页面在前台时每 30 秒更新一次。系统管理员和内容管理员可以查看图片、回复并结案。用户可从消息通知或「我的反馈」（`/me/feedback`）查看处理结果。需要后端完成第 4 版数据库迁移。

## 私聊与消息缓存

招募详情页对已登录的非发起人显示「私聊发起人」，点击后创建或复用与发起人的会话并进入聊天页。消息页新增「通知 / 私聊」切换：私聊列表显示对方昵称、招募标题、最后一条消息和未读数，底部导航的角标同时统计站内通知和私聊未读消息。

聊天数据分为三层：

- PostgreSQL 是唯一可信数据源；发送成功后才作为服务端消息展示。
- IndexedDB（Dexie.js，数据库名 `teamup-chat`）保存会话列表、最近消息和发件箱；刷新页面或短暂离线后仍能先显示缓存。
- 内存 `Map` 缓存最近打开的会话，切换页面后再次进入可立即渲染；最多保留 6 个会话。

发送消息会先在本地生成乐观消息并生成 `client_id`，写入 IndexedDB 发件箱后再请求后端；网络失败保留发件箱，点击「发送失败，重试」会用同一个 `client_id` 原样重发，后端保证幂等。打开聊天页、发送前后和每 5 秒会用 `after_id` 做一次增量同步；会话列表每 15 秒、未读数每 30 秒兜底刷新。

实时推送使用一次性 ticket：前端先请求 `/api/v1/chat/ws-ticket`，再连接 `/api/v1/chat/ws?ticket=...`。开发环境的 Vite 代理已开启 `ws: true`，WebSocket 和普通 API 一样经 `/api/v1` 转发。生产环境若前后端同源反代则无需额外配置；若使用独立 API 域名，设置 `VITE_API_BASE_URL` 并在后端 `origins` 中加入实际前端源。WebSocket 断开后指数退避重连，消息始终可以通过 REST 的 `after_id` 补齐。退出登录会停止连接并清空 IndexedDB 与内存缓存。

聊天页面、数据同步和连接管理位于 [src/features/chat](src/features/chat)。

## 时间与时区

招募的开始/结束时间和招募截止时间在日历中统一按 `Asia/Shanghai`（UTC+8）展示和录入；提交时转换为带 `+08:00` 的 RFC3339。后端返回的时间可能带 `Z`，也可能带服务器本地时区（例如 `+08:00`），前端都按绝对时刻解析后再按 `Asia/Shanghai` 格式化，不会因为服务器时区不同而出现二次偏移。

## 检查与部署

```sh
npm test
npm run lint
npm run build
npm run preview
```

部署 `dist/` 时，优先同源反代两组 API 路径到 Go 服务，将其他前端路由回退至 `index.html`。若使用独立 API 域名，在构建前配置 `VITE_API_BASE_URL` 并在后端允许实际前端源。该变量会公开到浏览器，只填写 API 地址。

学生与管理员使用独立的浏览器会话，刷新令牌按后端要求轮换。草稿由服务器保存，证件、活动附件及联系二维码通过受控接口读取。对外使用真实账户前，确认邮箱 SMTP 服务、短信服务、私有对象存储及产品正式隐私说明。

## 联调情况

使用本机运行的 Go 服务、临时 PostgreSQL 与 Redis 和模拟短信网关及私有存储完成浏览器联调，覆盖校园认证和带水印的审核材料、草稿和招募发布、申请及直接加入、消息未读与待处理、负责人转让、举报处理和会话刷新。真实邮箱、短信、存储服务及手机真机需在部署环境确认。

管理端招募详情已接入受控图片读取，现有后端招募详情未返回附件 ID，后台的招募图片巡检仍需补齐该字段。审计接口支持按操作人、对象和动作查询，时间范围查询需要后端增加筛选参数。
