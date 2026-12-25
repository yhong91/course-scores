// 通用多课程成绩查询与总评得分范围预测引擎（Schema v4）

const CATALOG_URL = "courses/catalog.json";
const TARGET_GOALS = [60, 70, 80, 85, 90];
const DEFAULT_COLORS = ["#163a5f", "#2563eb", "#0d9488", "#7c3aed", "#db2777"];
const EXAM_COLOR = "#f59e0b";

let catalog = null;
let bundle = null;
let currentCourseEntry = null;
let currentStudent = null;

const DEFAULT_APPEAL_EMAIL = "hongyang@agent.qq.com";

const $ = (id) => document.getElementById(id);

const els = {
  heroEyebrow: $("hero-eyebrow"),
  snapshotPill: $("snapshot-pill"),
  btnBackCatalog: $("btn-back-catalog"),
  courseTitle: $("course-title"),
  courseSubtitle: $("course-subtitle"),
  weightStrip: $("weight-strip"),
  envAlert: $("env-alert"),

  catalogView: $("catalog-view"),
  catalogGrid: $("catalog-grid"),

  lookupCard: $("lookup-card"),
  lookupForm: $("lookup-form"),
  inputId: $("input-id"),
  inputName: $("input-name"),
  btnSubmit: $("btn-submit"),
  lookupError: $("lookup-error"),

  resultArea: $("result-area"),
  stuAvatar: $("stu-avatar"),
  stuName: $("stu-name"),
  stuId: $("stu-id"),
  stuMeta: $("stu-meta"),
  btnLogout: $("btn-logout"),

  kpiGrid: $("kpi-grid"),

  btnResetPred: $("btn-reset-pred"),
  optCardPace: $("opt-card-pace"),
  optCardExam: $("opt-card-exam"),
  optCardBonus: $("opt-card-bonus"),
  chkUsePace: $("chk-use-pace"),
  chkUseExam: $("chk-use-exam"),
  chkUseBonus: $("chk-use-bonus"),
  paceDesc: $("pace-desc"),
  paceFoot: $("pace-foot"),
  examOptTitle: $("exam-opt-title"),
  examControlBody: $("exam-control-body"),
  examFoot: $("exam-foot"),
  examScoreRange: $("exam-score-range"),
  examScoreNum: $("exam-score-num"),
  examContribText: $("exam-contrib-text"),
  bonusOptTitle: $("bonus-opt-title"),
  bonusOptDesc: $("bonus-opt-desc"),
  bonusControlBody: $("bonus-control-body"),
  bonusFoot: $("bonus-foot"),
  bonusPresetRow: $("bonus-preset-row"),
  labBonusRange: $("lab-bonus-range"),
  labBonusNum: $("lab-bonus-num"),
  labBonusNote: $("lab-bonus-note"),

  predModeLabel: $("pred-mode-label"),
  predMainVal: $("pred-main-val"),
  predGradeBadge: $("pred-grade-badge"),
  predBreakdown: $("pred-breakdown"),

  rangeVisWrap: $("range-vis-wrap"),
  rangeFloor: $("range-floor"),
  rangeSpan: $("range-span"),
  rangePassMarker: $("range-pass-marker"),
  legLow: $("leg-low"),
  legSpan: $("leg-span"),
  legHigh: $("leg-high"),

  stackVisWrap: $("stack-vis-wrap"),
  stackBar: $("stack-bar"),
  stackLegend: $("stack-legend"),

  targetPanel: $("target-panel"),
  targetHeading: $("target-heading"),
  targetGrid: $("target-grid"),
  semesterNote: $("semester-note"),
  breakdownTbody: $("breakdown-tbody"),
  breakdownTfoot: $("breakdown-tfoot"),

  componentsFullContainer: $("components-full-container"),
  componentsGridContainer: $("components-grid-container"),
  rulesCard: $("rules-card"),
  rulesList: $("rules-list"),
  appealCard: $("appeal-card"),
  appealEmailText: $("appeal-email-text"),
  btnCopyEmail: $("btn-copy-email"),
  appealCategory: $("appeal-category"),
  appealTarget: $("appeal-target"),
  appealQuickRow: $("appeal-quick-row"),
  appealReason: $("appeal-reason"),
  appealPreviewSubject: $("appeal-preview-subject"),
  appealPreviewBody: $("appeal-preview-body"),
  btnSendMailto: $("btn-send-mailto"),
  btnCopySubject: $("btn-copy-subject"),
  btnCopyBody: $("btn-copy-body"),
  appealCopyToast: $("appeal-copy-toast"),
  footerAppealLink: $("footer-appeal-link"),
  footerText: $("footer-text"),
};

// ---------------- 工具与加密函数 ----------------
function normalizeId(raw) {
  return String(raw || "")
    .replace(/[０-９]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) - 0xfee0))
    .replace(/\s+/g, "");
}

function normalizeName(raw) {
  return String(raw || "").replace(/\s+/g, "");
}

function hexToBytes(hex) {
  const bytes = new Uint8Array(hex.length / 2);
  for (let i = 0; i < bytes.length; i++) {
    bytes[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return bytes;
}

function bytesToHex(bytes) {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

function base64ToBytes(b64) {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    bytes[i] = bin.charCodeAt(i);
  }
  return bytes;
}

function escapeHtml(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function clamp(val, min, max) {
  const n = Number(val);
  if (!Number.isFinite(n)) return min;
  return Math.min(max, Math.max(min, n));
}

function fmtNum(val) {
  const n = Number(val);
  if (!Number.isFinite(n)) return "0";
  return Number.isInteger(n) ? String(n) : String(Math.round(n * 100) / 100);
}

async function decryptStudent(studentId, studentName) {
  const { saltHex, iterations, keyLookupHexLen } = bundle.crypto;
  const passphrase = `${normalizeId(studentId)}|${normalizeName(studentName)}`;
  const enc = new TextEncoder();

  const keyMaterial = await window.crypto.subtle.importKey(
    "raw",
    enc.encode(passphrase),
    "PBKDF2",
    false,
    ["deriveBits"]
  );

  const derivedBits = await window.crypto.subtle.deriveBits(
    {
      name: "PBKDF2",
      hash: "SHA-256",
      salt: hexToBytes(saltHex),
      iterations,
    },
    keyMaterial,
    512
  );

  const dk = new Uint8Array(derivedBits);
  const lookupKey = bytesToHex(dk.slice(0, 32)).slice(0, keyLookupHexLen);
  const entry = bundle.records[lookupKey];
  if (!entry) return null;

  const aesKey = await window.crypto.subtle.importKey(
    "raw",
    dk.slice(32),
    { name: "AES-GCM" },
    false,
    ["decrypt"]
  );

  try {
    const plainBuf = await window.crypto.subtle.decrypt(
      { name: "AES-GCM", iv: base64ToBytes(entry.iv) },
      aesKey,
      base64ToBytes(entry.ct)
    );
    return JSON.parse(new TextDecoder().decode(plainBuf));
  } catch {
    return null;
  }
}

// ---------------- 选做补分与分档工具 ----------------
function applyBonusToComponent(baseScore, weight, bonusInput, cap) {
  const maxAllowed = Math.min(cap, Math.max(0, weight - baseScore));
  const effective = Math.min(bonusInput, maxAllowed);
  return {
    total: Math.min(weight, baseScore + effective),
    effectiveBonus: effective,
    maxAllowed,
  };
}

function gradeMeta(total) {
  if (total >= 90) return { label: "优秀", cls: "grade-excellent" };
  if (total >= 80) return { label: "良好", cls: "grade-good" };
  if (total >= 70) return { label: "中等", cls: "grade-medium" };
  if (total >= 60) return { label: "及格", cls: "grade-pass" };
  return { label: "不及格", cls: "grade-fail" };
}

function rangeBadgeMeta(low, high, passLine) {
  if (low >= passLine) return { label: "已稳过及格线", cls: "grade-excellent" };
  if (high < passLine) return { label: `上限不足 ${passLine} 分`, cls: "grade-fail" };
  if (high >= 90) return { label: "可冲击优秀", cls: "grade-good" };
  if (high >= 80) return { label: "可冲击良好", cls: "grade-medium" };
  return { label: "有望及格", cls: "grade-pass" };
}

function labChipClass(item) {
  if (item.optional && item.pending) return "lab-chip-pending";
  if (!item.submitted) return "lab-chip-low";
  const pct = item.maxScore > 0 ? (item.score / item.maxScore) * 100 : item.score;
  if (pct < 60) return "lab-chip-low";
  if (pct >= 90) return "lab-chip-excellent";
  if (pct >= 80) return "lab-chip-good";
  return "lab-chip-pass";
}

function tagClass(tone) {
  if (tone === "ok") return "tag-ok";
  if (tone === "warn" || tone === "waived") return "tag-waived";
  if (tone === "pending") return "tag-pending";
  return "tag-miss";
}

// ---------------- 通用明细渲染 ----------------
function renderTableCell(cell) {
  if (cell && typeof cell === "object" && cell.tag) {
    return `<span class="status-tag ${tagClass(cell.tone)}">${escapeHtml(cell.tag)}</span>`;
  }
  if (cell && typeof cell === "object" && cell.strong !== undefined) {
    return `<strong>${escapeHtml(cell.strong)}</strong>${cell.suffix ? escapeHtml(cell.suffix) : ""}`;
  }
  return escapeHtml(cell);
}

function renderGenericSection(sec, idx) {
  if (sec.kind === "table") {
    const titleHtml = sec.title
      ? `<h3 class="section-mini-title ${idx > 0 ? "spaced" : ""}">${escapeHtml(sec.title)}</h3>`
      : "";
    const headHtml = (sec.columns || []).map((c) => `<th>${escapeHtml(c)}</th>`).join("");
    const bodyHtml = (sec.rows || [])
      .map((row) => `<tr>${row.map((c) => `<td>${renderTableCell(c)}</td>`).join("")}</tr>`)
      .join("");
    const footHtml = sec.footer
      ? `<tfoot><tr>${sec.footer.map((c) => `<td>${renderTableCell(c)}</td>`).join("")}</tr></tfoot>`
      : "";
    const footnoteHtml = sec.footnote ? `<p class="footnote">${escapeHtml(sec.footnote)}</p>` : "";
    const calloutHtml = sec.callout
      ? `<div class="info-callout"><strong>${escapeHtml(sec.callout.title)}</strong><p>${escapeHtml(sec.callout.body)}</p></div>`
      : "";
    return `
      ${titleHtml}
      <div class="table-scroll">
        <table class="data-table">
          <thead><tr>${headHtml}</tr></thead>
          <tbody>${bodyHtml}</tbody>
          ${footHtml}
        </table>
      </div>
      ${footnoteHtml}
      ${calloutHtml}`;
  }

  if (sec.kind === "stats_and_collapse_table") {
    const titleHtml = sec.title
      ? `<h3 class="section-mini-title ${idx > 0 ? "spaced" : ""}">${escapeHtml(sec.title)}</h3>`
      : "";
    const statsHtml = (sec.stats || [])
      .map((s) => `<div class="mini-stat"><span>${escapeHtml(s.label)}</span><strong>${escapeHtml(s.value)}</strong></div>`)
      .join("");
    const footnoteHtml = sec.footnote ? `<p class="footnote">${escapeHtml(sec.footnote)}</p>` : "";
    const headHtml = (sec.columns || []).map((c) => `<th>${escapeHtml(c)}</th>`).join("");
    const bodyHtml = (sec.rows || [])
      .map((row) => `<tr>${row.map((c) => `<td>${renderTableCell(c)}</td>`).join("")}</tr>`)
      .join("");
    return `
      ${titleHtml}
      <div class="mini-stats">${statsHtml}</div>
      ${footnoteHtml}
      <details class="collapse-table">
        <summary>${escapeHtml(sec.summary || "展开查看逐次记录")}</summary>
        <div class="table-scroll">
          <table class="data-table compact-table">
            <thead><tr>${headHtml}</tr></thead>
            <tbody>${bodyHtml}</tbody>
          </table>
        </div>
      </details>`;
  }

  return "";
}

function buildAccordionItemsHtml(items, onlyDeducted, openKeys) {
  return (items || [])
    .map((item) => {
      const isOpen = openKeys.has(item.key);
      const maxScore = item.maxScore || 100;
      let scoreChipText = "";
      let deductMeta = "";
      if (item.optional && item.pending) {
        scoreChipText = item.deadline ? `选做 · 待提交（${item.deadline}）` : "选做 · 待提交";
        deductMeta = "选做补分（不扣常规分）";
      } else if (!item.submitted) {
        scoreChipText = "未提交 · 0 分";
        deductMeta = "未提交";
      } else if (item.zeroReason) {
        scoreChipText = `0 / ${fmtNum(maxScore)}`;
        deductMeta = `整份计 0（${item.zeroReason}）`;
      } else if (item.optional) {
        const bonusSuffix = item.bonusRaw !== undefined ? ` · 折 +${fmtNum(item.bonusRaw)}` : "";
        scoreChipText = `${fmtNum(item.score)} / ${fmtNum(maxScore)}${bonusSuffix}`;
        deductMeta = item.deductedCount > 0 ? `选做补分 · ${item.deductedCount} 项有扣分` : "选做补分 · 全项满分";
      } else {
        scoreChipText = `${fmtNum(item.score)} / ${fmtNum(maxScore)}`;
        deductMeta = item.deductedCount > 0 ? `${item.deductedCount} 项有扣分` : "全项满分";
      }

      let bodyHtml = "";
      if (!item.submitted) {
        bodyHtml = `<p class="lab-empty-note">${escapeHtml(item.unsubmittedNote || "本次任务未在截止前提交，按总评规则计 0 分。")}</p>`;
      } else {
        let zeroHtml = "";
        if (item.zeroReason) {
          const evList = (item.zeroEvidence || []).map((e) => `<li>${escapeHtml(e)}</li>`).join("");
          zeroHtml = `
            <div class="lab-zero-box">
              <strong>整份计 0 说明：${escapeHtml(item.zeroReason)}</strong>
              ${evList ? `<ul>${evList}</ul>` : ""}
            </div>`;
        }

        const rItems = item.rubricItems || [];
        const visibleItems = onlyDeducted
          ? rItems.filter((it) => it.score + 1e-6 < it.max)
          : rItems;

        if (rItems.length === 0) {
          bodyHtml = `${zeroHtml}<p class="lab-empty-note">当前记录暂无逐题细分项。</p>`;
        } else if (onlyDeducted && visibleItems.length === 0) {
          bodyHtml = `${zeroHtml}<p class="lab-allfull-note">本次全部 ${rItems.length} 个评分点均为满分，无扣分项。</p>`;
        } else {
          const rowsHtml = visibleItems
            .map((it) => {
              const deducted = it.score + 1e-6 < it.max;
              const delta = Math.round((it.max - it.score) * 100) / 100;
              const splits = [];
              if (it.contentMax !== undefined) {
                splits.push(`内容 ${fmtNum(it.contentScore)}/${fmtNum(it.contentMax)}`);
              }
              if (it.evidenceMax !== undefined) {
                splits.push(`证据 ${fmtNum(it.evidenceScore)}/${fmtNum(it.evidenceMax)}`);
              }
              const splitHtml = splits.length
                ? `<span class="rubric-subsplit">${splits.join(" · ")}</span>`
                : "";
              const deltaHtml = deducted ? `<span class="rubric-delta">-${fmtNum(delta)}</span>` : "";
              return `
                <tr class="${deducted ? "row-deducted" : ""}">
                  <td class="rubric-point">${escapeHtml(it.point)}</td>
                  <td><span class="rubric-type">${escapeHtml(it.type || "评分点")}</span></td>
                  <td class="rubric-score-cell">
                    <span class="rubric-score-main">${fmtNum(it.score)} / ${fmtNum(it.max)}</span>${deltaHtml}
                    ${splitHtml}
                  </td>
                  <td class="rubric-reason">${escapeHtml(it.reason || "—")}</td>
                </tr>`;
            })
            .join("");

          bodyHtml = `
            ${zeroHtml}
            <div class="table-scroll">
              <table class="rubric-table">
                <thead>
                  <tr>
                    <th>评分点</th>
                    <th>类型</th>
                    <th>得分 / 满分</th>
                    <th>评分与扣分理由</th>
                  </tr>
                </thead>
                <tbody>${rowsHtml}</tbody>
              </table>
            </div>`;
        }
      }

      return `
        <details class="lab-acc" data-item-key="${escapeHtml(item.key)}" ${isOpen ? "open" : ""}>
          <summary>
            <div class="lab-acc-left">
              <span class="lab-key-badge">${escapeHtml(item.key)}</span>
              <span class="lab-title-text">${escapeHtml(item.title)}</span>
            </div>
            <div class="lab-acc-right">
              <span class="lab-deduct-meta">${escapeHtml(deductMeta)}</span>
              <span class="lab-score-chip ${labChipClass(item)}">${escapeHtml(scoreChipText)}</span>
              <span class="lab-chevron" aria-hidden="true">▾</span>
            </div>
          </summary>
          <div class="lab-acc-body">${bodyHtml}</div>
        </details>`;
    })
    .join("");
}

function renderComponentDetails(stu) {
  els.componentsFullContainer.innerHTML = "";
  els.componentsGridContainer.innerHTML = "";

  for (const comp of stu.components || []) {
    const sections = comp.sections || [];
    const accSec = sections.find((s) => s.kind === "accordion_rubric");
    const pillText = `已落袋 ${comp.earnedScore.toFixed(2)} / ${fmtNum(comp.weight)}`;
    const titleSuffix = comp.preliminary ? `（占 ${fmtNum(comp.weight)}% · 初评参考）` : `（占 ${fmtNum(comp.weight)}%）`;

    if (accSec) {
      const sectionEl = document.createElement("section");
      sectionEl.className = "card labs-card";
      sectionEl.dataset.componentId = comp.id;

      const noticeHtml = accSec.notice
        ? `<div class="alert alert-prelim" role="note">${escapeHtml(accSec.notice)}</div>`
        : "";
      sectionEl.innerHTML = `
        <div class="card-head">
          <div>
            <h2>${escapeHtml(comp.label)}${escapeHtml(titleSuffix)}</h2>
            <p class="muted">${escapeHtml(accSec.summaryText || comp.subtitle || "")}</p>
          </div>
          <span class="score-pill">${escapeHtml(pillText)}</span>
        </div>
        ${noticeHtml}
        <div class="lab-toolbar">
          <label class="toggle-check">
            <input type="checkbox" class="js-deducted-only" />
            <span>仅显示有扣分的评分点</span>
          </label>
          <div class="lab-toolbar-actions">
            <button type="button" class="btn-link js-expand-all">全部展开</button>
            <span class="sep">|</span>
            <button type="button" class="btn-link js-collapse-all">全部收起</button>
          </div>
        </div>
        <div class="labs-accordion js-accordion"></div>
      `;

      const accBox = sectionEl.querySelector(".js-accordion");
      const chkDed = sectionEl.querySelector(".js-deducted-only");
      const renderAcc = () => {
        const openKeys = new Set(
          Array.from(accBox.querySelectorAll("details.lab-acc[open]")).map((el) => el.dataset.itemKey)
        );
        accBox.innerHTML = buildAccordionItemsHtml(accSec.items, chkDed.checked, openKeys);
      };
      renderAcc();

      chkDed.addEventListener("change", renderAcc);
      sectionEl.querySelector(".js-expand-all").addEventListener("click", () => {
        accBox.querySelectorAll("details.lab-acc").forEach((el) => { el.open = true; });
      });
      sectionEl.querySelector(".js-collapse-all").addEventListener("click", () => {
        accBox.querySelectorAll("details.lab-acc").forEach((el) => { el.open = false; });
      });

      els.componentsFullContainer.appendChild(sectionEl);
    } else if (sections.length > 0) {
      const art = document.createElement("article");
      art.className = "card";
      art.innerHTML = `
        <div class="card-head">
          <div>
            <h2>${escapeHtml(comp.label)}${escapeHtml(titleSuffix)}</h2>
            <p class="muted">${escapeHtml(comp.subtitle || "")}</p>
          </div>
          <span class="score-pill">${escapeHtml(pillText)}</span>
        </div>
        ${sections.map((sec, idx) => renderGenericSection(sec, idx)).join("")}
      `;
      els.componentsGridContainer.appendChild(art);
    }
  }
}

// ---------------- 渲染 KPI 与学生主界面 ----------------
function renderStudentDetails(stu) {
  const { course, rubric } = bundle;

  els.stuAvatar.textContent = stu.name.slice(-1) || "学";
  els.stuName.textContent = stu.name;
  els.stuId.textContent = stu.studentId;
  els.stuMeta.textContent = course.snapshotNote || `数据快照：${course.snapshotDate}`;

  // 动态 KPI 卡片
  const processWeight = (stu.components || []).reduce((acc, c) => acc + Number(c.weight || 0), 0);
  const kpiCards = [
    `
    <article class="kpi-card kpi-primary">
      <div class="kpi-label">目前已落袋实得分</div>
      <div class="kpi-value">
        <span id="kpi-earned-total">${stu.earnedTotal.toFixed(2)}</span>
        <span class="kpi-max">/ 100</span>
      </div>
      <div class="kpi-bar"><div class="kpi-bar-fill" style="width:${clamp(stu.earnedTotal, 0, 100).toFixed(1)}%"></div></div>
      <div class="kpi-sub">按当前步调过程分 ≈ ${stu.paceProcessTotal.toFixed(2)} / ${fmtNum(processWeight)}</div>
    </article>`,
  ];

  for (const comp of stu.components || []) {
    const labelSuffix = comp.preliminary ? `（占 ${fmtNum(comp.weight)}% · 初评）` : `（占 ${fmtNum(comp.weight)}%）`;
    kpiCards.push(`
      <article class="kpi-card ${comp.preliminary ? "kpi-prelim" : ""}" data-kpi-id="${escapeHtml(comp.id)}">
        <div class="kpi-label">${escapeHtml(comp.label)}${escapeHtml(labelSuffix)}</div>
        <div class="kpi-value">
          <span class="js-kpi-val">${comp.earnedScore.toFixed(2)}</span>
          <span class="kpi-max">/ ${fmtNum(comp.weight)}</span>
        </div>
        <div class="kpi-sub">${escapeHtml(comp.kpiSub || `当前步调折算 ${comp.paceScore.toFixed(2)}`)}</div>
      </article>`);
  }
  els.kpiGrid.innerHTML = kpiCards.join("");

  // 配置预测器可见开关
  const examWeight = Number(rubric.finalExamWeight || 0);
  const optBonus = rubric.optionalBonus || {};
  const bonusEnabled = Boolean(optBonus.enabled && Number(optBonus.cap) > 0);

  els.optCardExam.classList.toggle("hidden", examWeight <= 0);
  els.targetPanel.classList.toggle("hidden", examWeight <= 0);
  if (examWeight > 0) {
    els.examOptTitle.textContent = `设定预计${rubric.finalExamLabel || "期末考试"}卷面分（占 ${fmtNum(examWeight)}%）`;
  }

  els.optCardBonus.classList.toggle("hidden", !bonusEnabled);
  if (bonusEnabled) {
    const cap = Number(optBonus.cap);
    const appliedComp = (stu.components || []).find(
      (c) => c.id === (optBonus.targetComponentId || "") && c.bonusApplied
    );
    if (appliedComp && appliedComp.bonusApplied) {
      const ba = appliedComp.bonusApplied;
      els.chkUseBonus.checked = false;
      els.chkUseBonus.disabled = true;
      els.bonusOptTitle.textContent = `已完成选做${ba.key || "实验"}（${fmtNum(ba.score)} / ${fmtNum(ba.maxScore)}）`;
      els.bonusOptDesc.textContent = `理论可补 +${ba.rawBonus.toFixed(2)} 分，已按规则自动计入上方${appliedComp.label}（不超已损分值，不重复叠加预测）。`;
      els.bonusFoot.textContent = `当前已生效：下限 +${ba.earnedEff.toFixed(2)} · 步调 +${ba.paceEff.toFixed(2)} · 上限 +${ba.maxEff.toFixed(2)} 分。`;
    } else {
      els.chkUseBonus.disabled = false;
      els.bonusOptTitle.textContent = `${optBonus.label || "计划完成选做任务"}（最多补 ${fmtNum(cap)} 分）`;
      els.bonusOptDesc.textContent = optBonus.description || `最多补 ${fmtNum(cap)} 分，不超过对应考核项已损失分值`;
      els.bonusFoot.textContent = "未勾选：当前范围不含选做补分。";
      els.labBonusRange.max = String(cap);
      els.labBonusNum.max = String(cap);
      const half = Math.round((cap / 2) * 2) / 2;
      els.bonusPresetRow.innerHTML = `
        <button type="button" class="preset-btn" data-target="bonus" data-val="${half}">+${fmtNum(half)} 分</button>
        <button type="button" class="preset-btn is-selected" data-target="bonus" data-val="${cap}">补满（+${fmtNum(cap)}）</button>
      `;
      bindPresetButtons();
    }
  }

  // 总评规则列表
  const rules = rubric.rules || [];
  els.rulesCard.classList.toggle("hidden", rules.length === 0);
  els.rulesList.innerHTML = rules.map((r) => `<li>${escapeHtml(r)}</li>`).join("");

  // 渲染各考核项明细
  renderComponentDetails(stu);
  // 初始化邮件异议助手
  setupAppealHelper(stu);
}

// ---------------- 私密邮件异议助手（方案 B） ----------------
let toastTimer = null;

function activeAppealEmail() {
  return bundle?.course?.appealEmail || currentCourseEntry?.appealEmail || catalog?.appealEmail || DEFAULT_APPEAL_EMAIL;
}

function mailtoAddress(email) {
  return String(email || "").trim().replace(/[^A-Za-z0-9.!#$%&'*+/=?^_`{|}~@-]/g, "");
}

function showCopyToast(msg) {
  if (!els.appealCopyToast) return;
  els.appealCopyToast.textContent = msg;
  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    els.appealCopyToast.textContent = "";
  }, 2400);
}

async function copyTextSafe(text, label) {
  let copied = false;
  if (navigator.clipboard && navigator.clipboard.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      copied = true;
    } catch {
      copied = false;
    }
  }
  if (!copied) {
    try {
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.setAttribute("readonly", "");
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      copied = document.execCommand("copy");
      document.body.removeChild(ta);
    } catch {
      copied = false;
    }
  }
  showCopyToast(copied ? `已复制${label} ✓` : `复制失败，请手动选中${label}复制`);
}

function quickSuggestionsFor(stu, categoryId) {
  const comp = (stu.components || []).find((c) => c.id === categoryId);
  if (!comp) return [];
  const out = [];
  for (const sec of comp.sections || []) {
    if (sec.kind === "accordion_rubric") {
      for (const it of sec.items || []) {
        if (it.optional && it.pending) continue;
        const scText = !it.submitted ? "未提交" : it.zeroReason ? `0分(${it.zeroReason})` : `${fmtNum(it.score)}分`;
        out.push({ label: `${it.key}（${scText}）`, value: `${it.key}（当前 ${scText}）` });
      }
    } else if (sec.kind === "table" && Array.isArray(sec.rows)) {
      const isCheckin = Array.isArray(sec.columns) && sec.columns[0] === "日期";
      for (const row of sec.rows.slice(0, 6)) {
        const first = typeof row[0] === "string" ? row[0] : "";
        if (!first) continue;
        const val = isCheckin ? `${first} 考勤签到` : first;
        out.push({ label: val, value: val });
      }
    } else if (sec.kind === "stats_and_collapse_table") {
      out.push({ label: "随堂测验记录", value: "随堂测验（请补充日期或题号）" });
    }
  }
  return out;
}

function renderAppealQuickChips() {
  if (!currentStudent) return;
  const suggestions = quickSuggestionsFor(currentStudent, els.appealCategory.value);
  if (suggestions.length === 0) {
    els.appealQuickRow.classList.add("hidden");
    els.appealQuickRow.innerHTML = "";
    return;
  }
  els.appealQuickRow.classList.remove("hidden");
  els.appealQuickRow.innerHTML =
    `<span class="appeal-quick-label">快捷填入：</span>` +
    suggestions
      .map(
        (s) =>
          `<button type="button" class="preset-btn js-appeal-quick" data-fill="${escapeHtml(s.value)}">${escapeHtml(s.label)}</button>`
      )
      .join("");
}

function updateAppealDraft() {
  if (!currentStudent || !bundle) return;
  const email = activeAppealEmail();
  const { course } = bundle;
  const stu = currentStudent;

  const catOption = els.appealCategory.selectedOptions?.[0];
  const catLabel = catOption ? catOption.textContent : "成绩异议";
  const targetText = els.appealTarget.value.trim() || "请补充具体项（如实验三 第1.1题）";
  const reasonText = els.appealReason.value.trim() || "（请写明按期已交原报告中的页码、扣分项及自动评分误判之处；不接受补交或后补材料）";

  const compSummary = (stu.components || [])
    .map((c) => `${c.label} 落袋 ${c.earnedScore.toFixed(2)} / 步调 ${c.paceScore.toFixed(2)}`)
    .join("；");

  const subject = `[成绩异议][${course.slug}] ${stu.studentId} ${stu.name} - ${catLabel} - ${targetText}`;
  const body = [
    `【所属课程】${course.officialName}（${course.slug}）`,
    `【学生姓名】${stu.name}`,
    `【学号】${stu.studentId}`,
    `【当前阶段记录】已落袋 ${stu.earnedTotal.toFixed(2)} / 100，步调过程分 ${stu.paceProcessTotal.toFixed(2)}（${compSummary}）`,
    `【异议类别】${catLabel}`,
    `【具体异议项】${targetText}`,
    `【异议理由与核查依据】`,
    reasonText,
    "",
    "（注：实验复核完全基于按期已提交的原始作业内容，不允许补交或后补截图/附件，仅在自动评分误判时受理。）",
  ].join("\n");

  els.appealPreviewSubject.textContent = subject;
  els.appealPreviewBody.textContent = body;
  els.btnSendMailto.href = `mailto:${mailtoAddress(email)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

function setupAppealHelper(stu) {
  const email = activeAppealEmail();
  if (!email) {
    els.appealCard.classList.add("hidden");
    return;
  }
  els.appealCard.classList.remove("hidden");
  els.appealEmailText.textContent = email;

  const opts = (stu.components || []).map((c) => ({
    id: c.id,
    label: c.preliminary ? `${c.label}（初评）` : c.label,
  }));
  opts.push({ id: "other", label: "总评计算口径 / 其他" });

  // 默认优先选中含初评的考核项（如实验作业），否则选第一项
  const defaultId = (stu.components || []).find((c) => c.preliminary)?.id || opts[0].id;
  els.appealCategory.innerHTML = opts
    .map((o) => `<option value="${escapeHtml(o.id)}">${escapeHtml(o.label)}</option>`)
    .join("");
  els.appealCategory.value = defaultId;
  els.appealTarget.value = "";
  els.appealReason.value = "";

  renderAppealQuickChips();
  updateAppealDraft();
}

// ---------------- 通用总评范围与预测引擎 ----------------
function renderBreakdownTable(stu, useBonus, bonusVal) {
  const { rubric } = bundle;
  const optBonus = rubric.optionalBonus || {};
  const targetId = optBonus.targetComponentId || "";
  const cap = Number(optBonus.cap || 0);
  const examWeight = Number(rubric.finalExamWeight || 0);

  const rowsHtml = [];
  let totEarned = 0;
  let totPace = 0;
  let totMax = 0;

  for (const comp of stu.components || []) {
    const isBonusTarget = useBonus && bonusVal > 0 && comp.id === targetId;
    const rows = comp.breakdownRows || [
      {
        name: `${comp.label}（${fmtNum(comp.weight)} 分）`,
        progress: comp.kpiSub || "—",
        earned: comp.earnedScore,
        pace: comp.paceScore,
        max: comp.maxPossible,
      },
    ];

    if (isBonusTarget && rows.length === 1) {
      const r = rows[0];
      const eObj = applyBonusToComponent(r.earned, comp.weight, bonusVal, cap);
      const pObj = applyBonusToComponent(r.pace, comp.weight, bonusVal, cap);
      const mObj = applyBonusToComponent(r.max, comp.weight, bonusVal, cap);
      totEarned += eObj.total;
      totPace += pObj.total;
      totMax += mObj.total;
      rowsHtml.push(`
        <tr>
          <td>${escapeHtml(r.name)}（含选做补分）</td>
          <td>${escapeHtml(r.progress)}</td>
          <td class="em-col">${eObj.total.toFixed(2)}</td>
          <td>${pObj.total.toFixed(2)}</td>
          <td>${mObj.total.toFixed(2)}</td>
        </tr>`);
    } else {
      for (const r of rows) {
        totEarned += Number(r.earned || 0);
        totPace += Number(r.pace || 0);
        totMax += Number(r.max || 0);
        rowsHtml.push(`
          <tr>
            <td>${escapeHtml(r.name)}</td>
            <td>${escapeHtml(r.progress)}</td>
            <td class="em-col">${Number(r.earned || 0).toFixed(2)}</td>
            <td>${Number(r.pace || 0).toFixed(2)}</td>
            <td>${Number(r.max || 0).toFixed(2)}</td>
          </tr>`);
      }
      if (isBonusTarget && rows.length > 1) {
        const eAdd = applyBonusToComponent(comp.earnedScore, comp.weight, bonusVal, cap).effectiveBonus;
        const pAdd = applyBonusToComponent(comp.paceScore, comp.weight, bonusVal, cap).effectiveBonus;
        const mAdd = applyBonusToComponent(comp.maxPossible, comp.weight, bonusVal, cap).effectiveBonus;
        totEarned += eAdd;
        totPace += pAdd;
        totMax += mAdd;
        rowsHtml.push(`
          <tr>
            <td>选做实验补分（${escapeHtml(comp.label)}）</td>
            <td>上限 +${fmtNum(cap)} 分，不超已损分值</td>
            <td class="em-col">+${eAdd.toFixed(2)}</td>
            <td>+${pAdd.toFixed(2)}</td>
            <td>+${mAdd.toFixed(2)}</td>
          </tr>`);
      }
    }
  }

  if (examWeight > 0) {
    totMax = Math.min(100, totMax + examWeight);
    rowsHtml.push(`
      <tr>
        <td>${escapeHtml(rubric.finalExamLabel || "期末考试")}（${fmtNum(examWeight)} 分）</td>
        <td>尚未开考（0 / 1 次）</td>
        <td class="em-col">0.00</td>
        <td>待考（0–${fmtNum(examWeight)}）</td>
        <td>${examWeight.toFixed(2)}</td>
      </tr>`);
  } else {
    totMax = Math.min(100, totMax);
  }

  els.semesterNote.textContent = rubric.semesterSummary || "按全学期固定口径核算";
  els.breakdownTbody.innerHTML = rowsHtml.join("");
  els.breakdownTfoot.innerHTML = `
    <td>合计（100 分）</td>
    <td>过程项已完成部分${examWeight > 0 ? " + 期末待考" : ""}</td>
    <td class="em-col">${totEarned.toFixed(2)}</td>
    <td>过程 ${totPace.toFixed(2)}${examWeight > 0 ? " + 期末" : ""}</td>
    <td>${totMax.toFixed(2)}</td>
  `;
}

function updatePresetHighlights() {
  const examVal = Number(els.examScoreNum.value);
  const bonusVal = Number(els.labBonusNum.value);
  document.querySelectorAll(".preset-btn").forEach((btn) => {
    const val = Number(btn.dataset.val);
    const active =
      (btn.dataset.target === "exam" && val === examVal) ||
      (btn.dataset.target === "bonus" && val === bonusVal);
    btn.classList.toggle("is-selected", active);
  });
}

function updatePrediction() {
  if (!currentStudent || !bundle) return;

  const stu = currentStudent;
  const { rubric } = bundle;
  const passLine = Number(rubric.passLine || 60);
  const examWeight = Number(rubric.finalExamWeight || 0);
  const optBonus = rubric.optionalBonus || {};
  const bonusEnabled = Boolean(optBonus.enabled && Number(optBonus.cap) > 0);
  const bonusCap = Number(optBonus.cap || 0);
  const bonusTargetId = optBonus.targetComponentId || "";

  const hasAppliedBonus = (stu.components || []).some((c) => c.id === bonusTargetId && c.bonusApplied);
  const usePace = els.chkUsePace.checked;
  const useExam = examWeight > 0 && els.chkUseExam.checked;
  const useBonus = bonusEnabled && !hasAppliedBonus && els.chkUseBonus.checked;
  const examScore = clamp(els.examScoreNum.value, 0, 100);
  const bonusVal = useBonus ? clamp(els.labBonusNum.value, 0, bonusCap) : 0;

  els.optCardPace.classList.toggle("is-active", usePace);
  els.optCardExam.classList.toggle("is-active", useExam);
  els.optCardBonus.classList.toggle("is-active", useBonus);
  els.examControlBody.classList.toggle("hidden", !useExam);
  els.examFoot.classList.toggle("hidden", useExam);
  els.bonusControlBody.classList.toggle("hidden", !useBonus);
  els.bonusFoot.classList.toggle("hidden", useBonus);

  // 逐项计算过程分下限、上限、步调单点
  let procLow = 0;
  let procHigh = 0;
  let paceProcTotal = 0;
  let maxProcTotal = 0;
  const singlePieces = [];
  let bonusTargetNote = "";

  const metaColorMap = new Map(
    (rubric.components || []).map((c, idx) => [c.id, c.color || DEFAULT_COLORS[idx % DEFAULT_COLORS.length]])
  );

  for (const comp of stu.components || []) {
    const color = metaColorMap.get(comp.id) || DEFAULT_COLORS[0];
    const isTarget = useBonus && comp.id === bonusTargetId;

    const earnedObj = isTarget
      ? applyBonusToComponent(comp.earnedScore, comp.weight, bonusVal, bonusCap)
      : { total: comp.earnedScore, effectiveBonus: 0, maxAllowed: 0 };
    const paceObj = isTarget
      ? applyBonusToComponent(comp.paceScore, comp.weight, bonusVal, bonusCap)
      : { total: comp.paceScore, effectiveBonus: 0, maxAllowed: 0 };
    const maxObj = isTarget
      ? applyBonusToComponent(comp.maxPossible, comp.weight, bonusVal, bonusCap)
      : { total: comp.maxPossible, effectiveBonus: 0, maxAllowed: 0 };

    paceProcTotal += paceObj.total;
    maxProcTotal += maxObj.total;

    if (usePace) {
      procLow += paceObj.total;
      procHigh += paceObj.total;
      singlePieces.push({
        label: comp.label,
        val: paceObj.total,
        baseVal: comp.paceScore,
        bonusVal: paceObj.effectiveBonus,
        color,
      });
      if (isTarget) {
        bonusTargetNote =
          paceObj.maxAllowed < 0.01
            ? `按当前步调${comp.label}已达满分 ${fmtNum(comp.weight)} 分，无需选做补分。`
            : `按当前步调${comp.label}基础 ${comp.paceScore.toFixed(2)} / ${fmtNum(comp.weight)}，选做生效 +${paceObj.effectiveBonus.toFixed(2)} 分（可补上限 +${paceObj.maxAllowed.toFixed(2)}）。`;
      }
    } else {
      procLow += earnedObj.total;
      procHigh += maxObj.total;
      if (isTarget) {
        bonusTargetNote =
          `选做使${comp.label}下限生效 +${earnedObj.effectiveBonus.toFixed(2)} 分（→ ${earnedObj.total.toFixed(2)}），上限生效 +${maxObj.effectiveBonus.toFixed(2)} 分（→ ${maxObj.total.toFixed(2)} / ${fmtNum(comp.weight)}）。`;
      }
    }
  }

  const processWeight = (stu.components || []).reduce((acc, c) => acc + Number(c.weight || 0), 0);
  els.paceFoot.textContent = usePace
    ? `已勾选：按当前步调延续，过程分预计 ${procLow.toFixed(2)} / ${fmtNum(processWeight)}。`
    : `未勾选：过程分范围 ${procLow.toFixed(2)}（后续全 0）~ ${procHigh.toFixed(2)}（后续全满）。`;

  if (useBonus) {
    els.labBonusNote.textContent = bonusTargetNote || `选做补分上限 +${fmtNum(bonusCap)} 分。`;
  }

  // 期末贡献
  const examLow = examWeight > 0 ? (useExam ? examScore * (examWeight / 100) : 0) : 0;
  const examHigh = examWeight > 0 ? (useExam ? examScore * (examWeight / 100) : examWeight) : 0;
  if (examWeight > 0) {
    els.examContribText.textContent = `折算${rubric.finalExamLabel || "期末"}分：${(examScore * (examWeight / 100)).toFixed(2)} / ${fmtNum(examWeight)}`;
  }

  const totalLow = Math.min(100, procLow + examLow);
  const totalHigh = Math.min(100, procHigh + examHigh);
  const isSinglePoint = Math.abs(totalHigh - totalLow) < 0.005;
  const bonusTag = useBonus ? " · 含选做补分" : "";

  if (isSinglePoint) {
    const examPartLabel = examWeight > 0 ? ` + 预计期末 ${examScore} 分` : "";
    els.predModeLabel.textContent = `预测期末总评（按当前步调${examPartLabel}${bonusTag}）`;
    els.predMainVal.textContent = totalLow.toFixed(1);
    const gm = gradeMeta(totalLow);
    els.predGradeBadge.textContent = gm.label;
    els.predGradeBadge.className = `grade-badge ${gm.cls}`;

    const formulaParts = singlePieces.map((p) =>
      p.bonusVal > 0
        ? `${p.label} ${p.baseVal.toFixed(2)}+选做${p.bonusVal.toFixed(2)}`
        : `${p.label} ${p.val.toFixed(2)}`
    );
    if (examWeight > 0) formulaParts.push(`期末预估 ${examLow.toFixed(2)}`);
    els.predBreakdown.innerHTML = `<div>${escapeHtml(formulaParts.join(" + "))} = <strong>${totalLow.toFixed(2)}</strong></div>`;

    els.rangeVisWrap.classList.add("hidden");
    els.stackVisWrap.classList.remove("hidden");

    const allPieces = examWeight > 0
      ? [...singlePieces, { label: "期末预估", val: examLow, color: EXAM_COLOR }]
      : singlePieces;

    els.stackBar.innerHTML =
      allPieces
        .map(
          (p) =>
            `<div class="seg" style="width:${clamp(p.val, 0, 100).toFixed(2)}%;background:${escapeHtml(p.color)}" title="${escapeHtml(p.label)}"></div>`
        )
        .join("") +
      `<div class="pass-marker" style="left:${passLine}%" title="及格线 ${passLine} 分"><span>${passLine}</span></div>`;

    els.stackLegend.innerHTML = allPieces
      .map(
        (p) =>
          `<span><i class="dot-c" style="background:${escapeHtml(p.color)}"></i>${escapeHtml(p.label)} <b>${p.val.toFixed(2)}</b></span>`
      )
      .join("");
  } else {
    if (!usePace && !useExam) {
      els.predModeLabel.textContent = `总评得分范围（后续全 0 分 ~ 后续全满分${bonusTag}）`;
    } else if (usePace && !useExam) {
      els.predModeLabel.textContent = `总评得分范围（按当前步调 · 期末 0 ~ 100 分${bonusTag}）`;
    } else {
      els.predModeLabel.textContent = `总评得分范围（预计期末 ${examScore} 分 · 后续过程 0 ~ 满分${bonusTag}）`;
    }

    els.predMainVal.textContent = `${totalLow.toFixed(1)} ~ ${totalHigh.toFixed(1)}`;
    const rb = rangeBadgeMeta(totalLow, totalHigh, passLine);
    els.predGradeBadge.textContent = rb.label;
    els.predGradeBadge.className = `grade-badge ${rb.cls}`;

    const lowDesc = usePace
      ? `下限 <strong>${totalLow.toFixed(2)}</strong> = 过程步调 ${procLow.toFixed(2)}${examWeight > 0 ? " + 期末 0" : ""}`
      : `下限 <strong>${totalLow.toFixed(2)}</strong> = 已落袋过程 ${procLow.toFixed(2)}${useExam ? ` + 期末 ${examLow.toFixed(2)}` : " + 后续全 0"}`;
    const highDesc = usePace
      ? `上限 <strong>${totalHigh.toFixed(2)}</strong> = 过程步调 ${procHigh.toFixed(2)}${examWeight > 0 ? ` + 期末满分 ${fmtNum(examWeight)}` : ""}`
      : `上限 <strong>${totalHigh.toFixed(2)}</strong> = 过程全满 ${procHigh.toFixed(2)}${examWeight > 0 ? ` + ${useExam ? `期末 ${examHigh.toFixed(2)}` : `期末满分 ${fmtNum(examWeight)}`}` : ""}`;
    els.predBreakdown.innerHTML = `<div>${lowDesc}</div><div>${highDesc}</div>`;

    els.stackVisWrap.classList.add("hidden");
    els.rangeVisWrap.classList.remove("hidden");
    els.rangeFloor.style.width = `${totalLow.toFixed(2)}%`;
    els.rangeSpan.style.left = `${totalLow.toFixed(2)}%`;
    els.rangeSpan.style.width = `${Math.max(0, totalHigh - totalLow).toFixed(2)}%`;
    els.rangePassMarker.style.left = `${passLine}%`;
    els.rangePassMarker.querySelector("span").textContent = String(passLine);
    els.legLow.textContent = totalLow.toFixed(1);
    els.legSpan.textContent = `+${Math.max(0, totalHigh - totalLow).toFixed(1)}`;
    els.legHigh.textContent = totalHigh.toFixed(1);
  }

  // 目标总评反推
  if (examWeight > 0) {
    const refProc = usePace ? paceProcTotal : maxProcTotal;
    els.targetHeading.textContent = usePace
      ? `目标总评反推 · 按当前步调（过程 ${refProc.toFixed(1)} 分）`
      : `目标总评反推 · 若后续过程拿满（过程 ${refProc.toFixed(1)} 分）`;

    els.targetGrid.innerHTML = TARGET_GOALS.map((goal) => {
      const needRaw = (goal - refProc) / (examWeight / 100);
      const paceNeedRaw = (goal - paceProcTotal) / (examWeight / 100);
      const goalLabel = goal === passLine ? `${goal} 及格` : `${goal} 分`;

      const subHintPace = !usePace
        ? (paceNeedRaw <= 0
            ? "步调已稳"
            : paceNeedRaw > 100
              ? "步调>100"
              : `步调需 ${Math.ceil(paceNeedRaw)}`)
        : "";

      if (needRaw <= 0) {
        return `
          <button type="button" class="target-tile is-easy" data-set-exam="0">
            <div class="target-goal">冲 ${goalLabel}</div>
            <div class="target-need">0 分</div>
            <div class="target-hint">${subHintPace || "已稳达标"}</div>
          </button>`;
      }
      if (needRaw > 100) {
        return `
          <div class="target-tile is-impossible">
            <div class="target-goal">冲 ${goalLabel}</div>
            <div class="target-need">需 ${needRaw.toFixed(1)}</div>
            <div class="target-hint">超出卷面满分</div>
          </div>`;
      }
      const ceilInt = Math.ceil(needRaw);
      return `
        <button type="button" class="target-tile" data-set-exam="${ceilInt}">
          <div class="target-goal">冲 ${goalLabel}</div>
          <div class="target-need">${needRaw.toFixed(1)}</div>
          <div class="target-hint">${subHintPace || `约 ${ceilInt} 分起`}</div>
        </button>`;
    }).join("");
  }

  renderBreakdownTable(stu, useBonus, bonusVal);
  updatePresetHighlights();
}

// ---------------- 路由与课程切换 ----------------
function resetPredictorDefaults() {
  const cap = Number(bundle?.rubric?.optionalBonus?.cap || 6);
  els.chkUsePace.checked = false;
  els.chkUseExam.checked = false;
  els.chkUseBonus.checked = false;
  els.examScoreRange.value = "75";
  els.examScoreNum.value = "75";
  els.labBonusRange.value = String(cap);
  els.labBonusNum.value = String(cap);
  updatePrediction();
}

function showLookupError(msg) {
  if (!msg) {
    els.lookupError.classList.add("hidden");
    els.lookupError.textContent = "";
    return;
  }
  els.lookupError.textContent = msg;
  els.lookupError.classList.remove("hidden");
}

function showEnvError(msg) {
  if (!msg) {
    els.envAlert.classList.add("hidden");
    els.envAlert.textContent = "";
    return;
  }
  els.envAlert.textContent = msg;
  els.envAlert.classList.remove("hidden");
}

function renderCatalogView() {
  bundle = null;
  currentCourseEntry = null;
  currentStudent = null;
  showEnvError("");
  showLookupError("");

  document.title = "课程阶段得分查询与总评预测";
  els.heroEyebrow.textContent = "教学成绩查询与总评预测平台";
  els.courseTitle.textContent = "课程阶段得分查询与总评预测";
  els.courseSubtitle.textContent = "请选择当前开放查询的课程";
  els.snapshotPill.textContent = `开放课程：${(catalog?.courses || []).length} 门`;
  els.weightStrip.classList.add("hidden");
  els.btnBackCatalog.classList.add("hidden");
  els.lookupCard.classList.add("hidden");
  els.resultArea.classList.add("hidden");
  els.catalogView.classList.remove("hidden");
  els.footerText.textContent = "课程阶段得分查询与总评预测 · 仅供学习规划参考";
  const defaultEmail = catalog?.appealEmail || catalog?.courses?.[0]?.appealEmail || DEFAULT_APPEAL_EMAIL;
  if (els.footerAppealLink) {
    els.footerAppealLink.textContent = `成绩异议邮箱：${defaultEmail}`;
    els.footerAppealLink.href = `mailto:${mailtoAddress(defaultEmail)}`;
  }

  const list = catalog?.courses || [];
  if (list.length === 0) {
    els.catalogGrid.innerHTML = `<p class="muted">当前暂无开放查询的课程。</p>`;
    return;
  }

  els.catalogGrid.innerHTML = list
    .map(
      (c) => `
      <button type="button" class="catalog-card" data-slug="${escapeHtml(c.slug)}">
        <span class="catalog-term">${escapeHtml(c.term)}${c.college ? ` · ${escapeHtml(c.college)}` : ""}</span>
        <span class="catalog-name">${escapeHtml(c.officialName)}</span>
        <span class="catalog-class">${escapeHtml(c.teachingClass)}</span>
        <span class="catalog-summary">${escapeHtml(c.summary || "")}</span>
        <span class="catalog-foot">
          <span>快照：${escapeHtml(c.snapshotDate)}</span>
          <span>进入查询 →</span>
        </span>
      </button>`
    )
    .join("");
}

async function openCourse(slug, pushHistory = true) {
  const entry = (catalog?.courses || []).find((c) => c.slug === slug);
  if (!entry) {
    renderCatalogView();
    showEnvError(`未找到代号为「${slug}」的开放课程，请从下方列表中选择。`);
    return;
  }

  showEnvError("");
  showLookupError("");
  currentCourseEntry = entry;
  currentStudent = null;

  if (pushHistory) {
    const nextUrl = `${window.location.pathname}?c=${encodeURIComponent(slug)}`;
    window.history.pushState({ slug }, "", nextUrl);
  }

  els.catalogView.classList.add("hidden");
  els.resultArea.classList.add("hidden");
  els.lookupCard.classList.remove("hidden");
  els.btnBackCatalog.classList.remove("hidden");
  els.snapshotPill.textContent = "加载课程数据中…";
  els.btnSubmit.disabled = true;

  try {
    const resp = await fetch(entry.dataPath, { cache: "no-store" });
    if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
    bundle = await resp.json();
  } catch (err) {
    showEnvError(`课程加密数据包加载失败（${err.message}）。`);
    return;
  }

  const { course, rubric } = bundle;
  document.title = `${course.officialName} · 成绩查询与总评预测`;
  els.heroEyebrow.textContent = `${course.term}${course.college ? ` · ${course.college}` : ""}`;
  els.courseTitle.textContent = course.officialName;
  els.courseSubtitle.innerHTML = `${escapeHtml(course.teachingClass)}<span class="dot">·</span><span>阶段性得分查询与总评得分范围预测</span>`;
  els.snapshotPill.textContent = `数据快照：${course.snapshotDate}`;
  els.footerText.textContent = `《${course.officialName}》${course.term ? ` · ${course.term}` : ""} · 仅供学习规划参考`;
  const appealEmail = activeAppealEmail();
  if (els.footerAppealLink) {
    els.footerAppealLink.textContent = `成绩异议邮箱：${appealEmail}`;
    els.footerAppealLink.href = `mailto:${mailtoAddress(appealEmail)}`;
  }

  // 动态权重徽章
  const chips = (rubric.components || []).map((c) =>
    `<span class="weight-chip active">${escapeHtml(c.label)} <strong>${fmtNum(c.weight)}%</strong>${c.badge ? `<em>${escapeHtml(c.badge)}</em>` : ""}</span>`
  );
  if (Number(rubric.finalExamWeight || 0) > 0) {
    chips.push(
      `<span class="weight-chip pending">${escapeHtml(rubric.finalExamLabel || "期末考试")} <strong>${fmtNum(rubric.finalExamWeight)}%</strong><em>${escapeHtml(rubric.finalExamStatus || "待考")}</em></span>`
    );
  }
  els.weightStrip.innerHTML = chips.join("");
  els.weightStrip.classList.remove("hidden");

  els.btnSubmit.disabled = false;
  els.inputId.value = "";
  els.inputName.value = "";
}

// ---------------- 事件绑定与入口 ----------------
function bindPair(rangeEl, numEl, min, max) {
  rangeEl.addEventListener("input", () => {
    numEl.value = rangeEl.value;
    updatePrediction();
  });
  numEl.addEventListener("input", () => {
    if (numEl.value === "") return;
    rangeEl.value = clamp(numEl.value, min, max);
    updatePrediction();
  });
  numEl.addEventListener("blur", () => {
    const v = clamp(numEl.value, min, max);
    numEl.value = v;
    rangeEl.value = v;
    updatePrediction();
  });
}

function bindPresetButtons() {
  document.querySelectorAll(".preset-btn[data-target]").forEach((btn) => {
    if (btn.dataset.bound === "1") return;
    btn.dataset.bound = "1";
    btn.addEventListener("click", () => {
      const val = btn.dataset.val;
      if (btn.dataset.target === "exam") {
        els.chkUseExam.checked = true;
        els.examScoreRange.value = val;
        els.examScoreNum.value = val;
      } else if (btn.dataset.target === "bonus") {
        els.chkUseBonus.checked = true;
        els.labBonusRange.value = val;
        els.labBonusNum.value = val;
      }
      updatePrediction();
    });
  });
}

async function init() {
  if (!window.crypto || !window.crypto.subtle) {
    showEnvError(
      "当前浏览器环境未启用 Web Crypto 加密接口（例如直接以 file:// 方式打开本地文件）。请通过 GitHub Pages 的 HTTPS 网址访问，或在本地通过 http://localhost 预览。"
    );
    return;
  }

  try {
    const resp = await fetch(CATALOG_URL, { cache: "no-store" });
    if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
    catalog = await resp.json();
  } catch (err) {
    showEnvError(`课程目录加载失败（${err.message}）。若在本地预览，请使用本地 HTTP 服务打开本页面。`);
    return;
  }

  els.catalogGrid.addEventListener("click", (ev) => {
    const card = ev.target.closest("[data-slug]");
    if (!card) return;
    void openCourse(card.dataset.slug, true);
  });

  els.btnBackCatalog.addEventListener("click", () => {
    window.history.pushState({}, "", window.location.pathname);
    renderCatalogView();
  });

  window.addEventListener("popstate", () => {
    const slug = new URLSearchParams(window.location.search).get("c");
    if (slug) void openCourse(slug, false);
    else renderCatalogView();
  });

  els.chkUsePace.addEventListener("change", updatePrediction);
  els.chkUseExam.addEventListener("change", updatePrediction);
  els.chkUseBonus.addEventListener("change", updatePrediction);

  bindPair(els.examScoreRange, els.examScoreNum, 0, 100);
  bindPair(els.labBonusRange, els.labBonusNum, 0, 20);
  bindPresetButtons();

  els.targetGrid.addEventListener("click", (ev) => {
    const tile = ev.target.closest("[data-set-exam]");
    if (!tile) return;
    const val = tile.dataset.setExam;
    els.chkUseExam.checked = true;
    els.examScoreRange.value = val;
    els.examScoreNum.value = val;
    updatePrediction();
  });

  els.btnResetPred.addEventListener("click", resetPredictorDefaults);

  els.appealCategory.addEventListener("change", () => {
    renderAppealQuickChips();
    updateAppealDraft();
  });
  els.appealTarget.addEventListener("input", updateAppealDraft);
  els.appealReason.addEventListener("input", updateAppealDraft);
  els.appealQuickRow.addEventListener("click", (ev) => {
    const btn = ev.target.closest(".js-appeal-quick");
    if (!btn) return;
    els.appealTarget.value = btn.dataset.fill || "";
    updateAppealDraft();
    els.appealTarget.focus();
  });
  els.btnCopyEmail.addEventListener("click", () => copyTextSafe(activeAppealEmail(), "收件邮箱"));
  els.btnCopySubject.addEventListener("click", () => copyTextSafe(els.appealPreviewSubject.textContent, "邮件主题"));
  els.btnCopyBody.addEventListener("click", () => copyTextSafe(els.appealPreviewBody.textContent, "邮件正文"));
  els.footerAppealLink.addEventListener("click", (ev) => {
    if (currentStudent && els.appealCard && !els.appealCard.classList.contains("hidden")) {
      ev.preventDefault();
      els.appealCard.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  });

  els.btnLogout.addEventListener("click", () => {
    currentStudent = null;
    els.resultArea.classList.add("hidden");
    els.lookupCard.classList.remove("hidden");
    els.inputId.value = "";
    els.inputName.value = "";
    showLookupError("");
    els.inputId.focus();
  });

  els.lookupForm.addEventListener("submit", async (ev) => {
    ev.preventDefault();
    showLookupError("");

    const sid = normalizeId(els.inputId.value);
    const sname = normalizeName(els.inputName.value);
    if (!sid || !sname) {
      showLookupError("请同时填写学号与姓名。");
      return;
    }

    els.btnSubmit.disabled = true;
    const oldText = els.btnSubmit.textContent;
    els.btnSubmit.textContent = "本地校验解密中…";

    try {
      const stu = await decryptStudent(sid, sname);
      if (!stu) {
        showLookupError("未找到匹配记录，请核对学号与姓名是否准确（无需多余空格）。");
        return;
      }
      currentStudent = stu;
      renderStudentDetails(stu);
      resetPredictorDefaults();
      els.lookupCard.classList.add("hidden");
      els.resultArea.classList.remove("hidden");
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (err) {
      showLookupError(`解密过程出现异常：${err.message}`);
    } finally {
      els.btnSubmit.disabled = false;
      els.btnSubmit.textContent = oldText;
    }
  });

  const initialSlug = new URLSearchParams(window.location.search).get("c");
  if (initialSlug) {
    await openCourse(initialSlug, false);
  } else {
    renderCatalogView();
  }
}

init();
