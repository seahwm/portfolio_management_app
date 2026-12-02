# 个人资产管理系统 (Portfolio Management System — Go / Wails Edition)

[![Go](https://img.shields.io/badge/Go-1.23+-00ADD8?logo=go)](https://go.dev/)
[![Wails v2](https://img.shields.io/badge/Desktop-Wails%20v2-DF0000)](https://wails.io/)
[![React 19](https://img.shields.io/badge/Frontend-React%2019%20%2B%20TS-61DAFB?logo=react)](https://react.dev/)
[![Tailwind CSS v4](https://img.shields.io/badge/Style-Tailwind%20v4%20%2B%20shadcn%2Fui-38B2AC?logo=tailwindcss)](https://tailwindcss.com/)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)

基于 **Go (Wails v2) + React + TypeScript + Tailwind CSS v4 + shadcn/ui** 重写的现代化 Windows 桌面端个人资产与投资管理工具。

本分支 (`go`) 是原 `master` 分支 WinUI 3 版本的完整继任者：依托 Windows 系统内置的 `Edge WebView2` 运行时 (`Runtime`)，彻底摆脱了 WinUI 3 单文件发布频繁失败、体积膨胀（~230 MB）以及系统能力强绑定 `MSIX` 运行时的痛点，打包后的真正单文件可执行程序 (`Single-File Executable`) 仅 **~12 MB**，并 **100% 向下兼容** 原有 `./data/data.json` 数据格式。

---

## ⚠️ 免责声明 (Disclaimer)

> [!WARNING]
> 本项目的绝大部分代码均为 **Vibe Coding**（AI 辅助编码）生成，主要供个人财务记录与技术探索之用。
>
> - **数据安全与备份**：请定期备份 `./data/data.json` 数据文件（后端已使用原子写入 `Atomic Write` 降低损坏风险，但仍建议定期异地备份）。
> - **仅供参考**：作者不对因使用本程序导致的数据丢失、投资决策或计算误差承担任何责任。

---

## ✨ 核心功能模块

1. **📊 投资组合总览 (`Dashboard`)**
   - 8 项核心财务 KPI：总资产、总债务、净资产、股票资产及占比、股票收益及收益率、流动资产（无债务）、流动资产（无父母/债务）、退休资产。
   - **年度资产变化趋势图 (`Yearly Asset Trends`)**：支持 6 个维度切换、动态自适应 Y 轴区间 (`Dynamic Y-Axis`) 与数据标签显示开关。
   - **三大股票持仓分布环形图 (`Donut Charts`)**：按最新快照自动折算 `MYR`，呈现股票市场分布 (`Market`)、股票类型风格 (`Styles`) 与个股持仓分布 (`Holdings`，支持全部 / Top 5 / Top 10 切换)。

2. **📸 三层资产快照管理 (`Asset Snapshots`)**
   - **第一层（快照列表 & 概览）**：按日期倒序管理每期快照，记录当日 `USD/MYR` 汇率，展示 2×2 KPI 概览卡片。
   - **第二层（快照资产明细）**：录入/编辑/删除资产，`存款 (isValOnly)` 与 `债务 (isDebt)` 类型自动隐藏成本并归零；支持勾选 **「仅备注 (`Remark Only`)」** 标记已转移留档的记录，不参与任何统计计算；支持通过本地 Moomoo OpenD HTTP 接口 (`http://127.0.0.1:22222`) **一键导入 Moomoo 股票资产与持仓**。
   - **第三层（个股持仓明细）**：统计账户总资金、股票总市值与闲置现金（含占比 / 透支提示），管理每只个股的股数、买入均价、现价、股息率、累计已实现收益及实时盈亏预览。

3. **🏷️ 资产类型管理 (`Asset Types`)**
   - 自定义资产分类及其统计属性（`债务`、`退休金`、`存款`、`父母投资`）。
   - 支持系统内置记录只读保护 (`sysRec`)、重命名时自动级联更新历史快照引用，以及删除前的引用安全检查。

4. **📋 股票类型管理 (`Stock Types`)**
   - 灵活维护股票分类标签（如美股、马股、ETF、高股息等）。

5. **🔖 股票映射管理 (`Stock Mappings`)**
   - 维护股票代码 (`Symbol`)、程序记录别名 (`Alias`) 与所属股票类型的映射关系，供 Moomoo 自动导入时自动归类；支持一键 **「同步股票」** 从历史持仓补全未映射代码。

6. **🧮 定投复利模拟 (`DCA Simulation`)**
   - 实时滑块 + 数字框联动模拟月初定投复利曲线，内置稳健 (4%) / 指数 (8%) / 积极 (12%) 三套快捷方案，提供折线对比图、柱状堆叠图、期末资产构成环形图与年度测算明细表。

7. **🔄 快照周期对比与投资归因 (`Snapshot Comparison & Attribution`)**
   - 任意选择两期快照（支持一键互换），自动剥离**期间追加本金**与**真实市场投资收益**生成自然语言归因结论。
   - 提供 12 项核心指标对比卡片、7 项并排对比柱状图、个股持仓变动透视表（加仓 / 减仓 / 新买入 / 已清仓 / 碎股精度 `0.######`）及资产大类变动表。

8. **🎨 现代桌面体验**
   - 可折叠左侧导航栏 (`Navigation Rail`)、浅色 / 深色模式 (`Light / Dark Mode`) 切换与持久化、全应用级未保存离开拦截 (`Unsaved Changes Guard`)。

---

## 🛠️ 技术栈 (Tech Stack)

| 层级 | 技术选型 | 说明 |
| :--- | :--- | :--- |
| **桌面框架** | Wails v2 (`Go` + `Edge WebView2`) | 复用 Windows 系统 WebView2，无内置 Chromium，单文件仅 ~12 MB |
| **后端与存储** | Go (`math/big.Rat` + 无损 JSON 存储) | 精确分数运算避免浮点误差；临时文件重命名原子写入 `./data/data.json` |
| **前端框架** | React 19 + TypeScript + Vite 7 | 类型安全的 Wails 自动生成前后端绑定 (`wailsjs`) |
| **UI 组件与样式** | Tailwind CSS v4 + shadcn/ui + Radix UI + Lucide | 现代化极简金融仪表盘风格，原生暗黑模式适配 |
| **数据可视化** | Recharts | 响应式折线/面积图、分组/堆叠柱状图与环形分布图 |

---

## 📄 数据结构说明 (`./data/data.json`)

程序默认读写当前工作目录下的 `./data/data.json`（与原 WinUI 3 版本完全兼容），顶层包含 4 个数组字段：

- `assetType`：资产类型定义（`name`、`isValOnly`、`isRetirement`、`isParent`、`isDebt`、`sysRec`）
- `stockType`：股票类型标签列表（`string[]`）
- `stockMapping`：股票代码映射列表（`symbol`、`alias`、`stockType`）
- `data`：按日期倒序的快照数组（`date`、`usdRate`、`assets`）：
  - 每条 `asset` 包含 `name`、`value`、`cost`、`currency`、`type`、`remark`、可选 `remarkOnly`（勾选为 `true` 时不参与任何计算）以及可选 `content`（个股持仓数组）。

---

## 🚀 开发与构建 (Development & Build)

### 前置要求
- **操作系统**：Windows 10 / 11（内置 `Microsoft Edge WebView2 Runtime`）
- **Go**：`1.23+`
- **Node.js**：`20+`
- **Wails v2 CLI**：
  ```powershell
  go install github.com/wailsapp/wails/v2/cmd/wails@latest
  ```

### 本地开发模式 (Hot Reload)

```powershell
# 1. 切换到 go 分支
git checkout go

# 2. 启动 Wails 热重载开发模式（自动读取仓库根目录 ./data/data.json）
wails dev
```

### 运行单元测试

```powershell
go test -v ./...
```

### 打包生产单文件 `.exe`

```powershell
wails build
```

构建产物位于：
```text
build/bin/portfolio.exe   # 单文件可执行程序，体积约 12 MB
```

---

## 📂 便携运行与数据备份

将打包出的 `portfolio.exe` 放在任意目录，同级建立 `data/` 目录即可独立运行：
```text
portfolio/
  ├── portfolio.exe
  └── data/
       └── data.json    # 个人资产、快照、类型与映射数据
```

> **提示**：仓库 `.gitignore` 已默认忽略所有 `data/`、`data.json` 与 `build/bin/` 产物，避免个人财务数据被误提交到 Git。

---

## 📄 开源协议

本项目采用 [MIT License](LICENSE) 开源协议。
