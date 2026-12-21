export const PERMISSION_DEFINITIONS = [
  { code: "dashboard.view", module: "工作台", action: "查看", description: "查看工作台与周计划" },
  { code: "settings.view", module: "设置", action: "查看", description: "进入设置首页" },
  { code: "profile.view", module: "个人资料", action: "查看", description: "查看个人资料" },
  { code: "system.admin", module: "系统", action: "管理", description: "未登记路由与系统级能力" },
  { code: "system.upload", module: "系统", action: "上传", description: "上传文件" },

  { code: "ingredient.view", module: "原料档案", action: "查看", description: "查看食材、调味品、香料" },
  { code: "ingredient.create", module: "原料档案", action: "新增", description: "新建原料档案" },
  { code: "ingredient.update", module: "原料档案", action: "编辑", description: "编辑原料档案" },
  { code: "ingredient.delete", module: "原料档案", action: "删除", description: "软删除原料档案" },
  { code: "ingredient_category.view", module: "食材分类", action: "查看", description: "查看食材分类" },
  { code: "ingredient_category.create", module: "食材分类", action: "新增", description: "新增食材分类" },
  { code: "ingredient_category.update", module: "食材分类", action: "编辑", description: "编辑食材分类" },
  { code: "ingredient_category.delete", module: "食材分类", action: "删除", description: "删除食材分类" },
  { code: "ingredient_type.view", module: "调料类型", action: "查看", description: "查看调味品与香料类型" },
  { code: "ingredient_type.create", module: "调料类型", action: "新增", description: "新增调料类型" },
  { code: "ingredient_type.update", module: "调料类型", action: "编辑", description: "编辑调料类型" },
  { code: "ingredient_type.delete", module: "调料类型", action: "删除", description: "删除调料类型" },
  { code: "net_ingredient.view", module: "净料档案", action: "查看", description: "查看净料" },
  { code: "net_ingredient.create", module: "净料档案", action: "新增", description: "新增净料" },
  { code: "net_ingredient.update", module: "净料档案", action: "编辑", description: "编辑净料" },
  { code: "net_ingredient.delete", module: "净料档案", action: "删除", description: "删除净料" },
  { code: "seasoning_product.view", module: "调料产物", action: "查看", description: "查看调料产物" },
  { code: "seasoning_product.create", module: "调料产物", action: "新增", description: "新增调料产物" },
  { code: "seasoning_product.update", module: "调料产物", action: "编辑", description: "编辑调料产物" },
  { code: "seasoning_product.delete", module: "调料产物", action: "删除", description: "删除调料产物" },

  { code: "dish.view", module: "菜品档案", action: "查看", description: "查看菜品" },
  { code: "dish.create", module: "菜品档案", action: "新增", description: "新增菜品" },
  { code: "dish.update", module: "菜品档案", action: "编辑", description: "编辑菜品" },
  { code: "dish.delete", module: "菜品档案", action: "删除", description: "删除菜品" },
  { code: "dish.publish", module: "菜品档案", action: "发布", description: "发布、停用菜品" },
  { code: "dish_category.view", module: "菜品类别", action: "查看", description: "查看菜品类别" },
  { code: "dish_category.create", module: "菜品类别", action: "新增", description: "新增菜品类别" },
  { code: "dish_category.update", module: "菜品类别", action: "编辑", description: "编辑菜品类别" },
  { code: "dish_category.delete", module: "菜品类别", action: "删除", description: "删除菜品类别" },
  { code: "portion_profile.view", module: "份量档案", action: "查看", description: "查看份量档案" },
  { code: "portion_profile.create", module: "份量档案", action: "新增", description: "新增份量档案" },
  { code: "portion_profile.update", module: "份量档案", action: "编辑", description: "编辑份量档案" },
  { code: "portion_profile.delete", module: "份量档案", action: "删除", description: "删除份量档案" },
  { code: "net_packaging.view", module: "净菜包装", action: "查看", description: "查看净菜包装" },
  { code: "net_packaging.create", module: "净菜包装", action: "新增", description: "新增净菜包装" },
  { code: "net_packaging.update", module: "净菜包装", action: "编辑", description: "编辑净菜包装" },
  { code: "net_packaging.delete", module: "净菜包装", action: "删除", description: "删除净菜包装" },
  { code: "unit.view", module: "单位", action: "查看", description: "查看单位" },
  { code: "unit.create", module: "单位", action: "新增", description: "新增单位" },
  { code: "unit.update", module: "单位", action: "编辑", description: "编辑单位" },
  { code: "unit.delete", module: "单位", action: "删除", description: "删除单位" },
  { code: "store.view", module: "门店", action: "查看", description: "查看门店" },
  { code: "store.create", module: "门店", action: "新增", description: "新增门店" },
  { code: "store.update", module: "门店", action: "编辑", description: "编辑门店" },
  { code: "store.delete", module: "门店", action: "删除", description: "删除门店" },
  { code: "supplier.view", module: "供应商", action: "查看", description: "查看供应商" },
  { code: "supplier.create", module: "供应商", action: "新增", description: "新增供应商" },
  { code: "supplier.update", module: "供应商", action: "编辑", description: "编辑供应商" },
  { code: "supplier.delete", module: "供应商", action: "删除", description: "删除供应商" },

  { code: "schedule.view", module: "菜品排程", action: "查看", description: "查看排程" },
  { code: "schedule.create", module: "菜品排程", action: "新增", description: "新增排程" },
  { code: "schedule.update", module: "菜品排程", action: "编辑", description: "编辑排程" },
  { code: "schedule.confirm", module: "菜品排程", action: "确认", description: "确认或作废排程" },
  { code: "schedule.delete", module: "菜品排程", action: "删除", description: "删除排程" },
  { code: "production_plan.view", module: "生产计划", action: "查看", description: "查看生产计划" },
  { code: "production_plan.create", module: "生产计划", action: "新增", description: "新增生产计划" },
  { code: "production_plan.update", module: "生产计划", action: "编辑", description: "编辑生产计划" },
  { code: "production_plan.confirm", module: "生产计划", action: "确认", description: "确认、完成或作废生产计划" },
  { code: "production_plan.delete", module: "生产计划", action: "删除", description: "删除生产计划" },
  { code: "inventory.view", module: "净菜库存", action: "查看", description: "查看库存与台账" },
  { code: "outbound_order.view", module: "出库单", action: "查看", description: "查看出库单" },
  { code: "outbound_order.create", module: "出库单", action: "新增", description: "新增出库单" },
  { code: "outbound_order.void", module: "出库单", action: "作废", description: "作废出库单并回滚" },
  { code: "sold_record.view", module: "销售回录", action: "查看", description: "查看销售回录" },
  { code: "sold_record.create", module: "销售回录", action: "录入", description: "录入销售数据" },

  { code: "purchase_order.view", module: "实际采购", action: "查看", description: "查看采购单、台账与汇总" },
  { code: "purchase_order.create", module: "实际采购", action: "新增", description: "新增采购单" },
  { code: "purchase_order.update", module: "实际采购", action: "编辑", description: "修订采购单" },
  { code: "purchase_order.void", module: "实际采购", action: "作废", description: "作废采购单" },
  { code: "purchase_order.restore", module: "实际采购", action: "撤销作废", description: "撤销采购单作废" },
  { code: "purchase_order.delete", module: "实际采购", action: "删除", description: "删除已作废采购单" },
  { code: "purchase_order.export", module: "实际采购", action: "导出", description: "导出采购数据" },

  { code: "user.view", module: "用户管理", action: "查看", description: "查看用户" },
  { code: "user.create", module: "用户管理", action: "新增", description: "新增用户" },
  { code: "user.update", module: "用户管理", action: "编辑", description: "编辑用户、角色与门店范围" },
  { code: "user.delete", module: "用户管理", action: "删除", description: "停用并移除用户" },
  { code: "role.view", module: "角色权限", action: "查看", description: "查看角色与权限矩阵" },
  { code: "role.create", module: "角色权限", action: "新增", description: "新增角色" },
  { code: "role.update", module: "角色权限", action: "编辑", description: "编辑角色与权限" },
  { code: "role.delete", module: "角色权限", action: "删除", description: "删除非系统角色" },
  { code: "agent_credential.view", module: "Agent 凭证", action: "查看", description: "查看 Agent 令牌" },
  { code: "agent_credential.create", module: "Agent 凭证", action: "签发", description: "签发 Agent 令牌" },
  { code: "agent_credential.update", module: "Agent 凭证", action: "编辑", description: "启停或调整 Agent 作用域" },
  { code: "agent_credential.revoke", module: "Agent 凭证", action: "吊销", description: "永久吊销 Agent 令牌" },
] as const;

export type PermissionCode = (typeof PERMISSION_DEFINITIONS)[number]["code"];

export const ALL_PERMISSION_CODES = PERMISSION_DEFINITIONS.map((item) => item.code);

const readOnlyModules = [
  "dashboard.view",
  "settings.view",
  "profile.view",
  "ingredient.view",
  "ingredient_category.view",
  "ingredient_type.view",
  "net_ingredient.view",
  "seasoning_product.view",
  "dish.view",
  "dish_category.view",
  "portion_profile.view",
  "net_packaging.view",
  "unit.view",
  "store.view",
  "supplier.view",
  "schedule.view",
  "production_plan.view",
  "inventory.view",
  "outbound_order.view",
  "sold_record.view",
] as const;

export const ROLE_PRESETS = [
  {
    code: "admin",
    name: "系统管理员",
    description: "系统最高权限，角色锁定不可降权",
    isSystem: true,
    permissions: ALL_PERMISSION_CODES,
  },
  {
    code: "operations",
    name: "业务运营",
    description: "主数据、采购、库存与出库运营",
    isSystem: true,
    permissions: [
      ...readOnlyModules,
      "system.upload",
      "ingredient.create", "ingredient.update", "ingredient.delete",
      "ingredient_category.create", "ingredient_category.update", "ingredient_category.delete",
      "ingredient_type.create", "ingredient_type.update", "ingredient_type.delete",
      "net_ingredient.create", "net_ingredient.update", "net_ingredient.delete",
      "seasoning_product.create", "seasoning_product.update", "seasoning_product.delete",
      "dish.create", "dish.update", "dish.delete", "dish.publish",
      "dish_category.create", "dish_category.update", "dish_category.delete",
      "portion_profile.create", "portion_profile.update", "portion_profile.delete",
      "net_packaging.create", "net_packaging.update", "net_packaging.delete",
      "unit.create", "unit.update", "unit.delete",
      "store.create", "store.update", "store.delete",
      "supplier.create", "supplier.update", "supplier.delete",
      "outbound_order.create", "outbound_order.void",
      "sold_record.create",
      "purchase_order.view", "purchase_order.create", "purchase_order.update",
      "purchase_order.void", "purchase_order.restore", "purchase_order.delete", "purchase_order.export",
    ],
  },
  {
    code: "chef",
    name: "厨师长",
    description: "全部业务模块默认开放（治理与系统权限默认关闭），可按需配置",
    isSystem: true,
    permissions: ALL_PERMISSION_CODES.filter(
      (code) =>
        code !== "system.admin" &&
        !code.startsWith("user.") &&
        !code.startsWith("role.") &&
        !code.startsWith("agent_credential.")
    ),
  },
  {
    code: "purchase",
    name: "采购",
    description: "采购录入、食材与供应商补全、采购查询导出",
    isSystem: true,
    permissions: [
      "profile.view",
      "ingredient.view", "ingredient.create",
      "ingredient_category.view", "ingredient_type.view",
      "unit.view", "store.view", "supplier.view", "supplier.create",
      "purchase_order.view", "purchase_order.create", "purchase_order.update", "purchase_order.export",
    ],
  },
  {
    code: "stockkeeper",
    name: "切配 / 库管",
    description: "生产执行、库存与出库",
    isSystem: false,
    permissions: [
      "dashboard.view", "profile.view",
      "ingredient.view", "ingredient_category.view", "ingredient_type.view",
      "net_ingredient.view", "seasoning_product.view", "dish.view",
      "schedule.view", "production_plan.view", "production_plan.confirm",
      "inventory.view", "outbound_order.view", "outbound_order.create", "outbound_order.void",
    ],
  },
  {
    code: "store_manager",
    name: "店长",
    description: "门店排程与销售查看",
    isSystem: false,
    permissions: [
      "dashboard.view", "profile.view", "dish.view", "schedule.view", "sold_record.view",
    ],
  },
] as const;

/** 新建角色未指定权限时的默认最小集（工作台 + 个人资料）；前后端唯一真源 */
export const DEFAULT_NEW_ROLE_PERMISSIONS: readonly string[] = [
  "dashboard.view",
  "profile.view",
] as const;

/**
 * 权限一致性规则：查看以外的动作（新增 / 编辑 / 删除 / 专项）必须连同所属模块的「查看」一起授予。
 * 没有「查看」动作的模块（如「系统」）不参与约束。返回存在问题的模块名列表（空数组 = 一致）。
 * 前端矩阵按同规则做勾选联动，服务端 PUT / POST 按本函数硬校验。
 */
export function findPermissionConsistencyIssues(
  codes: readonly string[],
  catalog: ReadonlyArray<{ code: string; module: string; action: string }> = PERMISSION_DEFINITIONS
): string[] {
  const moduleView = new Map<string, string>();
  for (const item of catalog) {
    if (item.action === "查看") moduleView.set(item.module, item.code);
  }
  const selected = new Set(codes);
  const issues = new Set<string>();
  for (const item of catalog) {
    if (item.action === "查看" || !selected.has(item.code)) continue;
    const viewCode = moduleView.get(item.module);
    if (viewCode && !selected.has(viewCode)) issues.add(item.module);
  }
  return [...issues];
}

export function isPermissionCode(value: string): value is PermissionCode {
  return (ALL_PERMISSION_CODES as readonly string[]).includes(value);
}
