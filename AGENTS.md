# course-scores

跨课程、跨学期的学生阶段得分查询与期末总评范围预测静态发布仓库（部署至 GitHub Pages：`https://yhong91.github.io/course-scores/`）。

## 设计原则

- **零明文、零构建脚本**：本仓库只存放通用前端（`index.html`、`styles.css`、`app.js`）、公开课程目录（`courses/catalog.json`）和各课程逐人 `PBKDF2-HMAC-SHA256 + AES-256-GCM` 加密数据包（`courses/<slug>/scores.enc.json`）。明文成绩表、学习通导出与构建脚本留在本地课程工作区与 `dsh-classroom` 插件中，绝不入库。
- **CI 守卫**：`.github/workflows/guard.yml` 强制校验白名单目录结构、拦截表格/文档/脚本文件，并扫描禁止明文学号或学生键名入库。
- **单页多课直达**：总入口展示当前开放课程列表；向学生分发时可使用课程直达链接 `?c=<slug>`（例如 `?c=2026-fall-cn`）。
- **数据由 `dsh-classroom` 导出**：通过 `dsh-classroom` 插件的 `grade_portal_export` 动作生成并自检 `scores.enc.json` 与 `catalog.json`，教师本地预览确认后再手动提交推送。
- **个人成绩异议走私密邮件（方案 B）**：查分结果页内置「邮件私密反馈助手」，预填标准化主题 `[成绩异议][<slug>] ...` 与结构化正文发送至教师 `appealEmail`（如 `hongyang@agent.qq.com`）；仓库公开 Issue 仅受理网页故障或通用规则咨询，不收个人成绩申诉。

## 本地预览

```bash
python3 -m http.server 8766 --bind 127.0.0.1 --directory /Users/yang/workspace/teaching/course-scores
# 课程列表：http://127.0.0.1:8766/
# 直达单课：http://127.0.0.1:8766/?c=2026-fall-cn
```

## 学期末下线建议

成绩录入教务系统并过查分异议期后，移除对应 `courses/<slug>/` 及 `catalog.json` 中的条目，并用孤儿分支覆盖推送以免旧密文长期留存在公开 Git 历史中。
