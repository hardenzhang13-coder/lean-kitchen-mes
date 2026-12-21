import type { PermissionCode } from "@/lib/shared/permissions";

export type PermissionResponsibilityKey =
  | "purchase"
  | "suppliers_ingredients"
  | "inventory_outbound"
  | "scheduling_production"
  | "dishes_recipes"
  | "master_data"
  | "organization"
  | "workspace"
  | "sensitive";

export interface PermissionPresentationItem {
  code: PermissionCode;
  label: string;
  shortLabel: string;
  description: string;
  /** 仅保留在数据模型中，不在普通角色配置界面展示。 */
  hidden?: boolean;
}

export interface PermissionResponsibilityGroup {
  key: PermissionResponsibilityKey;
  label: string;
  description: string;
  sensitive?: boolean;
  items: readonly PermissionPresentationItem[];
}

export const PERMISSION_RESPONSIBILITY_GROUPS = [
  {
    key: "purchase",
    label: "采购工作",
    description: "采购单录入、修订、查询与导出。",
    items: [
      {
        code: "purchase_order.view",
        label: "查看采购单、台账与汇总",
        shortLabel: "查看",
        description: "查看采购记录、明细分页台账和汇总数据。",
      },
      {
        code: "purchase_order.create",
        label: "新增采购单",
        shortLabel: "新增",
        description: "选择供应商和原料，录入实际采购结果。",
      },
      {
        code: "purchase_order.update",
        label: "修改采购单",
        shortLabel: "修改",
        description: "修订未作废采购单，并保留修订记录。",
      },
      {
        code: "purchase_order.export",
        label: "导出采购数据",
        shortLabel: "导出",
        description: "按当前筛选范围导出采购台账。",
      },
    ],
  },
  {
    key: "suppliers_ingredients",
    label: "供应商与原料",
    description: "维护采购所需的供应商和原料档案。",
    items: [
      {
        code: "ingredient.view",
        label: "查看原料档案",
        shortLabel: "查看原料",
        description: "查看食材、调味品和香料档案。",
      },
      {
        code: "ingredient.create",
        label: "新增原料档案",
        shortLabel: "新增原料",
        description: "采购过程中补建缺失原料。",
      },
      {
        code: "ingredient.update",
        label: "修改原料档案",
        shortLabel: "修改原料",
        description: "维护原料分类、规格、价格和出成率等信息。",
      },
      {
        code: "supplier.view",
        label: "查看供应商",
        shortLabel: "查看供应商",
        description: "查看供应商档案与供货信息。",
      },
      {
        code: "supplier.create",
        label: "新增供应商",
        shortLabel: "新增供应商",
        description: "采购过程中补建缺失供应商。",
      },
      {
        code: "supplier.update",
        label: "修改供应商",
        shortLabel: "修改供应商",
        description: "维护供应商联系方式和供货信息。",
      },
    ],
  },
  {
    key: "inventory_outbound",
    label: "库存与出库",
    description: "查看净菜库存，处理门店出库。",
    items: [
      {
        code: "inventory.view",
        label: "查看净菜库存与台账",
        shortLabel: "查看库存",
        description: "查看净菜当前库存和出入库流水。",
      },
      {
        code: "outbound_order.view",
        label: "查看出库单",
        shortLabel: "查看出库单",
        description: "查看门店出库记录和明细。",
      },
      {
        code: "outbound_order.create",
        label: "新增出库单",
        shortLabel: "新增出库单",
        description: "按排程、切配批次或手工方式创建出库单。",
      },
    ],
  },
  {
    key: "scheduling_production",
    label: "排程与生产",
    description: "排菜、切配计划、生产确认与销售回录。",
    items: [
      {
        code: "schedule.view",
        label: "查看排程",
        shortLabel: "查看排程",
        description: "查看菜品排程、切配工单和采购计划。",
      },
      {
        code: "schedule.create",
        label: "新增排程",
        shortLabel: "新增排程",
        description: "选择门店、日期和菜品创建排程。",
      },
      {
        code: "schedule.update",
        label: "修改排程",
        shortLabel: "修改排程",
        description: "调整排程菜单、份数和生产日期。",
      },
      {
        code: "schedule.confirm",
        label: "确认或作废排程",
        shortLabel: "确认排程",
        description: "确认排程进入生产准备，或作废进行中的排程。",
      },
      {
        code: "production_plan.view",
        label: "查看生产计划",
        shortLabel: "查看生产计划",
        description: "查看切配计划、采购汇总和生产进度。",
      },
      {
        code: "production_plan.create",
        label: "新增生产计划",
        shortLabel: "新增生产计划",
        description: "选择排程或手工创建切配计划。",
      },
      {
        code: "production_plan.update",
        label: "修改生产计划",
        shortLabel: "修改生产计划",
        description: "调整计划切配份数和手工净菜行。",
      },
      {
        code: "production_plan.confirm",
        label: "确认、完成或作废生产计划",
        shortLabel: "生产确认",
        description: "确认计划、完成生产入库，或作废计划。",
      },
      {
        code: "sold_record.view",
        label: "查看销售回录",
        shortLabel: "查看销售",
        description: "查看门店销售回录和售卖情况。",
      },
      {
        code: "sold_record.create",
        label: "录入销售数据",
        shortLabel: "录入销售",
        description: "录入门店实际销售数据。",
      },
    ],
  },
  {
    key: "dishes_recipes",
    label: "菜品与配方",
    description: "维护菜品、配方、净料和调料产物。",
    items: [
      {
        code: "dish.view",
        label: "查看菜品与配方",
        shortLabel: "查看菜品",
        description: "查看菜品基础信息、BOM 和加工流程。",
      },
      {
        code: "dish.create",
        label: "新增菜品",
        shortLabel: "新增菜品",
        description: "创建菜品并维护配方和加工流程。",
      },
      {
        code: "dish.update",
        label: "修改菜品与配方",
        shortLabel: "修改菜品",
        description: "维护菜品基础信息、BOM 和加工流程。",
      },
      {
        code: "dish.publish",
        label: "发布或停用菜品",
        shortLabel: "发布菜品",
        description: "控制菜品是否可用于新建排程。",
      },
      {
        code: "net_ingredient.view",
        label: "查看净料档案",
        shortLabel: "查看净料",
        description: "查看净料规格、价格和封装信息。",
      },
      {
        code: "net_ingredient.create",
        label: "新增净料档案",
        shortLabel: "新增净料",
        description: "从原料转化或新增净料档案。",
      },
      {
        code: "net_ingredient.update",
        label: "修改净料档案",
        shortLabel: "修改净料",
        description: "维护净料规格、价格和封装信息。",
      },
      {
        code: "seasoning_product.view",
        label: "查看调料产物",
        shortLabel: "查看调料",
        description: "查看调味品和香料转化后的标准产物。",
      },
      {
        code: "seasoning_product.create",
        label: "新增调料产物",
        shortLabel: "新增调料",
        description: "从调味品或香料转化生成标准产物。",
      },
      {
        code: "seasoning_product.update",
        label: "修改调料产物",
        shortLabel: "修改调料",
        description: "维护调料产物规格、出成率和价格。",
      },
      {
        code: "dish_category.view",
        label: "查看菜品类别",
        shortLabel: "查看菜品类别",
        description: "查看菜品分类字典。",
      },
      {
        code: "dish_category.create",
        label: "新增菜品类别",
        shortLabel: "新增菜品类别",
        description: "新增菜品分类。",
      },
      {
        code: "dish_category.update",
        label: "修改菜品类别",
        shortLabel: "修改菜品类别",
        description: "调整菜品分类名称和排序。",
      },
    ],
  },
  {
    key: "master_data",
    label: "基础数据",
    description: "分类、份量、包装、单位与门店字典。",
    items: [
      {
        code: "ingredient_category.view",
        label: "查看食材分类",
        shortLabel: "查看食材分类",
        description: "查看食材三级分类树。",
      },
      {
        code: "ingredient_category.create",
        label: "新增食材分类",
        shortLabel: "新增食材分类",
        description: "新增食材分类节点。",
      },
      {
        code: "ingredient_category.update",
        label: "修改食材分类",
        shortLabel: "修改食材分类",
        description: "调整食材分类名称、层级和排序。",
      },
      {
        code: "ingredient_type.view",
        label: "查看调味品与香料类型",
        shortLabel: "查看原料类型",
        description: "查看调味品和香料类型字典。",
      },
      {
        code: "ingredient_type.create",
        label: "新增调味品与香料类型",
        shortLabel: "新增原料类型",
        description: "新增调味品或香料分类。",
      },
      {
        code: "ingredient_type.update",
        label: "修改调味品与香料类型",
        shortLabel: "修改原料类型",
        description: "调整原料类型名称和排序。",
      },
      {
        code: "portion_profile.view",
        label: "查看份量档案",
        shortLabel: "查看份量",
        description: "查看场景份量和计算倍率。",
      },
      {
        code: "portion_profile.create",
        label: "新增份量档案",
        shortLabel: "新增份量",
        description: "新增场景份量。",
      },
      {
        code: "portion_profile.update",
        label: "修改份量档案",
        shortLabel: "修改份量",
        description: "调整份量名称、排序和倍率。",
      },
      {
        code: "net_packaging.view",
        label: "查看净菜包装",
        shortLabel: "查看包装",
        description: "查看净料封装规格。",
      },
      {
        code: "net_packaging.create",
        label: "新增净菜包装",
        shortLabel: "新增包装",
        description: "新增净料封装规格。",
      },
      {
        code: "net_packaging.update",
        label: "修改净菜包装",
        shortLabel: "修改包装",
        description: "调整净料封装规格。",
      },
      {
        code: "unit.view",
        label: "查看单位",
        shortLabel: "查看单位",
        description: "查看计量单位与换算系数。",
      },
      {
        code: "unit.create",
        label: "新增单位",
        shortLabel: "新增单位",
        description: "新增计量单位。",
      },
      {
        code: "unit.update",
        label: "修改单位",
        shortLabel: "修改单位",
        description: "调整单位分类和换算系数。",
      },
      {
        code: "store.view",
        label: "查看门店",
        shortLabel: "查看门店",
        description: "查看门店档案和生产场景。",
      },
      {
        code: "store.create",
        label: "新增门店",
        shortLabel: "新增门店",
        description: "新增门店档案。",
      },
      {
        code: "store.update",
        label: "修改门店",
        shortLabel: "修改门店",
        description: "维护门店名称、状态和营业价。",
      },
    ],
  },
  {
    key: "organization",
    label: "组织与权限",
    description: "管理用户、角色和 Agent 令牌。",
    items: [
      {
        code: "user.view",
        label: "查看用户",
        shortLabel: "查看用户",
        description: "查看用户账号、角色和门店范围。",
      },
      {
        code: "user.create",
        label: "新增用户",
        shortLabel: "新增用户",
        description: "创建用户账号并分配角色和门店范围。",
      },
      {
        code: "role.view",
        label: "查看角色权限",
        shortLabel: "查看角色",
        description: "查看角色列表和权限配置。",
      },
      {
        code: "role.create",
        label: "新增角色",
        shortLabel: "新增角色",
        description: "从相近岗位创建新角色。",
      },
      {
        code: "agent_credential.view",
        label: "查看 Agent 令牌",
        shortLabel: "查看令牌",
        description: "查看 Agent 令牌、绑定用户和作用域。",
      },
      {
        code: "agent_credential.create",
        label: "签发 Agent 令牌",
        shortLabel: "签发令牌",
        description: "为指定用户签发受限作用域令牌。",
      },
    ],
  },
  {
    key: "workspace",
    label: "工作台与个人设置",
    description: "工作台、设置首页、个人资料和文件上传。",
    items: [
      {
        code: "dashboard.view",
        label: "查看工作台与周计划",
        shortLabel: "查看工作台",
        description: "查看工作台周视图和业务计划。",
      },
      {
        code: "settings.view",
        label: "进入设置首页",
        shortLabel: "进入设置",
        description: "进入设置首页查看可用配置入口。",
      },
      {
        code: "profile.view",
        label: "查看个人资料",
        shortLabel: "个人资料",
        description: "查看个人账号信息。",
      },
      {
        code: "system.upload",
        label: "上传文件",
        shortLabel: "上传文件",
        description: "上传业务文件。",
      },
    ],
  },
  {
    key: "sensitive",
    label: "敏感操作",
    description: "会改变授权、删除数据或影响其他用户的操作。",
    sensitive: true,
    items: [
      {
        code: "ingredient.delete",
        label: "删除原料档案",
        shortLabel: "删除原料",
        description: "软删除未被业务引用的原料档案。",
      },
      {
        code: "ingredient_category.delete",
        label: "删除食材分类",
        shortLabel: "删除食材分类",
        description: "删除未被引用的食材分类节点。",
      },
      {
        code: "ingredient_type.delete",
        label: "删除调味品与香料类型",
        shortLabel: "删除原料类型",
        description: "删除未被引用的原料类型。",
      },
      {
        code: "net_ingredient.delete",
        label: "删除净料档案",
        shortLabel: "删除净料",
        description: "软删除未被菜品或单据引用的净料档案。",
      },
      {
        code: "seasoning_product.delete",
        label: "删除调料产物",
        shortLabel: "删除调料",
        description: "软删除未被菜品引用的调料产物。",
      },
      {
        code: "dish.delete",
        label: "删除菜品",
        shortLabel: "删除菜品",
        description: "软删除菜品档案。",
      },
      {
        code: "dish_category.delete",
        label: "删除菜品类别",
        shortLabel: "删除菜品类别",
        description: "删除未被菜品引用的菜品类别。",
      },
      {
        code: "portion_profile.delete",
        label: "删除份量档案",
        shortLabel: "删除份量",
        description: "删除未被业务引用的份量档案。",
      },
      {
        code: "net_packaging.delete",
        label: "删除净菜包装",
        shortLabel: "删除包装",
        description: "删除未被净料引用的包装档案。",
      },
      {
        code: "unit.delete",
        label: "删除单位",
        shortLabel: "删除单位",
        description: "删除未被业务引用的单位。",
      },
      {
        code: "store.delete",
        label: "删除门店",
        shortLabel: "删除门店",
        description: "删除未被业务引用的门店档案。",
      },
      {
        code: "supplier.delete",
        label: "删除供应商",
        shortLabel: "删除供应商",
        description: "删除未被采购记录引用的供应商。",
      },
      {
        code: "schedule.delete",
        label: "删除排程",
        shortLabel: "删除排程",
        description: "删除排程记录。",
      },
      {
        code: "production_plan.delete",
        label: "删除生产计划",
        shortLabel: "删除生产计划",
        description: "删除生产计划记录。",
      },
      {
        code: "outbound_order.void",
        label: "作废出库单",
        shortLabel: "作废出库单",
        description: "作废出库单并回滚库存。",
      },
      {
        code: "purchase_order.void",
        label: "作废采购单",
        shortLabel: "作废采购单",
        description: "作废后保留历史记录，可撤销作废。",
      },
      {
        code: "purchase_order.restore",
        label: "撤销采购单作废",
        shortLabel: "撤销作废",
        description: "恢复已作废采购单的正常状态。",
      },
      {
        code: "purchase_order.delete",
        label: "删除已作废采购单",
        shortLabel: "删除采购单",
        description: "仅删除已作废单据，正常采购单不可删除。",
      },
      {
        code: "user.update",
        label: "修改用户、角色与门店范围",
        shortLabel: "调整用户授权",
        description: "修改用户账号、角色和门店数据范围。",
      },
      {
        code: "user.delete",
        label: "停用并移除用户",
        shortLabel: "停用用户",
        description: "停用用户账号并移出列表，历史审计记录保留。",
      },
      {
        code: "role.update",
        label: "修改角色信息与权限",
        shortLabel: "调整角色权限",
        description: "修改角色名称、说明、状态和权限配置。",
      },
      {
        code: "role.delete",
        label: "删除角色",
        shortLabel: "删除角色",
        description: "删除未被用户绑定的自定义角色。",
      },
      {
        code: "agent_credential.update",
        label: "调整 Agent 令牌作用域或状态",
        shortLabel: "调整令牌",
        description: "修改令牌作用域，或停用、启用令牌。",
      },
      {
        code: "agent_credential.revoke",
        label: "吊销 Agent 令牌",
        shortLabel: "吊销令牌",
        description: "永久吊销令牌，吊销后不可恢复。",
      },
      {
        code: "system.admin",
        label: "管理系统级能力",
        shortLabel: "系统管理",
        description: "未登记路由和系统级能力，仅限系统管理员固有持有。",
        hidden: true,
      },
    ],
  },
] as const satisfies readonly PermissionResponsibilityGroup[];

const presentationByCode = new Map<string, PermissionPresentationItem>(
  PERMISSION_RESPONSIBILITY_GROUPS.flatMap((group) =>
    group.items.map((item) => [item.code, item] as const)
  )
);

export function getPermissionPresentation(code: string): PermissionPresentationItem | null {
  return presentationByCode.get(code) ?? null;
}

export function getPermissionResponsibilityGroups(
  permissions: readonly { code: string }[]
): PermissionResponsibilityGroup[] {
  const availableCodes = new Set(permissions.map((item) => item.code));
  return PERMISSION_RESPONSIBILITY_GROUPS.map((group) => ({
    ...group,
    items: group.items.filter((item) => availableCodes.has(item.code)),
  })).filter((group) => group.items.length > 0);
}
