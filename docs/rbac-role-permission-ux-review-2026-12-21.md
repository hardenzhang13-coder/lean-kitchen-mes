# 角色权限页视觉与交互收口记录

> 日期：2026-12-21
>
> 范围：`/settings/roles` 工作职责分组角色权限页
>
> 结论：保留既有产品口径，完成一轮聚焦视觉与交互打磨；无需额外产品拍板。

## 1. 核心问题与处理

### 1. 敏感操作没有形成有效视觉区分

- **问题**：编辑器虽然给敏感分组传入了危险色，但分组标题被 `text-foreground` 子元素覆盖，实际页面几乎看不出风险差异。
- **处理**：敏感分组改为危险色标题、`ShieldAlert` 图标和轻量危险底色，并保留独立收起分组。
- **文件**：`app/components/settings/role-permission-editor.tsx`、`docs/wireframes/rbac-role-permission-v1.html`。

### 2. 保存条出现时挤压权限列表

- **问题**：无修改时没有保存区，出现未保存修改后底部突然增加约 61px，权限可见区域随状态变化。
- **处理**：可编辑状态始终预留 64px 保存区；无修改时透明无边框，有修改时显示状态、还原和保存操作。保存中显示 loading，并暂时禁用角色切换。
- **文件**：`app/settings/roles/page.tsx`、`e2e/rbac.spec.ts`。

### 3. 职责摘要重复动作信息，扫描噪声偏高

- **问题**：每个分组右侧重复罗列“查看、新增、修改…”等动作，与分组说明和展开内容重复；“未授权”也偏技术化。
- **处理**：摘要收敛为“已配置 / 只读 / 未配置”，保留快速扫读能力，不再重复权限动作。
- **文件**：`app/components/settings/role-permission-editor.tsx`、组件测试、静态线框。

### 4. 只读状态的可感知性不足

- **问题**：原页面只在标题旁显示普通灰色“只读”，复选框禁用态偏弱，用户不容易确认自己为何不能修改。
- **处理**：只读状态增加锁图标和胶囊样式，职责区补充明确说明，禁用复选框降低透明度并使用禁用光标。
- **文件**：`app/settings/roles/page.tsx`、`app/components/settings/role-permission-editor.tsx`。

### 5. 长文本与空态文案的边界处理不够完整

- **问题**：角色列表长名缺少完整悬浮文本，配置标题缺少显式截断提示；空态和失败态说明存在不自然末字换行。
- **处理**：列表与标题补充完整 `title`，标题增加最小宽度约束，说明允许换行；空态与失败态文案缩短。
- **文件**：`app/settings/roles/page.tsx`。

## 2. 保留项

- 保留 248px 角色列表与右侧配置区关系，1920 下内容最大宽度 1120px。
- 保留系统管理员不展示、按工作职责分组、无批量授权、无权限码/总数/百分比。
- 保留角色页与 Agent 页解耦，不修改 Schema、迁移、权限码或历史数据。

## 3. 截图

### 打磨前

- [1440 默认态](screenshots/rbac-role-permission/before/1440-default.png)
- [1440 未保存态](screenshots/rbac-role-permission/before/1440-dirty.png)
- [1280 默认态](screenshots/rbac-role-permission/before/1280-default.png)
- [1920 默认态](screenshots/rbac-role-permission/before/1920-default.png)
- [1440 敏感分组](screenshots/rbac-role-permission/before/1440-sensitive.png)
- [1440 只读态](screenshots/rbac-role-permission/before/1440-readonly.png)

### 打磨后

- [1440 默认态](screenshots/rbac-role-permission/after/1440-default.png)
- [1440 未保存态](screenshots/rbac-role-permission/after/1440-dirty.png)
- [1280 默认态](screenshots/rbac-role-permission/after/1280-default.png)
- [1920 默认态](screenshots/rbac-role-permission/after/1920-default.png)
- [1440 敏感分组](screenshots/rbac-role-permission/after/1440-sensitive.png)
- [1440 只读态](screenshots/rbac-role-permission/after/1440-readonly.png)

完整状态截图位于 `docs/screenshots/rbac-role-permission/`，另含展开、长角色名/长说明、空数据和加载失败态。

## 4. 验证

### 命令与结果

| 命令 | 结果 |
|---|---|
| `npx tsc --noEmit` | 0 错误；后续 `npm run verify` 内再次通过 |
| `npx jest app/components/settings/__tests__/role-permission-editor.test.tsx lib/shared/__tests__/permission-presentation.test.ts --runInBand` | 2 套件 / 13 用例通过 |
| `npm run build` | 通过；77 个静态页面生成完成 |
| `npx prisma migrate diff --from-migrations prisma/migrations --to-schema prisma/schema.prisma --script` | 退出码 0，输出 `-- This is an empty migration.` |
| `npm run test:e2e -- e2e/rbac.spec.ts` | RBAC Playwright 1/1 通过；使用名称包含 `e2e` 的独立 MySQL 数据库 |
| `npx playwright test rbac-visual-audit.spec.ts` | 打磨前 / 后各 1/1 通过；临时用例已删除 |
| `npm run verify` | 第一次 123/124 套件、700/701 用例，无关菜品转化弹窗异步等待失败 |
| `npx jest app/components/dishes/__tests__/dish-scale-dialog.test.tsx --runInBand` | 单独复跑 1/1 通过 |
| `npm run verify` | 第二次 123/124 套件、700/701 用例，无关调味品清单异步等待失败 |
| `npx jest app/ingredients/__tests__/seasoning-lists.test.tsx --runInBand` | 单独复跑 6/6 通过 |
| `npm run verify -- --runInBand` | 最终通过：TypeScript 0 错误、ESLint 0 error / 0 warning、Jest 124 套件 / 701 用例全绿 |

### 浏览器指标

- 1280 / 1440 / 1920 默认、长文本、只读、空数据和失败态均无页面级横向溢出。
- 1440 保存区无修改与未保存状态均为 `top=871px`、`height=64px`，权限可见区域高度均为 `663px`。
- 1280 保存区为 `top=811px`、`height=64px`；1920 保存区为 `top=991px`、`height=64px`。
- 只读态不显示保存区；长角色名在列表截断并保留完整 `title`，配置标题与设置入口不重叠。
