import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    rules: {
      // 过渡阶段：遗留代码中存在 any 与 effect 中 setState 问题，先全局降级为 warn
      "@typescript-eslint/no-explicit-any": "warn",
      "react-hooks/set-state-in-effect": "warn",
      "react-hooks/immutability": "warn",
    },
  },
  // 关键路径（API 路由与服务端工具）启用更严格规则，防止新增 any 与未使用变量
  {
    files: ["app/api/**/*.ts", "lib/**/*.ts"],
    rules: {
      "@typescript-eslint/no-explicit-any": "error",
      "@typescript-eslint/no-unused-vars": [
        "error",
        { argsIgnorePattern: "^_", varsIgnorePattern: "^_" },
      ],
    },
  },
  // 交互视觉基线 v1：业务页面强制使用语义组件，避免视觉与交互再次分叉。
  // 业务页面使用 AppDialogContent 的语义尺寸，并避免新增 9–11px 字号。
  {
    files: ["app/**/*.tsx"],
    ignores: ["app/components/ui/**/*.tsx", "app/ui-kit/**/*.tsx"],
    rules: {
      "no-restricted-syntax": [
        "error",
        {
          selector:
            "JSXOpeningElement[name.name='DialogContent'] > JSXAttribute[name.name='className'] > Literal[value=/max-w-/]",
          message:
            "请使用 AppDialogContent 的 compact/form/wide/workbench 语义尺寸，不在业务页面声明弹窗像素宽度。",
        },
        {
          selector:
            "JSXAttribute[name.name='className'] > Literal[value=/(?:text-\\[9px\\]|text-\\[10px\\]|text-\\[11px\\])/]",
          message:
            "交互视觉基线 v1 要求正文与辅助信息不小于 12px，请使用 text-xs。",
        },
        {
          selector: "JSXAttribute[name.name='type'] > Literal[value='date']",
          message:
            "业务页面禁止使用原生日期输入框，请使用 app/components/ui/date-picker 的 DatePicker。",
        },
        {
          selector:
            "JSXAttribute[name.name='type'] > JSXExpressionContainer > Literal[value='date']",
          message:
            "业务页面禁止使用原生日期输入框，请使用 app/components/ui/date-picker 的 DatePicker。",
        },
      ],
    },
  },
  {
    files: [
      "app/settings/units/**/*.{ts,tsx}",
      "app/settings/stores/**/*.{ts,tsx}",
      "app/settings/suppliers/**/*.{ts,tsx}",
      "app/settings/net-packagings/**/*.{ts,tsx}",
    ],
    ignores: ["**/__tests__/**"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          paths: [
            {
              name: "@/components/ui/button",
              message: "单位页请使用 SkeuButton，不直接使用 shadcn Button 原语。",
            },
            {
              name: "@/components/ui/table",
              message: "单位页请使用 SimpleListPage/DataTable，不直接拼装 Table 原语。",
            },
            {
              name: "@/components/ui/dialog",
              message: "单位页请使用 RecordDialog/DeleteConfirmDialog/AppDialogContent，不直接拼装 Dialog 原语。",
            },
          ],
        },
      ],
      "no-restricted-syntax": [
        "error",
        {
          selector: "Literal[value=/#(?:[0-9a-fA-F]{3,8})\\b|rgba?\\(/i]",
          message: "单位页禁止硬编码颜色，请使用 docs/design-tokens-v1.md 中的语义 Token。",
        },
        {
          selector: "TemplateElement[value=/#(?:[0-9a-fA-F]{3,8})\\b|rgba?\\(/i]",
          message: "单位页禁止硬编码颜色，请使用 docs/design-tokens-v1.md 中的语义 Token。",
        },
        {
          selector:
            "JSXOpeningElement[name.name='DialogContent'] > JSXAttribute[name.name='className'] > Literal[value=/max-w-/]",
          message: "请使用 AppDialogContent 的语义尺寸，不在单位页声明弹窗像素宽度。",
        },
        {
          selector:
            "JSXAttribute[name.name='className'] > Literal[value=/(?:text-\\[9px\\]|text-\\[10px\\]|text-\\[11px\\])/]",
          message: "单位页正文与辅助信息不得小于 12px。",
        },
      ],
    },
  },
  {
    files: [
      "app/components/purchase/**/*.{ts,tsx}",
      "app/components/ingredients/**/*.{ts,tsx}",
      "app/ingredients/**/*.{ts,tsx}",
      "app/components/dish-form/**/*.{ts,tsx}",
      "app/components/dishes/**/*.{ts,tsx}",
      "app/dishes/**/*.{ts,tsx}",
      "app/components/schedule/**/*.{ts,tsx}",
      "app/schedules/**/*.{ts,tsx}",
      "app/components/production-plan/**/*.{ts,tsx}",
      "app/production-plans/**/*.{ts,tsx}",
      "app/components/inventory/**/*.{ts,tsx}",
      "app/inventory/**/*.{ts,tsx}",
      "app/settings/units/**/*.{ts,tsx}",
      "app/settings/stores/**/*.{ts,tsx}",
      "app/settings/suppliers/**/*.{ts,tsx}",
      "app/settings/net-packagings/**/*.{ts,tsx}",
    ],
    ignores: ["**/__tests__/**"],
    rules: {
      "no-restricted-globals": [
        "error",
        {
          name: "fetch",
          message: "业务模块请使用 lib/client/api 的统一请求入口，避免重复处理 401、业务错误和响应解析。",
        },
      ],
    },
  },
  {
    files: ["app/components/ui/**/*.{ts,tsx}"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              group: [
                "@/app/components/schedule/**",
                "@/app/components/production-plan/**",
                "@/app/components/production-docs/**",
                "@/app/components/inventory/**",
                "@/app/components/dishes/**",
                "@/app/components/ingredients/**",
                "@/app/components/purchase/**",
                "@/app/components/dish-form/**",
              ],
              message: "通用 UI 层禁止反向依赖业务域组件；请把业务编排移到对应业务域或中立业务目录。",
            },
          ],
        },
      ],
    },
  },
  globalIgnores([
    ".next/**",
    ".claude/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    "prisma/scripts/**",
    "prisma/migrations/**",
    // E2E 运行产物（非源码），否则本地 npm run lint 会被生成文件刷爆
    "playwright-report/**",
    "test-results/**",
    "e2e/.auth/**",
  ]),
]);

export default eslintConfig;
