<p align="center">
  <img src="docs/screenshots/ic_launcher.png" width="96" height="96" alt="清账 · QingLedger" />
</p>

<h1 align="center">清账 · QingLedger</h1>

<p align="center">
  <strong>极简、温润、账单 100% 本地私密存储的安卓月度记账小软件</strong><br />
  ~75 KB 极速轻量化 APK · 零广告 · 3 秒内置算术记账 · 支持应用内一键升级
</p>

<p align="center">
  <img alt="Android 8.0+" src="https://img.shields.io/badge/Android-8.0%2B%20(API%2026--35)-0F8F66?style=flat-square" />
  <img alt="APK Size" src="https://img.shields.io/badge/APK%20Size-~75%20KB-132820?style=flat-square" />
  <img alt="Local Data" src="https://img.shields.io/badge/Data-100%25%20Local%20Storage-2D8A68?style=flat-square" />
  <img alt="License" src="https://img.shields.io/badge/License-MIT-625F57?style=flat-square" />
</p>

---

## 界面预览

<table>
  <tr>
    <td align="center"><img src="docs/screenshots/01-ledger-light.png" width="210" alt="明细首页浅色" /><br /><sub><b>明细 · 宣纸暖瓷</b></sub></td>
    <td align="center"><img src="docs/screenshots/02-editor-sheet.png" width="210" alt="3秒极速记账" /><br /><sub><b>3 秒记账 · 内置算术键盘</b></sub></td>
    <td align="center"><img src="docs/screenshots/08-analytics-multiday.png" width="210" alt="统计环形图" /><br /><sub><b>统计 · 交互式环形构成</b></sub></td>
  </tr>
  <tr>
    <td align="center"><img src="docs/screenshots/08b-analytics-bars.png" width="210" alt="每日趋势与排行" /><br /><sub><b>统计 · 趋势柱图与排行</b></sub></td>
    <td align="center"><img src="docs/screenshots/09-calendar-multiday.png" width="210" alt="支出热力日历" /><br /><sub><b>日历 · 消费热力分布</b></sub></td>
    <td align="center"><img src="docs/screenshots/06-ledger-dark.png" width="210" alt="深色模式" /><br /><sub><b>暗色 · 曜石深林模式</b></sub></td>
  </tr>
</table>

---

## 下载安装

前往本仓库右侧 **[Releases](../../releases/latest)** 下载最新签名安装包 `QingLedger-v*.apk`，发送到安卓手机直接安装即可；安装后支持在 App 内自动检测新版本并一键下载覆盖升级（账单数据完整保留）。

- 兼容 **Android 8.0 (API 26) 至 Android 16 (API 35+)**
- 仅 **~75 KB**，冷启动毫秒级响应
- **隐私优先**：联网权限仅用于检测与下载 GitHub Releases 新版本安装包，所有个人账单 100% 保存在手机本机私有目录，绝不上传云端

---

## 核心功能

- **月度明细与预算预警**
  - 一眼看清本月总支出、月度总收入、月结余及剩余预算
  - 预算消耗进度条支持 **80% 暖琥珀提醒** 与 **超支陶红预警**，并自动计算本月剩余天数的 **日均可用额度**
  - 支持隐私小眼睛一键遮罩金额、按关键词/类型/分类搜索筛选、删除账单 4 秒撤销 Toast
- **3 秒极速记账**
  - 底部悬浮 `+` 呼出物理弹簧抽屉，内置算术计算器键盘（支持 `28.5+12` 实时计算与安卓原生震动反馈），无需弹出系统输入法
  - 专注“花了多少钱、花在哪”，不强迫区分支付账户；内置 18 个高频收支分类，支持自定义分类图标与色标
- **月度 / 年度统计洞察**
  - 支持按月 / 按年切换、上月环比与上年同比增减分析
  - 纯矢量交互式 SVG 环形构成图、每日/每月趋势柱状图（含均值参考线）、分类排行钻取与单笔支出 Top 5
- **支出热力日历**
  - 按月展示每日消费热力色阶与当日金额，点击任意日期查看当日账单并一键「补记一笔」
- **快捷模板、本地备份与自动升级**
  - 支持分分类月预算限额、固定花销快捷模板（房租/话费/通勤/咖啡一键入账）
  - 支持浅色「宣纸暖瓷」/ 深色「曜石深林」以及 **墨翠 / 靛青 / 陶暖** 三套主题色
  - 通过安卓原生存储框架（SAF）一键导出 **Excel 兼容 UTF-8 BOM CSV** 账单、导出/恢复 **JSON 完整备份**，并支持一键分享月度文字账单简报
  - **GitHub Actions 自动出包 + App 内升级**：代码推送到 `main` 后自动编译同签名新版 APK 并发布 Release，手机端自动检测并弹窗提示一键升级

---

## 设计哲学

完整设计规范详见 [DESIGN.md](DESIGN.md)，融合以下 UI/UX 工程实践：

- **克制编辑风配色**：以暖调宣纸白 `#F5F3EE` 搭配深林墨绿 `#132820`，避免高饱和霓虹与模板渐变，降低记账焦虑
- **金融级排版纪律**：全站金额启用等宽对齐数字（`tabular-nums`），手绘 36+ 枚统一 `1.85px` 描边 24×24 几何 SVG 图标（零 Emoji 充当 UI 图标）
- **原生沉浸体验**：Android Edge-to-Edge 透明状态栏/导航栏动态安全区注入、手势返回逐层拦截与二次确认退出、原生 `HapticFeedbackConstants` 触感反馈

---

## 项目结构

```text
qingzhang-app/
├── DESIGN.md                        # UI/UX 设计系统规范
├── build-apk.ps1                    # Windows 一键编译与 v2/v3 签名脚本
├── web/                             # 本地离线前端核心（零外部依赖）
│   ├── index.html
│   ├── styles.css                   # 双主题 + 三色系 CSS Design Tokens
│   ├── icons.js                     # 36+ 枚几何 SVG 图标库
│   ├── store.js                     # 本地双持久层 + CSV/JSON 导出引擎
│   ├── charts.js                    # 交互式 SVG 环形图 & 趋势柱状图
│   └── app.js                       # 四 Tab 交互控制器与算术记账弹窗
└── android/                         # 原生 Android 壳工程（纯 Framework API）
    ├── AndroidManifest.xml
    ├── res/                         # 自适应矢量图标 + 多密度 PNG 图标 + 主题
    └── src/com/qingzhang/ledger/
        └── MainActivity.java        # Edge-to-Edge / 触感 / SAF 导出导入 / 私有存储桥接
```

---

## 本地构建 APK

本项目无需安装庞大的 Android Studio 或下载数百 MB Gradle 依赖，仅需 **JDK 17** 与 **Android SDK Command-Line Tools（Platform 35 + Build-Tools 35.0.0）**，通过 `aapt2` + `javac` + `d8` + `zipalign` + `apksigner` 约 3 秒即可完成正式包构建与签名：

```powershell
powershell -ExecutionPolicy Bypass -File .\build-apk.ps1
```

## License

[MIT](LICENSE)
