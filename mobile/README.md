# HAS-Station iPhone app

has-station.com 的原生 iPhone app（SwiftUI，不是网页套壳）。它用网站现有的服务器和账号，数据和网站完全同步。
和 MUFC app 是两个独立的 app：代码在这个私有仓库，不要放进 MUFC 的公开仓库。

| 项目 | 值 |
| --- | --- |
| Bundle ID | `com.has-station.app` |
| Apple Team ID | `5WY9HNTV8L` |
| 最低系统 | iOS 16，仅 iPhone，竖屏 |
| 代码 | `mobile/ios/HasStation/` |
| 打包 | `.github/workflows/ios-app.yml`（GitHub 的云端 Mac） |

## 没有 Mac / Xcode 怎么做

全部在云端完成，电脑上什么都不用装：

1. 改代码后开 PR，GitHub 的云端 Mac 自动编译，并在模拟器里用假数据截图。
2. 要装到手机时，在 GitHub → Actions → **iOS app (HAS-Station)** → **Run workflow**，填版本号。云端会签名并上传到 TestFlight。
3. 手机装 Apple 的 TestFlight app，几分钟后就能更新。

### 只需要做一次的准备

- [x] Apple Developer 建好 Bundle ID
- [ ] Bundle ID 勾上 **Associated Domains**（Face ID 登录）和 **Push Notifications**（以后做推送）
- [x] GitHub → Settings → Secrets → Actions 加 4 个 secret：`APPLE_TEAM_ID`、`APP_STORE_CONNECT_KEY_ID`、`APP_STORE_CONNECT_ISSUER_ID`、`APP_STORE_CONNECT_KEY_P8`
- [ ] App Store Connect → Apps → **+** → New App，选 `com.has-station.app`（没有这一步，上传会失败）
- [x] 网站上线 `/.well-known/apple-app-site-association`（2026-12-23，代码在 `server/station.js`）
- [ ] 推送密钥：Apple Developer → Keys 建一把勾了 **Apple Push Notifications service (APNs)** 的 key（Sandbox & Production），文件原名 `AuthKey_<Key ID>.p8` 放到服务器 `/etc/has-station/`（权限 640 root:ubuntu），不用重启。它和 App Store Connect 的 .p8 不是同一种。不要提交到仓库

仓库是私有的，云端 Mac 会消耗 GitHub Actions 的分钟数，所以改动攒在一起再编译。

## 要做什么

范围由 LAKE 在 2026-12-23 决定：把网站现有功能都做成原生；**Report 放第二阶段；FIN 暂停（standby）**。

### 第一阶段

| 模块 | 内容 | 状态 |
| --- | --- | --- |
| 登录 | Face ID、密码、邮箱验证码、首次设置 Face ID、选主账号 | 代码已写，待编译 |
| Home | 问候、快捷入口、切换账号 | 代码已写，待编译 |
| Jet Bridge | Gate、L1–L3、检查题、NO 拍照说明、移动、停靠、签名、PDF、多人实时同步、未完成自动继续 | 代码已写，待编译 |
| EPN | 紧急联系人、一键拨号、编辑、PDF | 代码已写，待编译 |
| Checklist | Emergency / Bomb Threat / Incident 文件预览和分享 | 代码已写，待编译 |
| Profile | 个人资料、头像、PBB 证件有效期、退出 | 代码已写，待编译 |
| Request | New Access 申请、Account Recovery、To review / Mine / Approved / All、审批、退回、转交（has-station.com 现在只开放这两种；Uniform、Incident、Expense、Terrific Ten 没有开放，所以不做） | 代码已写，待编译；审批时创建账号要等 Admin 做完 |
| 通知 | 铃铛消息列表、已读；iPhone 推送（服务器 `apnsTransport.js` 直接发给 Apple，app 里是 `Push.swift`） | 代码已写，待编译；推送还差服务器上的 APNs 密钥 |
| Organization | 组织架构查看、搜索 | 代码已写，待编译 |
| Jet Bridge 管理 | Flight Configuration、PBB Dashboard | 代码已写，待编译 |
| Employee | 员工列表、资料、PBB 设置和账号修改 | 代码已写，待编译 |
| QA | PBB coverage、Flight Schedule（只看） | 代码已写，待编译；“Accounts shown in QA” 设置和更新航班按钮未做 |
| Admin | 账号列表、登录问题处理（重发欢迎邮件、重设密码、重设 Passkey）、创建账号、待分配账号、定时提醒 | 代码已写，待编译；Permission、Single Login、Re-Create、导出 Excel、操作记录、通知开关规则未做 |
| 账号安全 | Passkeys 管理、发邮件修改密码 | 代码已写，待编译 |

顺序：先把已写好的 6 块编译、上 TestFlight 试用，再按上表从上到下做。

### 第二阶段：Report

网站 Report 菜单下的 Week & Month、General、Safety、HR。

### 暂停：FIN

Daily Flight Activity（FIN 页）。等 LAKE 通知再做。

### 不做

Briefing、Read & Sign、Schedule、Attendance、旧 Finance：这些页面在 has-station.com 上已经停用（见 `server/retired-modules.js` 和 `server/station.js`）。

## 代码在哪

| 文件 | 作用 |
| --- | --- |
| `HASApp.swift` | 入口和底部标签 |
| `API.swift` | 所有网络请求、登录令牌（存在 Keychain） |
| `Session.swift` / `Passkey.swift` / `LoginView.swift` | 登录、自动退出、账号切换 |
| `HomeView.swift`（含 Workspace）`EPNView.swift` `ChecklistView.swift` `RequestView.swift` `NotificationsView.swift` `Push.swift` `OrganizationView.swift` `EmployeeView.swift` `FlightConfigView.swift` `CoverageView.swift`（PBB Dashboard 和 QA）`SecurityView.swift` `AdminView.swift` `ProfileView.swift` | 各页面 |
| `PBBLogic.swift` | Jet Bridge 的全部规则，对应网站 `has-pbb-client.js` |
| `PBBStore.swift` / `PBBViews.swift` | Jet Bridge 的保存、实时同步和画面 |
| `Demo.swift` | 只在 Debug 版里：截图用的假数据 |
| `scripts/copy-site-files.sh` | 编译时把网站的图片、字体和检查题复制进 app |

新增 `.swift` 文件直接放进 `HasStation/`，不用改 Xcode 工程文件。

## 注意

- **改网站的 Jet Bridge 规则时，`PBBLogic.swift` 也要跟着改。** 检查题的文字不用改 app，app 会自动读网站最新的 `has-pbb-data.js`。
- GitHub main 是服务器的备份，备份脚本会删掉服务器上没有的文件。`scripts/backup-server.ps1` 已改成跳过 `mobile/` 和 `.github/`；这个新脚本要同时放到服务器和 `C:\HAS-STATION\scripts`，否则下次备份会把 app 代码从 main 删掉。
- 密钥（`.p8`）只放 GitHub Secrets，不要提交到仓库或发到聊天里。
- 正式上架前见下面的“发布风险”。

## 发布风险（2026-12-23 检查）

- **员工专用 app 不适合公开上架。** 先用 TestFlight；正式发布申请 Unlisted App（只有拿到链接的人能装，仍要审核）。
- 审核要准备：测试账号（不能是真员工的权限）、隐私政策链接（`/privacy`，要先补上“照片”：头像和 PBB 问题照片）、App Privacy 问卷。
- Hallmark 的 logo 和名字：Apple 可能要求证明有权使用。
- app 不含任何员工姓名、电话或密钥；数据都在登录后从服务器读取。
- 上线前必须用真账号在真机上走一遍：登录、Jet Bridge 司机和 Spotter 各一次、签名后的 PDF。
