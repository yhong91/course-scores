# course-scores

跨课程、跨学期的**学生阶段得分查询**与**期末总评范围预测**静态站点，部署于 GitHub Pages：

<https://yhong91.github.io/course-scores/>

学生输入学号与姓名后，页面在浏览器本地解密并展示本人各项阶段得分，同时可通过调整期末成绩、进度与选做补分等选项，预测总评得分范围。

## 设计原则

- **零明文、零构建脚本**：仓库只含通用前端、公开课程目录和逐人加密数据包，明文成绩表、学习通导出和构建脚本留在本地，绝不入库。
- **逐人加密**：每名学生的记录使用 `PBKDF2-HMAC-SHA256`（200000 次迭代）派生密钥，经 `AES-256-GCM` 加密；密文记录仅含 `iv` 与 `ct` 字段，所有解密都在浏览器中完成。
- **CI 守卫**：`.github/workflows/guard.yml` 在每次 push / PR 时校验目录白名单、拦截表格 / 文档 / 脚本文件，并扫描明文学号与学生键名。
- **单页多课**：总入口列出开放课程，也可用直达链接 `?c=<slug>` 分发给学生，例如 `?c=2026-fall-cn`。

## 目录结构

```text
.
├── index.html                       # 页面骨架
├── styles.css                       # 样式
├── app.js                           # 查分、解密与总评预测引擎（Schema v4）
├── courses/
│   ├── catalog.json                 # 公开课程目录
│   └── <slug>/scores.enc.json       # 该课程的逐人加密数据包
├── .github/
│   ├── workflows/guard.yml          # 隐私与结构守卫
│   └── ISSUE_TEMPLATE/              # Issue 模板（仅受理网页故障与通用规则咨询）
├── .nojekyll
├── AGENTS.md                        # 仓库协作约定
└── README.md
```

## 数据格式

- `courses/catalog.json`：包含 `schemaVersion`、`updatedAt` 和 `courses[]`。每门课程的字段有 `slug`、`officialName`、`shortName`、`term`、`teachingClass`、`college`、`snapshotDate`、`appealEmail`、`dataPath`、`summary`。
- `courses/<slug>/scores.enc.json`：包含 `course`（课程元信息）、`rubric`（评分构成、权重、规则、选做补分）、`crypto`（KDF 与加密参数）、`recordCount` 和 `records`（以查找键为索引的 `{ iv, ct }` 密文）。

## 本地预览

```bash
python3 -m http.server 8766 --bind 127.0.0.1
# 课程列表：http://127.0.0.1:8766/
# 直达单课：http://127.0.0.1:8766/?c=2026-fall-cn
```

## 发布新课程 / 更新成绩

1. 在本地课程工作区，用 `dsh-classroom` 插件的 `grade_portal_export` 动作生成并自检 `scores.enc.json` 与 `catalog.json`。
2. 将 `courses/<slug>/scores.enc.json` 放入本仓库，并更新 `courses/catalog.json`。
3. 本地预览确认无误后，手动提交并推送。

> [!NOTE]
> 不要提交 `.xlsx`、`.csv`、`.pdf`、`.docx`、`.py` 等文件，也不要提交 `students*.json`、`raw/`、`scripts/`。守卫和 `.gitignore` 都会拦截。

## 成绩异议

为保护隐私，**个人成绩异议请勿提交公开 Issue**。登录查分页面后，使用页面底部的「邮件私密反馈助手」，它会预填主题 `[成绩异议][<slug>] ...` 和结构化正文，发送至课程目录中配置的 `appealEmail`。

公开 Issue 仅受理网页故障或通用规则咨询。

## 学期末下线

成绩录入教务系统并过查分异议期后：

1. 移除对应的 `courses/<slug>/` 目录及 `catalog.json` 中的条目。
2. 用孤儿分支覆盖推送，避免旧密文长期留存在公开 Git 历史中。

## 免责声明

页面展示的阶段得分与总评预测仅供学习规划参考，最终成绩以期末复核及教务系统录入为准。
