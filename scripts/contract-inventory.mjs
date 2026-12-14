import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import ts from "typescript";

const root = process.cwd();
const outputDir = path.join(root, "docs", "contracts");
fs.mkdirSync(outputDir, { recursive: true });
const gitSha = execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim();

function walk(directory) {
  return fs.readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    if (["node_modules", "__tests__", ".next"].includes(entry.name)) return [];
    const filename = path.join(directory, entry.name);
    return entry.isDirectory() ? walk(filename) : [filename];
  });
}

function read(filename) {
  return fs.readFileSync(filename, "utf8");
}

function parse(filename) {
  return ts.createSourceFile(filename, read(filename), ts.ScriptTarget.Latest, true);
}

function routePath(filename) {
  return filename
    .replace(/^app[/\\]api[/\\]/, "")
    .replace(/[/\\]route\.ts$/, "")
    .replaceAll("\\", "/")
    .replace(/\[id\]/g, ":id");
}

function pageRoute(filename) {
  return filename
    .replace(/^app[/\\]/, "")
    .replace(/[/\\]page\.tsx$/, "")
    .replaceAll("\\", "/")
    .replace(/\[id\]/g, ":id")
    .replace(/^$/, "/");
}

function exportedNames(sourceFile) {
  const names = [];
  for (const statement of sourceFile.statements) {
    const modifiers = ts.canHaveModifiers(statement) ? ts.getModifiers(statement) : undefined;
    if (!modifiers?.some((modifier) => modifier.kind === ts.SyntaxKind.ExportKeyword)) continue;
    if (ts.isFunctionDeclaration(statement) || ts.isClassDeclaration(statement) || ts.isInterfaceDeclaration(statement) || ts.isTypeAliasDeclaration(statement)) {
      if (statement.name) names.push(statement.name.text);
    } else if (ts.isVariableStatement(statement)) {
      for (const declaration of statement.declarationList.declarations) {
        if (ts.isIdentifier(declaration.name)) names.push(declaration.name.text);
      }
    } else if (ts.isExportDeclaration(statement) && statement.exportClause && ts.isNamedExports(statement.exportClause)) {
      for (const element of statement.exportClause.elements) names.push(element.name.text);
    }
  }
  return names;
}

function has(source, pattern) {
  return pattern.test(source);
}

function mdCell(value) {
  return String(value ?? "").replaceAll("|", "\\|").replaceAll("\n", " ");
}

function writeTable(filename, title, headers, rows) {
  const lines = [
    `# ${title}`,
    "",
    `> 快照基线：\`${gitSha}\`；由代码扫描生成，不作为长期手维护文档。`,
    "",
    `| ${headers.join(" | ")} |`,
    `| ${headers.map(() => "---").join(" | ")} |`,
    ...rows.map((row) => `| ${row.map(mdCell).join(" | ")} |`),
    "",
  ];
  fs.writeFileSync(path.join(outputDir, filename), lines.join("\n"));
}

const apiFiles = walk(path.join(root, "app", "api")).filter((file) => file.endsWith("route.ts")).sort();
const apiRows = apiFiles.map((filename) => {
  const source = read(filename);
  const sourceFile = parse(filename);
  const methods = exportedNames(sourceFile).filter((name) => ["GET", "POST", "PUT", "PATCH", "DELETE", "HEAD", "OPTIONS"].includes(name));
  const schemas = [...source.matchAll(/from "@\/lib\/server\/schemas\/([^"]+)"/g)].map((match) => match[1]);
  const response = [];
  if (has(source, /\bpaginated\s*\(/)) response.push("paginated");
  if (has(source, /\b(?:success|created)\s*\(/)) response.push("success/created");
  if (has(source, /NextResponse\.json\s*\(/)) response.push("raw NextResponse.json");
  return [
    routePath(path.relative(root, filename)),
    methods.join(", ") || "—",
    has(source, /validate(?:Body|Query)\s*\(/) ? "是" : "否",
    has(source, /logOperation\s*\(/) ? "是" : "否",
    response.join(" + ") || "其他",
    schemas.join(", ") || "—",
    has(source, /\$transaction\s*\(/) ? "是" : "否",
  ];
});
writeTable(
  "api-inventory-v1.md",
  "API 契约盘点 v1",
  ["路由", "方法", "统一校验", "操作日志", "响应形态", "Schema", "事务"],
  apiRows
);

const pageFiles = walk(path.join(root, "app")).filter((file) => file.endsWith("page.tsx")).sort();
const pageRows = pageFiles.map((filename) => {
  const source = read(filename);
  const flags = [];
  if (has(source, /PageShell/)) flags.push("PageShell");
  if (has(source, /PageHeader/)) flags.push("PageHeader");
  if (has(source, /SimpleListPage/)) flags.push("SimpleListPage");
  if (has(source, /DataTable/)) flags.push("DataTable");
  if (has(source, /Record(?:Dialog|Sheet)/)) flags.push("Record*");
  if (has(source, /WorkbenchDialog/)) flags.push("WorkbenchDialog");
  if (/(?:print|labels)/.test(filename)) flags.push("打印/标签");
  return [
    pageRoute(path.relative(root, filename)),
    source.startsWith('"use client"') ? "客户端" : "服务端/混合",
    has(source, /getCurrentUser|verifySession/) ? "是" : "否",
    flags.join(", ") || "自定义骨架",
  ];
});
writeTable(
  "page-inventory-v1.md",
  "页面契约盘点 v1",
  ["路由", "渲染模式", "直接读取会话", "标准件使用"],
  pageRows
);

const appFiles = walk(path.join(root, "app")).filter((file) => /\.tsx?$/.test(file));
const importTargets = new Map();
const uiKitImports = new Set();
for (const filename of appFiles) {
  const sourceFile = parse(filename);
  for (const statement of sourceFile.statements) {
    if (!ts.isImportDeclaration(statement) || !ts.isStringLiteral(statement.moduleSpecifier)) continue;
    const specifier = statement.moduleSpecifier.text;
    const resolved = specifier.startsWith(".")
      ? `@/${path.relative(root, path.resolve(path.dirname(filename), specifier)).replaceAll("\\", "/").replace(/\.tsx?$/, "")}`
      : specifier;
    importTargets.set(resolved, (importTargets.get(resolved) ?? 0) + 1);
    if (filename.replaceAll("\\", "/").endsWith("app/ui-kit/page.tsx")) uiKitImports.add(resolved);
  }
}

const componentFiles = [
  ...walk(path.join(root, "app", "components", "ui")),
  ...walk(path.join(root, "components", "ui")),
].filter((file) => /\.tsx?$/.test(file)).sort();
const componentRows = componentFiles.map((filename) => {
  const relative = path.relative(root, filename).replaceAll("\\", "/");
  const alias = `@/${relative.replace(/\.tsx?$/, "")}`;
  const sourceFile = parse(filename);
  const names = exportedNames(sourceFile);
  const isHook = names.some((name) => /^use[A-Z]/.test(name));
  return [
    relative,
    relative.startsWith("components/ui/") ? "shadcn 原语" : isHook ? "业务 Hook" : "业务封装",
    names.join(", ") || "—",
    importTargets.get(alias) ?? 0,
    uiKitImports.has(alias) ? "是" : "否",
  ];
});
writeTable(
  "ui-component-inventory-v1.md",
  "公共组件盘点 v1",
  ["文件", "层级", "导出", "静态导入次数", "UI-Kit 引用"],
  componentRows
);

const schema = read(path.join(root, "prisma", "schema.prisma"));
const modelRows = [];
for (const match of schema.matchAll(/^model\s+(\w+)\s*\{([\s\S]*?)^\}/gm)) {
  const name = match[1];
  const body = match[2];
  const table = body.match(/@@map\("([^"]+)"\)/)?.[1] ?? name;
  const fields = [...body.matchAll(/^\s{2}(\w+)\s+\S+/gm)].length;
  const before = schema.slice(Math.max(0, match.index - 500), match.index);
  const beforeLines = before.split("\n");
  const comments = [];
  for (let index = beforeLines.length - 1; index >= 0; index -= 1) {
    const line = beforeLines[index].trim();
    if (line.startsWith("//")) comments.unshift(line);
    else if (line) break;
  }
  const legacy = /只读|历史|废弃|下线|保留/.test(comments.join("\n"));
  modelRows.push([name, table, fields, /deletedAt\s+/.test(body) ? "是" : "否", legacy ? "候选只读/历史" : "活跃或待判定"]);
}
writeTable(
  "data-model-inventory-v1.md",
  "数据模型盘点 v1",
  ["Model", "表名", "字段数", "软删除", "初步分类"],
  modelRows
);

const css = read(path.join(root, "app", "globals.css"));
const tokenRows = [...css.matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)].map((match) => {
  const name = match[1];
  let family = "其他";
  if (name.startsWith("--status-")) family = "状态";
  else if (name.startsWith("--tag-")) family = "分类";
  else if (/^--(?:portion|meat|veg|capsule)-/.test(name)) family = "胶囊";
  else if (name.startsWith("--sk-radius") || name.startsWith("--radius")) family = "圆角";
  else if (name.startsWith("--sk-shadow") || name.startsWith("--shadow")) family = "阴影";
  else if (name.startsWith("--sk-")) family = "轻拟物";
  else if (name.startsWith("--color-")) family = "颜色别名";
  else if (name.startsWith("--font-")) family = "字体";
  else if (name.startsWith("--transition") || name.startsWith("--ease")) family = "动效";
  return [name, match[2].trim(), family];
});
writeTable("design-token-inventory-v1.md", "设计 Token 盘点 v1", ["Token", "值", "家族"], tokenRows);

const hardcodedRows = appFiles
  .filter((file) => file.endsWith(".tsx"))
  .map((filename) => {
    const source = read(filename);
    const count = [...source.matchAll(/#[0-9a-fA-F]{3,8}\b|rgba?\(/g)].length;
    return [path.relative(root, filename).replaceAll("\\", "/"), count];
  })
  .filter((row) => row[1] > 0)
  .sort((a, b) => b[1] - a[1]);
writeTable("hardcoded-color-inventory-v1.md", "硬编码颜色盘点 v1", ["文件", "命中次数"], hardcodedRows);

const summary = [
  `API 路由：${apiFiles.length}`,
  `含原始 NextResponse.json 的 API：${apiRows.filter((row) => row[4].includes("raw")).length}`,
  `未使用统一校验的 API：${apiRows.filter((row) => row[2] === "否").length}`,
  `写 API 未记录操作日志：${apiRows.filter((row) => row[1].split(", ").some((method) => !["GET", "HEAD", "OPTIONS", "—"].includes(method)) && row[3] === "否").length}`,
  `事务 API：${apiRows.filter((row) => row[6] === "是").length}`,
  `页面：${pageFiles.length}`,
  `使用 PageShell 的页面：${pageRows.filter((row) => row[3].includes("PageShell")).length}`,
  `自定义骨架页面：${pageRows.filter((row) => row[3] === "自定义骨架").length}`,
  `公共组件文件：${componentFiles.length}`,
  `UI-Kit 引用组件：${componentRows.filter((row) => row[4] === "是").length}`,
  `无静态导入组件：${componentRows.filter((row) => row[3] === 0).length}`,
  `Prisma Model：${modelRows.length}`,
  `候选只读/历史 Model：${modelRows.filter((row) => row[4] === "候选只读/历史").length}`,
  `CSS Token：${tokenRows.length}`,
  `Token 家族：${Object.entries(tokenRows.reduce((acc, row) => ({ ...acc, [row[2]]: (acc[row[2]] ?? 0) + 1 }), {})).map(([name, count]) => `${name} ${count}`).join("、")}`,
  `含硬编码颜色的 TSX 文件：${hardcodedRows.length}`,
  `硬编码颜色命中总数：${hardcodedRows.reduce((sum, row) => sum + row[1], 0)}`,
  "",
];
console.log(summary.join("\n"));
