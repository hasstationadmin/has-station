# HAS-Station iPhone app

has-station.com 的原生 iPhone app（SwiftUI，不是网页套壳）。它用网站现有的服务器和账号，数据和网站完全同步。
和 MUFC app 是两个独立的 app：代码在这个私有仓库，不要放进 MUFC 的公开仓库。

| 项目 | 值 |
| --- | --- |
| Bundle ID | `com.has-station.app` |
| Apple Team ID | `5WY9HNTV8L` |
| 最低系统 | iOS 16，仅 iPhone，竖屏 |
| 代码 | `mobile/ios/HasStation/` |
| 自动点击测试 | `mobile/ios/HasStationUITests/`：在模拟器里真的点一次（Modify Flights 点日期、Jet Bridge 的 YES / NO 不用往下拉），每次改 app 都会跑 |
| 打包 | `.github/workflows/ios-app.yml`（GitHub 的云端 Mac） |

## 没有 Mac / Xcode 怎么做

全部在云端完成，电脑上什么都不用装：

1. 改代码后开 PR，GitHub 的云端 Mac 自动编译，并在模拟器里用假数据截图。
2. 要装到手机时，在 GitHub → Actions → **iOS app (HAS-Station)** → **Run workflow**，填版本号。云端会签名并上传到 TestFlight。
3. 手机装 Apple 的 TestFlight app，几分钟后就能更新。

### 只需要做一次的准备

- [x] Apple Developer 建好 Bundle ID
- [x] Bundle ID 勾上 **Associated Domains**（Face ID 登录）和 **Push Notifications**（手机推送）
- [x] GitHub → Settings → Secrets → Actions 加 4 个 secret：`APPLE_TEAM_ID`、`APP_STORE_CONNECT_KEY_ID`、`APP_STORE_CONNECT_ISSUER_ID`、`APP_STORE_CONNECT_KEY_P8`
- [ ] App Store Connect → Apps → **+** → New App，选 `com.has-station.app`（没有这一步，上传会失败）
- [x] 网站上线 `/.well-known/apple-app-site-association`（2026-12-23，代码在 `server/station.js`）
- [x] 推送密钥：Apple Developer → Keys 建一把勾了 **Apple Push Notifications service (APNs)** 的 key（Sandbox & Production），文件原名 `AuthKey_<Key ID>.p8` 放到服务器 `/etc/has-station/`（权限 640 root:ubuntu），不用重启。它和 App Store Connect 的 .p8 不是同一种。不要提交到仓库

仓库是私有的，云端 Mac 会消耗 GitHub Actions 的分钟数，所以改动攒在一起再编译。

## 哪些已经原生，哪些不是

更新：2026-12-23。范围由 LAKE 决定：网站现有功能都做成原生；**包括 Report（2026-12-23 起从第二阶段提前）；不包括 Finance / FIN（2026-12-24 去掉）**。

“已原生”指画面和操作都用 SwiftUI 写好了，app 里没有任何内嵌网页。**所有页面都还没有在真机上用真账号试过。**编译一栏：✅ 云端 Mac 编译通过；⏳ 写好了，等云端编译。每次编译后更新这张表。

### ✅ 已原生

| 模块 | 已经原生的功能 | 编译 |
| --- | --- | --- |
| 登录 | Face ID、密码、邮箱验证码、首次设置 Face ID、选主账号 | ✅ |
| 登录求助 | Can't sign in、设置和重设密码、新员工首次设置（setup code）、验证邮箱、重设 Passkey、Privacy Notice | ✅ |
| Home | 问候、快捷入口、切换账号 | ✅ |
| 身份预览 | 以其他职位或员工的身份看 app（只读，仅系统管理员） | ✅ |
| Jet Bridge | Gate、L1–L3、检查题、NO 拍照说明、移动、停靠、签名、PDF、多人实时同步、未完成自动继续 | ✅ |
| Home | Jet Bridge，下面一行 Request、Config、Emergency contact。完成率和日历在 PBB Dashboard 里 | ✅ |
| Emergency contact | 在 Home 里（和 Request、Config 排成一行），只给 Lead 及以上：紧急联系人、一键拨号（不显示号码）、编辑、PDF | ✅ |
| Workspace | 分 5 组：Report（DA、WWH、Recharge、Hours statistics）、Admin（Request、People & Access、Admin）、Employee、QA（Flight Schedule、PBB）、PBB（Config、Dashboard）。没有权限的不显示。Safety checklist 已去掉（LAKE，2026-12-25） | ✅ |
| Profile | 底部标签，也可以从每页右上角头像进入；个人资料、直接修改头像（拍照、选照片、移动和缩放、删除）、直接修改密码（先核对现在的密码，改完重新登录）、PBB 证件有效期、联系客服（打开 WhatsApp）、退出 | ✅ |
| Request | New Access 申请（员工已有账号时直接加第 2、第 3 account）、手动创建或关联账号后自动批准、Account Recovery、To review / Mine / Approved / All、审批、退回、转交 | ✅ |
| 通知 | 铃铛消息列表、已读、iPhone 推送 | ✅ 推送已在真机上试过；登录后询问是否开启，选 Not Now 后 7 天内不再问；Jet Bridge 漏签会推送（30 分钟和 2 小时提醒本人，没人做的一半 1 小时后通知 Supervisor） |
| 新版本提示 | 打开 app 时读网站的 `app-version.json`；版本比它旧就提示更新，文字跟手机语言。每次上传新版后要改这个文件里的 build 号 | ✅ |
| Organization | 组织架构查看、搜索；一条连线从上到下，每个人都显示，不是主账户的标 2nd Acc 或 3rd Acc | ✅ |
| Config | Jet Bridge 页右上方的按钮（旁边是 Dashboard），Workspace 里也有。Employees：PBB ID 和有效期；Flight Config：航班设置；Modify Flights 月历：取消、新增某一天的航班，改当天机型 | ✅ |
| PBB Dashboard | 日期范围选择、圆环动画、OPS 自己的页面（OPS 的 Business Manager 和 Supervisor）、每个航班的完成情况、每日明细、各 account 明细、完成率、记录、PDF、按天修改航班、页面权限设置 | ✅ |
| Employee | 员工列表、资料、PBB 设置和账号修改 | ✅ |
| QA | 日期范围选择、圆环动画、OPS 框、OPS duties 设置（只有 LAKE；分工存在服务器，app 不写死）、PBB coverage、按天修改航班、Flight Schedule、更新航班、Accounts shown in QA、页面权限设置 | ✅ |
| People & Access | 员工和 account 列表、按 station / account / 登录状态筛选、改资料和汇报线、第二第三账号的汇报线、分配 station 和 account、PBB 设置、PBB history、Permission、重设密码和 Passkey、合并或删除员工、填补空缺职位、在汇报线中插入或移除一级、新增或删除 account | ✅ |
| Admin | 只有系统管理员看得到：登录记录、登录问题处理（重发欢迎邮件、重设密码、重设 Passkey）、创建账号、待分配账号、定时提醒 | ✅ |
| Admin 权限 | Permission：按员工或按职位设置，含修改记录 | ✅ |
| Admin 其他 | Single Login、Re-Create、导出 Excel、创建记录和统计、通知开关规则 | ✅ |
| 账号安全 | Passkeys 管理、发送修改密码的邮件（直接改密码在 Profile） | ✅ |
| Report：Week & Month | 照网页重做（2026-12-25）：DA（每天一张卡片，里面是表格）、WWH（每周表格、Comments、说明；Month notes 已去掉）都可以直接点格子输入，公式即时计算，1 秒后自动保存，可以撤销、设粗体、颜色和对齐；Rechargeable Hours（日期列表或整月表格、Daily Log 工时表、打印 PDF）；工时统计图表 | ✅ |
| Report：General | Terrific Ten：名单、搜索员工、加减行、清空 | 已做好，先不显示（LAKE，2026-12-24） |
| Report：Safety 和 HR | Incident Investigation、COS、PAF（含公司政策选择）、Record of Discussion，下载 Word | 已做好，先不显示（LAKE，2026-12-24） |

全部页面已编译通过，新风格（登录页、背景、卡片、按钮）在 TestFlight 1.0.0 (56) 里（2026-12-24）。

### ❌ 还不是原生

没有了。Expense 不在网站的 Report 菜单里，所以没有做。

邮件里的链接（设置密码、验证邮箱、重设 Passkey）会直接用 app 打开：网站的 `/.well-known/apple-app-site-association` 已加上 `applinks`（2026-12-23 上线，代码在 `server/station.js`）。没装 app 的人照旧打开网页。还没有在真机上试过。

### 🚫 不做

- Finance / FIN（Daily Flight Activity、Finance 退回修改的提示、权限设置里的 Finance 一栏）：LAKE 决定不放进 app（2026-12-24）。网站不变。
- Briefing、Read & Sign、Schedule、Attendance、旧 Finance：在 has-station.com 上已经停用（见 `server/retired-modules.js` 和 `server/station.js`）。
- Uniform、Incident、Expense、Terrific Ten 申请：has-station.com 现在没有开放。
- 网页操作教程（guided tour）：只适合网页大屏幕，app 里没有。Report 表格一次只能选一个格子，不能像电脑上那样拖选一大块。

## 代码在哪

| 文件 | 作用 |
| --- | --- |
| `HASApp.swift` | 入口和底部的 5 个页面（Home、Organization、Jet Bridge、Workspace、Profile），每页右上角的头像 |
| `Style.swift` | 全 app 的风格：波浪背景（`PageWaves`）、白色卡片、深蓝金边按钮 |
| `Platinum.swift` | Jet Bridge 首页的 A1 Platinum 玻璃样式，照 LAKE 的 SVG 素材包原生画；背景图是 `PlatinumPage` |
| `GlassTabBar.swift` | 底部的玻璃按钮条和 5 个页面的切换。不用系统的 TabView：真机上 Workspace 会变成空白 |
| `API.swift` | 所有网络请求、登录令牌（存在 Keychain） |
| `Session.swift` / `FaceKey.swift`（这台 iPhone 的登录钥匙，直接扫脸）/ `KeyReply.swift` / `Passkey.swift`（别的设备上的 passkey）/ `LoginView.swift` | 登录、自动退出、账号切换 |
| `HomeView.swift` `WorkspaceView.swift`（左边图标栏、分组模块、打开后的路径栏） `EPNView.swift` `RequestView.swift` `NotificationsView.swift` `Push.swift` `OrganizationView.swift` `EmployeeView.swift` `PeopleAccessView.swift` `PeriodPicker.swift`（日期范围和图表动画） `FlightConfigView.swift` `DayFlights.swift`（按天修改航班） `OpsDuties.swift` `CoverageView.swift`（PBB Dashboard 和 QA） `CoverageCalendar.swift`（一个 account 的圆环月历，Arrival / Departure 切换）`SecurityView.swift` `AdminView.swift` `AdminTools.swift`（Single Login 和统计）`PermissionView.swift` `PreviewView.swift` `SignInHelpView.swift` `ProfileView.swift` | 各页面 |
| `SheetPages.swift`（DA、WWH）`SheetGrid.swift`（表格格子和输入栏）`ReportView.swift`（Terrific Ten 和共用部分）`RechargeView.swift` `WordFormView.swift` `ReportStatisticsView.swift` | Report 的画面 |
| `ReportStore.swift` / `ReportLogic.swift` / `SheetMath.swift` | Report 的读取、自动保存、实时同步和规则；公式直接用网站的 `has-report-math.js` 计算 |
| `PBBEmployees.swift` | Config 里的 Employees |
| `PBBLogic.swift` | Jet Bridge 的全部规则，对应网站 `has-pbb-client.js` |
| `PermissionLogic.swift` / `SiteLink.swift` | 权限设置的规则；邮件链接和 Privacy Notice 的读取 |
| `PBBStore.swift` / `PBBViews.swift` | Jet Bridge 的保存、实时同步和画面 |
| `Demo.swift` / `DemoReports.swift` | 只在 Debug 版里：截图用的假数据 |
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
