import "dotenv/config";
import { PrismaMariaDb } from "@prisma/adapter-mariadb";
import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";
import { PERMISSION_DEFINITIONS, ROLE_PRESETS } from "../lib/shared/permissions";

const adapter = new PrismaMariaDb(process.env.DATABASE_URL || "");
const prisma = new PrismaClient({ adapter });

async function main() {
  // 0. RBAC 基线：权限目录只补缺失；预置角色只在不存在时创建。
  //    已存在角色的权限矩阵是运营配置，seed 不得覆盖。
  await prisma.permission.createMany({
    data: PERMISSION_DEFINITIONS.map((item) => ({
      code: item.code,
      module: item.module,
      action: item.action,
      description: item.description,
    })),
    skipDuplicates: true,
  });
  const permissionRows = await prisma.permission.findMany({
    select: { id: true, code: true },
  });
  const permissionIdByCode = new Map(permissionRows.map((row) => [row.code, row.id]));

  for (const preset of ROLE_PRESETS) {
    const existing = await prisma.role.findUnique({ where: { code: preset.code } });
    if (existing) continue;
    const role = await prisma.role.create({
      data: {
        code: preset.code,
        name: preset.name,
        description: preset.description,
        isSystem: preset.isSystem,
      },
    });
    const rows = preset.permissions
      .map((code) => permissionIdByCode.get(code))
      .filter((id): id is number => id != null)
      .map((permissionId) => ({ roleId: role.id, permissionId }));
    if (rows.length > 0) await prisma.rolePermission.createMany({ data: rows, skipDuplicates: true });
  }

  // 旧用户角色回填：只写 role_id，不改旧 role 快照，也不覆盖已有 roleId。
  const legacyRoleNames = new Map<string, string>(ROLE_PRESETS.map((role) => [role.name, role.code]));
  const usersNeedingRole = await prisma.user.findMany({
    where: { roleId: null, role: { not: null } },
    select: { id: true, role: true },
  });
  for (const user of usersNeedingRole) {
    const roleCode = user.role ? legacyRoleNames.get(user.role) : null;
    if (!roleCode) continue;
    const role = await prisma.role.findUnique({ where: { code: roleCode }, select: { id: true } });
    if (role) await prisma.user.update({ where: { id: user.id }, data: { roleId: role.id } });
  }

  // 存量 Agent 令牌回填当前已开放能力；新令牌必须显式选择作用域。
  const legacyAgentPermissions = [
    "ingredient.view",
    "ingredient.create",
    "ingredient.update",
    "ingredient_category.view",
    "ingredient_type.view",
  ];
  const credentials = await prisma.agentCredential.findMany({
    select: { id: true, permissions: { select: { permissionId: true }, take: 1 } },
  });
  for (const credential of credentials) {
    if (credential.permissions.length > 0) continue;
    const rows = legacyAgentPermissions
      .map((code) => permissionIdByCode.get(code))
      .filter((id): id is number => id != null)
      .map((permissionId) => ({ credentialId: credential.id, permissionId }));
    if (rows.length > 0) {
      await prisma.agentCredentialPermission.createMany({ data: rows, skipDuplicates: true });
    }
  }

  // 1. 菜品类别（仅空表初始化——类别是运营数据，设置页增删改；
  //     skipDuplicates 会在业务删除后每次部署重建旧行，2026-12-01 收敛）
  const dishCategoryCount = await prisma.dishCategory.count();
  if (dishCategoryCount === 0) {
    const dishCategories = [
      { code: "PORK", name: "猪肉类", description: "" },
      { code: "BEEF", name: "牛肉类", description: "" },
      { code: "MUTTON", name: "羊肉类", description: "" },
      { code: "CHICKEN", name: "鸡肉类", description: "" },
      { code: "DUCK", name: "鸭肉类", description: "" },
      { code: "EGG", name: "蛋品类", description: "" },
      { code: "PERCH", name: "鲈鱼类", description: "" },
      { code: "GRASS", name: "草鱼类", description: "" },
      { code: "CRUCIAN", name: "鲫鱼类", description: "" },
      { code: "WUCHANG", name: "武昌鱼类", description: "" },
      { code: "BLACK", name: "黑鱼类", description: "" },
      { code: "HAIRTAIL", name: "带鱼类", description: "" },
      { code: "YELLOW", name: "黄鱼类", description: "" },
      { code: "SHRIMP", name: "虾类", description: "" },
      { code: "SPECIAL", name: "特色菜", description: "" },
      { code: "TOFU", name: "豆制品", description: "" },
      { code: "MUSHROOM", name: "菌菇类", description: "" },
      { code: "VEGETABLE", name: "蔬菜类", description: "" },
      { code: "SOUP", name: "汤类", description: "" },
    ];
    await prisma.dishCategory.createMany({ data: dishCategories });
  }

  // 1.5 份量档案：单人份为基本单元（锁定，固定首行）；场景份量 = 单人份 × 倍率
  //     仅空表初始化——份量是运营数据，按标签补缺失会在改名/删除后每次部署重建旧行
  const portionProfileCount = await prisma.portionProfile.count();
  if (portionProfileCount === 0) {
    await prisma.portionProfile.createMany({
      data: [
        { portion: "单人份", scenario: "单人份", multiplier: 1, isBase: true, sortOrder: 0 },
        { portion: "社区1份", scenario: "社区家庭", multiplier: 2, isBase: false, sortOrder: 1 },
        { portion: "单人份*10", scenario: "食堂团餐", multiplier: 10, isBase: false, sortOrder: 2 },
      ],
    });
  }

  // 2. 食材一级分类（仅空表初始化——分类是运营数据，设置页增删改；
  //     物理删除 + skipDuplicates 的组合曾导致每次部署复活已删分类，2026-12-01 收敛）
  const l1Count = await prisma.ingredientCategoryL1.count();
  if (l1Count === 0) {
    const l1Categories = [
      { code: "VEG", name: "蔬菜" },
      { code: "MEA", name: "畜肉" },
      { code: "POU", name: "禽蛋" },
      { code: "AQU", name: "水产" },
      { code: "DRY", name: "干货" },
      { code: "BEA", name: "豆制品" },
      { code: "PRC", name: "加工制品" },
      { code: "GRA", name: "米面粮油" },
    ];
    await prisma.ingredientCategoryL1.createMany({ data: l1Categories });
  }

  // 3. 食材二级分类（仅空表初始化，口径同上）
  const l2Count = await prisma.ingredientCategoryL2.count();
  if (l2Count === 0) {
    const l2Categories = [
    { code: "VEG-LEF", name: "叶菜", parentCode: "VEG", description: "" },
    { code: "VEG-ROT", name: "根茎菜", parentCode: "VEG", description: "" },
    { code: "VEG-FRU", name: "瓜果菜", parentCode: "VEG", description: "" },
    { code: "VEG-BEA", name: "豆类蔬菜", parentCode: "VEG", description: "" },
    { code: "VEG-MUS", name: "菌菇", parentCode: "VEG", description: "" },
    { code: "MEA-POR", name: "猪肉", parentCode: "MEA", description: "" },
    { code: "MEA-BEE", name: "牛肉", parentCode: "MEA", description: "" },
    { code: "MEA-MUT", name: "羊肉", parentCode: "MEA", description: "" },
    { code: "POU-CHI", name: "鸡肉", parentCode: "POU", description: "" },
    { code: "POU-DUC", name: "鸭肉", parentCode: "POU", description: "" },
    { code: "POU-EGG", name: "蛋类", parentCode: "POU", description: "" },
    { code: "AQU-FIS", name: "鱼类", parentCode: "AQU", description: "" },
    { code: "AQU-SHR", name: "虾类", parentCode: "AQU", description: "" },
    { code: "AQU-SHE", name: "贝类", parentCode: "AQU", description: "" },
    { code: "DRY-MUS", name: "菌菇干货", parentCode: "DRY", description: "" },
    { code: "DRY-SEA", name: "海味干货", parentCode: "DRY", description: "" },
    { code: "DRY-MIS", name: "杂项干货", parentCode: "DRY", description: "" },
    { code: "BEA-TOFU", name: "豆腐", parentCode: "BEA", description: "" },
    { code: "BEA-SOY", name: "豆制品", parentCode: "BEA", description: "" },
    { code: "PRC-SAU", name: "酱腌菜", parentCode: "PRC", description: "" },
    { code: "PRC-FRO", name: "速冻食品", parentCode: "PRC", description: "" },
    { code: "GRA-RIC", name: "米", parentCode: "GRA", description: "" },
    { code: "GRA-FLO", name: "面", parentCode: "GRA", description: "" },
    { code: "GRA-OIL", name: "油", parentCode: "GRA", description: "" },
    // 调味品/香料不挂本食材树，归类走类型字典（见下方 3.1）
    // 小料一级分类 MIN 已随小料并入净料移除（2026-11-28）
    ];
    await prisma.ingredientCategoryL2.createMany({ data: l2Categories });
  }

  // 3.1 调味品/香料两级分类（2026-11-30）：
  //     现有五类作为一级分类，每个一级自动带系统“未细分”二级；
  //     不预置任何正式二级，业务在设置页按实际口径维护。
  //     仅一级表为空时初始化，运营删除/改名后部署不得重建。
  const typeL1Count = await prisma.ingredientTypeL1.count();
  if (typeL1Count === 0) {
    await prisma.$transaction(async (tx) => {
      const l1Rows = [
        { code: "SEA-01", domain: "seasoning", name: "单品调料", description: "单一品种的调味原料（如盐、糖、味精、生抽）", sortOrder: 1 },
        { code: "SEA-02", domain: "seasoning", name: "复合调料", description: "多种原料复配的调味粉/汁（如十三香、椒盐、卤水汁）", sortOrder: 2 },
        { code: "SEA-03", domain: "seasoning", name: "成品酱料", description: "开袋即用的成品酱（如豆瓣酱、甜面酱、番茄酱）", sortOrder: 3 },
        { code: "SPI-01", domain: "spice", name: "东方香料", description: "中式烹饪常用香料（如八角、桂皮、花椒、香叶）", sortOrder: 1 },
        { code: "SPI-02", domain: "spice", name: "西方香料", description: "西式烹饪常用香料（如迷迭香、百里香、罗勒）", sortOrder: 2 },
      ];
      await tx.ingredientTypeL1.createMany({ data: l1Rows });
      const createdL1 = await tx.ingredientTypeL1.findMany({
        select: { id: true, code: true },
      });
      await tx.ingredientTypeL2.createMany({
        data: createdL1.map((row) => ({
          parentId: row.id,
          code: `${row.code}-001`,
          name: "未细分",
          description: "历史数据迁移占位；请尽快归入正式二级分类",
          isSystem: true,
          sortOrder: 2147483647,
        })),
      });
    });
  }

  // 4. 单位（重量类必须带 gramsPerUnit）
  //    只补缺失，不覆盖：运营在生产上调整过的换算系数（如「斤」改 490g）必须原样保留，
  //    否则每次部署都会被静默改回字典基线。仅当单位已存在但系数为空时才补齐。
  // 中英文别名均收录：规格文本里 g/kg 与 克/千克 同样常见，缺别名会导致换算中断
  const units = [
    { name: "斤", category: "weight", gramsPerUnit: 500 },
    { name: "公斤", category: "weight", gramsPerUnit: 1000 },
    { name: "千克", category: "weight", gramsPerUnit: 1000 },
    { name: "kg", category: "weight", gramsPerUnit: 1000 },
    { name: "克", category: "weight", gramsPerUnit: 1 },
    { name: "g", category: "weight", gramsPerUnit: 1 },
    { name: "两", category: "weight", gramsPerUnit: 50 },
    { name: "升", category: "volume", gramsPerUnit: null },
    { name: "毫升", category: "volume", gramsPerUnit: null },
    { name: "个", category: "count", gramsPerUnit: null },
    { name: "包", category: "count", gramsPerUnit: null },
    { name: "瓶", category: "count", gramsPerUnit: null },
    { name: "袋", category: "count", gramsPerUnit: null },
    { name: "箱", category: "count", gramsPerUnit: null },
    { name: "件", category: "count", gramsPerUnit: null },
    { name: "条", category: "count", gramsPerUnit: null },
    { name: "根", category: "count", gramsPerUnit: null },
    { name: "只", category: "count", gramsPerUnit: null },
    { name: "把", category: "count", gramsPerUnit: null },
  ];
  for (const u of units) {
    const existing = await prisma.unit.findUnique({ where: { name: u.name } });
    if (!existing) {
      await prisma.unit.create({ data: u });
      continue;
    }
    // 老库遗留：单位存在但换算系数为空时补齐；已有值一律以生产为准
    if (existing.gramsPerUnit == null && u.gramsPerUnit != null) {
      await prisma.unit.update({
        where: { name: u.name },
        data: { category: u.category, gramsPerUnit: u.gramsPerUnit },
      });
    }
  }

  // 5. 门店（工作台多门店切换；预置两家）
  const stores = [
    { code: "ST-0001", name: "新金食堂", isSystem: true },
    { code: "ST-0002", name: "明天吃啥首店", isSystem: true },
  ];
  for (const s of stores) {
    // 只在缺失时创建，不覆盖运营调整过的门店编码、系统标记与启用状态
    // （code 与 name 都有唯一约束，按两者任一命中即视为已存在）
    const existing = await prisma.store.findFirst({
      where: { OR: [{ name: s.name }, { code: s.code }] },
    });
    if (!existing) {
      await prisma.store.create({ data: s });
    }
  }

  // 6. 净菜包装基线：录入/转化净料时可直接选用
  //    只在缺失时创建；不复活运营主动停用或软删除的包装。
  const basePackaging = { name: "密封袋", size: "50cm×40cm" };
  const existingPackaging = await prisma.netPackaging.findUnique({
    where: { name_size: basePackaging },
  });
  if (!existingPackaging) {
    await prisma.netPackaging.create({ data: { ...basePackaging, isActive: true } });
  }

  // 7. 首次管理员：只在空库创建，绝不覆盖现网已有账号、密码或角色。
  const existingUserCount = await prisma.user.count({ where: { deletedAt: null } });
  if (existingUserCount === 0) {
    const username = process.env.INITIAL_ADMIN_USERNAME?.trim() || "admin";
    const password = process.env.INITIAL_ADMIN_PASSWORD?.trim();
    const name = process.env.INITIAL_ADMIN_NAME?.trim() || "管理员";
    if (!password || password.length < 10) {
      throw new Error("空库首次部署必须设置至少 10 位的 INITIAL_ADMIN_PASSWORD");
    }
    const adminRole = await prisma.role.findUnique({ where: { code: "admin" }, select: { id: true } });
    await prisma.user.create({
      data: {
        username,
        password: await bcrypt.hash(password, 10),
        name,
        role: "系统管理员",
        roleId: adminRole?.id,
      },
    });
  }

  console.log("Seed completed.");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
