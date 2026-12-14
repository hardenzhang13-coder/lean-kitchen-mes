---
name: commit-hygiene
description: 准备 git add、提交、推送、PR 或合并时使用。要求审阅 status 与 diff、按语义拆分、精确暂存，并在合并后核对 CI 与工作区，避免混入无关改动或把未验证状态合入 main。
---

# 提交卫生

本仓库常有多个 Agent 并行改同一工作区。提交前多花 30 秒审阅，比事后 revert 便宜得多。

## 提交前必做

```bash
git status --short
git diff --stat
git log --oneline -5
```

回答三个问题：

1. 哪些文件是**本次**改的？哪些不属于我？
2. 这些改动是不是同一件事？需要拆几个提交？
3. 有没有临时文件、生成物、密钥混在里面？

## 暂存规则

- **精确路径 `git add`**，一次列一个语义组。
- **禁止** `git add -A` / `git add .`。
- 需要暂存「全部已跟踪改动但排除某个文件」时，用 pathspec 排除：`git add -u -- . ':!CLAUDE.md'`。
- 不属于本次的文件：保持原状。不要 `git checkout --`、`git stash`、`git restore` 他人改动。
- 暂存后用 `git diff --cached --stat` 复核一遍。

## 识别他人改动

提交前把 `git diff --stat` 与十几分钟前的印象对一遍：某个文件的改动量突然变大、出现没见过的文件，说明伙伴在上次查看之后又写了东西。**先读新增部分，再决定是否纳入本次提交**；不要在对方仍可能落盘时提交。

## 拆分原则

按语义拆分，且每个提交都应能独立通过 `tsc`：

| 组 | 内容 |
|---|---|
| schema | `prisma/schema.prisma` + 新迁移（必须同进同出） |
| api | 路由 + zod schema |
| ui | 页面/组件 |
| test | 测试 |
| docs | 文档 / memory-bank |

如果拆开会产生无法构建的中间态（例如 schema 加了字段但 API 没同步），合并成一个提交，并在正文说明。

## 提交信息

```
type(scope): 中文摘要（≤ 50 字）

为什么这样做、有什么取舍；不要复述 diff。
```

`type` 用 feat / fix / refactor / docs / chore / test。scope 用模块名（schedules、ingredients、inventory…）。

## 明确排除

- `.env*`、`.claude/settings.local.json`
- `.codex-patch*`、临时补丁脚本、一次性排查脚本
- `.next/`、构建产物、日志
- 与本任务无关的格式化改动

## 禁止

- `--no-verify` 跳过钩子
- `--amend` 已推送的提交
- 强推 `main`
- 在未确认的情况下 push 或创建 PR（需用户明确要求）

## 完成后

```bash
git show --stat HEAD
git status --short
```

确认提交内容与预期一致，工作区只剩他人的改动。

## 交付收尾

- 仅在用户明确要求后 push 或创建 PR；新 PR 默认 draft。
- 合并前确认分支保护要求的检查全部成功，不绕过 pre-push 或 CI。
- 合并后切回 `main` 并快进拉取，确认 `HEAD`、`origin/main` 和预期合并提交一致。
- 主分支 CI 仍在运行时明确说明“已合并、门禁运行中”，不能提前称为全绿。
- 最终工作区可以保留他人的未跟踪文件，但不能把其混入本次提交。
