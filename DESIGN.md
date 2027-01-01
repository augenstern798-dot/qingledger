# 清账 · QingLedger — UI/UX Design Specification

> Synthesized from top open-source AI UI/UX engineering skills:
> - **Anthropic `frontend-design`**: Intentional art direction, dominant + sharp accent palette, no generic AI gradients/defaults, bold focal hierarchy.
> - **Next Level Builder `ui-ux-pro-max` (Fintech Personal Finance)**: Financial clarity & trust first, tabular numerals (`tabular-nums`), zero emoji UI icons (unified 24px geometric SVGs), WCAG AA ≥ 4.5:1 contrast, never color-only indicators (`-`/`+` signs + labels), ≥ 44×44px touch targets.
> - **Paul Bakaus `impeccable`**: Tinted warm/cool neutrals (never pure `#FFFFFF`/`#000000` canvases), 8px baseline spacing grid, zero card-in-card nesting, strict modular typography scale, self-audit against AI slop.
> - **Emil Kowalski `emil-design-eng`**: Physical spring easing (`cubic-bezier(0.32, 0.72, 0, 1)`), crisp 120–260ms transitions, tactile `scale(0.95)` press feedback + native Android haptics, purposeful animation only, `prefers-reduced-motion` support.
> - **Material Design 3 (`material-design-3-ui-skill`) & Mobile Design (`mobile-app-design`)**: Semantic surface elevation tokens, true Android Edge-to-Edge (`--safe-top`, `--safe-bottom`), thumb-zone optimized navigation dock & in-app calculator keypad.
> - **Apple Bento Grid (`apple-bento-grid`) & Chinese Bookkeeping Benchmarks (MOZE / 钱迹 / 一木)**: 3-second bookkeeping flow, monthly bill calendar heatmap, category & total budget warnings, multi-account ledger, recurring templates, Excel-compatible CSV & JSON local backup.

---

## 1. Aesthetic Direction: Warm Editorial Ceramic & Botanical Ink

### Light Theme — 「宣纸暖瓷」 (Default)
| Token | Value | Role |
|---|---|---|
| `--bg-canvas` | `#F5F3EE` | Warm tinted alabaster canvas (reduces eye glare) |
| `--bg-surface` | `#FFFFFF` | Elevated card & sheet surfaces |
| `--bg-subtle` | `#ECE9E1` | Muted chips, pills, keypad surface |
| `--hero-bg` | `#13261E` | Dominant deep botanical ink hero card (calm wealth & clarity) |
| `--hero-bg-2` | `#1B352A` | Subtle directional depth inside hero card |
| `--text-primary` | `#191815` | Warm charcoal ink (WCAG AAA on `#FFFFFF`) |
| `--text-secondary` | `#636059` | Muted stone secondary labels (WCAG AA 5.6:1) |
| `--text-tertiary` | `#918D84` | Timestamps, dividers, subtle hints |
| `--accent` | `#10966B` | Botanical Jade (customizable: Jade / Indigo / Terracotta) |
| `--expense` | `#191815` | Calm dark ink for normal expense rows (reduces financial anxiety) |
| `--danger` | `#D44848` | Refined terracotta crimson for budget overrun & destructive actions |
| `--warning` | `#D97706` | Warm amber for 80%+ budget caution |
| `--income` | `#0F9167` | Positive jade emerald for income |
| `--border` | `rgba(25, 24, 21, 0.07)` | Crisp hairline dividers |

### Dark Theme — 「曜石深林」
| Token | Value | Role |
|---|---|---|
| `--bg-canvas` | `#0E1110` | Deep obsidian tinted with emerald undertone |
| `--bg-surface` | `#171C1A` | Elevated dark cards |
| `--bg-subtle` | `#212825` | Recessed pills & keypad buttons |
| `--hero-bg` | `#142A21` | Calm deep pine hero card |
| `--text-primary` | `#F3F1EC` | Warm off-white text |
| `--text-secondary` | `#9CA39E` | Balanced muted sage-gray |
| `--border` | `rgba(255, 255, 255, 0.08)` | Subtle dark mode hairline |

---

## 2. Typography & Tabular Hierarchy
- **Font Stack**: `"HarmonyOS Sans SC", "MiSans", "PingFang SC", "Noto Sans SC", "Segoe UI", system-ui, sans-serif`
- **Numeric Discipline**: `font-variant-numeric: tabular-nums lining-nums` on every monetary figure, percentage, date, and keypad digit.
- **Scale (1.25+ ratio)**:
  - Hero Monthly Expense: `36px / 700 / lh 1.1 / ls -0.03em`
  - Sheet Keypad Display: `38px / 700 / ls -0.03em`
  - Screen Header / Month Title: `20px / 700`
  - Card / Section Title: `15px / 600`
  - Transaction Title & Amount: `15px / 500–600`
  - Metadata / Date / Tags: `12px / 500` (never below `11px` for secondary tags, never below `12px` for money)

---

## 3. Core Screens & Practical Monthly Workflow
1. **明细 (Home Ledger)**
   - Top bar: Month switcher (`‹ 2027年1月 ›` + tap for quick month grid), search button, theme toggle.
   - Hero Bento Card: Monthly Total Expense (One-Second Rule), Budget remaining / over-budget indicator with segmented progress bar & daily safe-to-spend (`日均可用 ¥XX`), side-by-side Monthly Income & Monthly Net Balance.
   - Quick Filter Bar: `全部` / `支出` / `收入` + Active search bar / category filter pill.
   - Date-grouped Ledger Feed: Sticky/clean date headers (`今天 · 周五`, `1月12日 · 周二`) with daily subtotal (`支出 ¥86.50`), clean geometric SVG category icon badges, account pill, note preview, and right-aligned tabular amount. Tap any row to edit/delete.
2. **极速记账弹窗 (3-Second Add/Edit Bottom Sheet)**
   - Type segmented switch: `支出` / `收入`.
   - Live amount readout with inline arithmetic expression (`28.5 + 12`) and quick account selector (`微信` / `支付宝` / `银行卡` / `现金` / `信用卡`).
   - Clean 4-column category grid with bespoke SVG icons (all ≥ 48px touch targets).
   - Quick note input + date selector (`今天` / `昨天` / date picker) + one-tap recurring template picker.
   - Tactile built-in numeric + calculator keypad (`0-9`, `.`, `+`, `-`, `⌫`, `完成/=`): zero system keyboard bounce, instant native Android haptic feedback!
3. **统计 (Monthly & Yearly Analytics)**
   - Period switch: `按月` / `按年`, Type switch: `支出` / `收入`.
   - Insight Banner: Month-over-Month comparison (`较上月减少 ¥320.00 (-11.2%)`) & daily average spend.
   - Interactive SVG Donut Chart: Smooth animated arcs, tap any slice or legend item to highlight that category and inspect its percentage + exact total in the center.
   - Daily Trend Chart (Bar chart for month / 12-month bar chart for year): Tap any bar to inspect exact day/month total with floating tooltip.
   - Category Ranking List: Animated horizontal proportion bars + transaction count, tap to drill down into that category's transactions!
   - Top Spending Highlights: Top 5 largest single transactions of the period.
4. **日历 (Monthly Spending Calendar)**
   - Interactive 7-column calendar grid with subtle spending heatmap intensity bars/dots and daily total figure inside each active day.
   - Tap any day to inspect that day's summary and transaction list directly below, plus a one-tap `"补记一笔"` button pre-filled with that exact date!
5. **管理 (Budget, Accounts, Templates & Data)**
   - Monthly Total Budget editor + Per-Category Budget limits with live progress bars & 80%/100% status indicators.
   - Accounts overview (WeChat, Alipay, Bank Card, Cash, Credit Card) with net flow & balances.
   - Monthly Recurring Templates (e.g., 房租 / 话费 / 通勤卡 / 视频会员) with one-tap "立即入账".
   - Custom Category Manager (add custom expense/income categories with selectable SVG icon & muted palette color).
   - Appearance (Light / Dark / System + 3 curated accent themes: 墨翠 Jade / 靛青 Indigo / 陶暖 Terracotta).
   - Local Privacy & Data Tools: Export Excel-ready CSV (UTF-8 BOM), Export JSON Backup, Import JSON Backup, Share Monthly Text Report, Load Sample Data / Clear All Data.

---

## 4. Pre-Delivery Quality Gates
- [ ] All interactive targets ≥ 44×44px (48px on keypad & nav).
- [ ] Zero emoji used as UI chrome or category icons (100% bespoke crisp SVGs).
- [ ] All monetary figures use `tabular-nums` + explicit `-`/`+` indicators.
- [ ] Edge-to-edge safe areas (`--safe-top`, `--safe-bottom`) handled via Android `WindowInsets`.
- [ ] Dual persistence: `localStorage` + Android private internal file (`ledger_data.json`) via native bridge.
- [ ] Visually inspected across all 5 views + Light & Dark mode at mobile viewport (`390×844`) before APK packaging.
- [ ] Signed with APK Signature Scheme v2/v3 and verified with `apksigner verify`.
