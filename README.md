# @aidevlib/eslint-plugin-ui

面向 React（JSX/TSX）与 Vue（SFC `<template>`）的零运行时依赖 ESLint 插件与浏览器 DOM 几何验收探针，用于在编码期与端到端测试期自动拦截常见 UI 工程缺陷（聚焦环被裁切、卡片套卡片、`transition-all` 滥用、弹窗硬编码尺寸、选中态左侧竖条、纵向 Flex 轴向误用）。

- **零运行时依赖**：`dependencies: {}`，纯 ESM 直出，无需额外编译。
- **框架无关**：同一套 AST 规则同时覆盖 React JSX 与 Vue 3 SFC（安装 `vue-eslint-parser` 后自动生效，纯 React 项目无需安装）。
- **三层防线联动**：配合 `AGENTS.md` 软规则 + 本插件 6 条低误报静态 AST 规则 + `@aidevlib/eslint-plugin-ui/audit` 运行时真实像素探针，消除跨文件封装盲区。

## 安装

### 从 npm 安装（发布后）

```bash
pnpm add -D @aidevlib/eslint-plugin-ui
```

### 从 GitHub 仓库安装

```bash
pnpm add -D github:aidevlib/eslint-plugin-ui
```

### 本地路径实测（`file:` 协议）

```bash
pnpm add -D @aidevlib/eslint-plugin-ui@file:../eslint-plugin-ui
```

Vue 项目若尚未安装解析器，需同时具备 `vue-eslint-parser`：

```bash
pnpm add -D vue-eslint-parser
```

## 快速接入

### 1. ESLint 9+ Flat Config（React / Next.js）

```js
// eslint.config.mjs
import aidevlibUi from '@aidevlib/eslint-plugin-ui'

export default [
  // 业务仓接入时，建议将 shadcn 生成的底层 base/ 或 ui/ 原语目录加入 ignores，
  // 仅对业务页面与二次封装组件启用规则，避免底层原语内部实现触发误报。
  {
    ignores: ['**/components/base/**', '**/components/ui/**'],
  },
  // 可选预设：recommended（推荐） / strict（全红线 error） / legacy（老项目渐进迁移）
  aidevlibUi.configs.recommended,
  {
    files: ['**/*.{jsx,tsx}'],
    // 若仓内含 shadcn CLI 生成的底层原语目录（如 packages/ui/src/base/**），建议忽略以保留官方源码
    ignores: ['**/ui/src/base/**'],
    rules: {
      // 按宿主组件库按需扩展组件白名单/黑盒清单（无需改插件源码）
      '@aidevlib/ui/no-clipped-focus-ring': [
        'error',
        {
          minBufferPx: 4,
          focusableComponents: ['AppInput', 'AppSelect'],
          clipComponents: ['AppScrollArea'],
          paddedComponents: { AppDialogBody: 16 },
        },
      ],
      '@aidevlib/ui/no-nested-card': [
        'error',
        {
          cardComponents: ['AppCard'],
          containerComponents: ['AppModal', 'AppDrawer'],
        },
      ],
    },
  },
]
```

### 2. ESLint 9+ Flat Config（Vue 3 SFC）

```js
// eslint.config.mjs
import vueParser from 'vue-eslint-parser'
import aidevlibUi from '@aidevlib/eslint-plugin-ui'

export default [
  {
    files: ['**/*.vue'],
    languageOptions: {
      parser: vueParser,
    },
    ...aidevlibUi.configs.recommended,
  },
]
```

### 3. ESLint 8 传统配置（`.eslintrc.cjs`）

```js
// .eslintrc.cjs
module.exports = {
  plugins: ['@aidevlib/ui'],
  extends: ['plugin:@aidevlib/ui/recommended'],
}
```

或在 ESM/编程配置中直接读取 `aidevlibUi.legacyConfigs.recommended` / `strict` / `legacy`。

> **业务仓接入建议**：建议把 shadcn / 组件库生成的 `base/`（或 `components/ui/`）原语目录加入 ESLint `ignores`（或 `.eslintignore`），避免底层原语自身的 `overflow-hidden` / 滚动视口实现触发噪音告警，将拦截聚焦在业务代码与二次封装组件上。

## 三档预设对比

| 规则 ID | `strict` | `recommended` | `legacy`（老项目渐进） |
| --- | --- | --- | --- |
| `@aidevlib/ui/no-clipped-focus-ring` | `error`（R1~R6） | `error`（R1~R6） | `error`（仅开 R1/R3/R4/R5/R6，关闭 R2） |
| `@aidevlib/ui/no-transition-all` | `error` | `error` | `error` |
| `@aidevlib/ui/no-border-l-selection` | `error` | `error` | `error` |
| `@aidevlib/ui/dialog-token-only` | `error` | `error` | `warn` |
| `@aidevlib/ui/no-nested-card` | `error` | `warn` | `warn` |
| `@aidevlib/ui/explicit-row-axis` | `error` | `warn` | `warn` |

## 6 条核心静态规则说明

### 1. `@aidevlib/ui/no-clipped-focus-ring`

覆盖 R1~R6 六条聚焦环防裁切子规则：

- **R1**：`overflow-x-auto` / `overflow-x-scroll` 含可聚焦控件缺纵轴 `>= 4px` 缓冲，以及含分段/标签栏（`TabsList` / `SegmentedControl` / `el-tabs` 等）缺 `no-scrollbar`。
- **R2**：`overflow-hidden` / `overflow-y-auto` / `overflow-auto` / `overflow-scroll` 含可聚焦控件缺四边缓冲（支持 `paddedComponents` 默认留白并在显式写 `p-0`/`pt-0` 时拦截；自动豁免隐藏/非 Tab 控件、`focus-visible:ring-inset` 内嵌环、已上提至全分支 `focus-within:ring-*` 宿主的委托控件及具备安全偏移的 `absolute` 角标按钮），并按容器是否有可见边框给出差异化修复指引。
- **R3**：`TabsContent` 裁切、`DialogBody` 内嵌套零内边距 `overflow-hidden`、`SheetBody`/`DrawerBody` 缺失顶部 `pt-1+` 留白（尊重 `paddedComponents.SheetBody` 自定义默认内边距）。
- **R4**：黑盒滚动组件（`ScrollArea`、`ElScrollbar` / `el-scrollbar`、`NScrollbar` / `n-scrollbar`）合并 `className` / `viewportClassName` / `contentClassName` / `wrap-class` / `view-class` 检查缓冲。
- **R5**：拦截 `1px~3px` 临界缓冲（如 `p-0.5`、`p-[3px]`）与通过 `focus-visible:ring-0` / `focus:ring-0` 删环规避。
- **R6**：禁止带可见边框的裁切容器同时使用 `-m-1` / `-mx-1` / `-my-1` 等负外边距。

### 2. `@aidevlib/ui/no-transition-all`

禁止 JSX/Vue 类名中的 `transition-all` 与内联样式 `transition: all` / `transitionProperty: 'all'`。

### 3. `@aidevlib/ui/no-nested-card`

禁止在 `Card` / `el-card` / `a-card` / `n-card` / `DialogContent` / `SheetContent` / `el-dialog` / `el-drawer` / `a-modal` / `a-drawer` 内再嵌套卡片组件或同时包含 `rounded-* + border + (shadow-* | bg-card)` 的手写卡片壳。

### 4. `@aidevlib/ui/dialog-token-only`

禁止在弹窗/抽屉外壳手写 `w-*` / `h-*` / `min-w-*` / `max-w-*` / `min-h-*` / `max-h-*` / `overflow-*` 覆盖类，并禁止用原生 `<form>` 直接包裹 `DialogHeader` + `DialogBody` + `DialogFooter`。

### 5. `@aidevlib/ui/no-border-l-selection`

禁止在带 `aria-selected` / `aria-current` / `data-active` / `data-selected` 的导航/树/列表项上使用左侧指示竖条（`border-l-2`、`border-l-[2px]`、`before:w-[2px]`）或常态外描边 `ring-1`（不影响 `focus-visible:ring-*`）。

### 6. `@aidevlib/ui/explicit-row-axis`

当默认纵向 Flex 的封装容器（默认 `['Card']`，可通过 `verticalFlexComponents` 扩展）使用 `justify-between` / `justify-around` / `justify-evenly` 却未显式声明 `flex-row` 或 `flex-col` 时报错。

## 浏览器运行时 DOM 几何探针（`@aidevlib/eslint-plugin-ui/audit`）

静态 AST 规则负责编码期拦截约 80%~85% 的直接缺陷，剩余跨组件封装的黑盒布局问题由运行时探针按真实渲染像素 `getBoundingClientRect()` 与 `getComputedStyle()` 100% 捕获。

### 在 Playwright E2E 测试中直接使用

`auditPageGeometry` 完全自包含（无外部闭包依赖），可直接传给 `page.evaluate`：

```ts
import { test, expect } from '@playwright/test'
import { auditPageGeometry, formatAuditReport } from '@aidevlib/eslint-plugin-ui/audit'

test('UI geometry guardrails', async ({ page }) => {
  await page.goto('http://localhost:3000/settings')
  const violations = await page.evaluate(auditPageGeometry, { minBufferPx: 4 })
  expect(violations, formatAuditReport(violations)).toEqual([])
})
```

### 在开发态开启 `focusin` 实时告警

```ts
import { installFocusClipWatcher } from '@aidevlib/eslint-plugin-ui/audit'

if (import.meta.env.DEV) {
  const dispose = installFocusClipWatcher({ minBufferPx: 4 })
  // 组件或应用卸载时调用 dispose()
}
```

探针内置 6 项几何检测：`clipped-focus-ring`、`nested-card`、`selection-accent-bar`、`dialog-right-gutter`、`nested-scroller`、`horizontal-overflow`。

## License

MIT
