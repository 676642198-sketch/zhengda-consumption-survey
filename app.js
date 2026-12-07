(() => {
  "use strict";

  const form = document.getElementById("surveyForm");
  const qualifiedSections = Array.from(form.querySelectorAll("[data-qualified-only]"));
  const screenoutBanner = document.getElementById("screenoutBanner");
  const branchUsers = document.getElementById("branchUsers");
  const branchNonUsers = document.getElementById("branchNonUsers");
  const resultPanel = document.getElementById("resultPanel");

  const topProgressBar = document.getElementById("topProgressBar");
  const railProgressCount = document.getElementById("railProgressCount");
  const railProgressFill = document.getElementById("railProgressFill");
  const railBranchHint = document.getElementById("railBranchHint");
  const mobileProgressText = document.getElementById("mobileProgressText");
  const submitStatusText = document.getElementById("submitStatusText");

  const blueprintToggle = document.getElementById("blueprintToggle");
  const mobileBlueprintToggle = document.getElementById("mobileBlueprintToggle");
  const fillDemoBtn = document.getElementById("fillDemoBtn");
  const resetFormBtn = document.getElementById("resetFormBtn");
  const editAgainBtn = document.getElementById("editAgainBtn");
  const exportJsonBtn = document.getElementById("exportJsonBtn");
  const exportCsvBtn = document.getElementById("exportCsvBtn");

  let lastSubmission = null;
  let surveyStartTime = Date.now();

  /* -------------------------------
     1. 竞赛批注视图切换
     ------------------------------- */
  function setBlueprintMode(enabled) {
    document.body.classList.toggle("show-blueprint", enabled);
    [blueprintToggle, mobileBlueprintToggle].forEach((btn) => {
      if (!btn) return;
      btn.setAttribute("aria-pressed", String(enabled));
      btn.classList.toggle("is-active", enabled);
    });
    if (blueprintToggle) {
      const label = blueprintToggle.querySelector("span:last-child");
      if (label) label.textContent = enabled ? "隐藏竞赛设计批注" : "显示竞赛设计批注";
    }
  }

  [blueprintToggle, mobileBlueprintToggle].forEach((btn) => {
    if (!btn) return;
    btn.addEventListener("click", () => {
      const next = !document.body.classList.contains("show-blueprint");
      setBlueprintMode(next);
    });
  });

  /* -------------------------------
     2. 甄别逻辑与条件跳题分支
     ------------------------------- */
  function getCheckedValues(name) {
    return Array.from(form.querySelectorAll(`input[name="${name}"]:checked`)).map((el) => el.value);
  }

  function updateScreeningAndBranches() {
    const q1Val = getCheckedValues("q1")[0] || "";
    const isScreenedOut = q1Val === "非在校生";

    screenoutBanner.hidden = !isScreenedOut;
    qualifiedSections.forEach((sec) => {
      sec.hidden = isScreenedOut;
    });

    const q11Vals = getCheckedValues("q11");
    const hasExclusiveNonUser = q11Vals.includes("未使用过任何超前消费工具");
    const hasCreditTools = q11Vals.some((v) => v !== "未使用过任何超前消费工具");

    branchUsers.hidden = !hasCreditTools;
    branchNonUsers.hidden = !hasExclusiveNonUser;

    if (isScreenedOut) {
      railBranchHint.textContent = "已触发样本甄别终止（非在读高校学生）";
    } else if (hasCreditTools) {
      railBranchHint.textContent = "当前分支：超前消费使用人群（含 Q12–Q16）";
    } else if (hasExclusiveNonUser) {
      railBranchHint.textContent = "当前分支：未使用超前消费人群（已跳至原因题）";
    } else {
      railBranchHint.textContent = "含动态跳题分支，将在 Q11 后自动匹配题目";
    }

    updateProgress();
  }

  /* -------------------------------
     3. 多选题上限与互斥选项处理
     ------------------------------- */
  function handleCheckboxRules(target) {
    const block = target.closest(".question-block");
    if (!block) return;
    const name = target.name;
    const allInputs = Array.from(block.querySelectorAll(`input[name="${name}"]`));

    // Q11 互斥控制
    if (target.dataset.exclusive === "true" && target.checked) {
      allInputs.forEach((input) => {
        if (input !== target) input.checked = false;
      });
    } else if (target.checked) {
      allInputs.forEach((input) => {
        if (input.dataset.exclusive === "true") input.checked = false;
      });
    }

    // 最多选 N 项控制
    const maxAllowed = Number(block.dataset.max || 0);
    if (maxAllowed > 0) {
      const checked = allInputs.filter((input) => input.checked);
      if (checked.length > maxAllowed) {
        target.checked = false;
        showBlockError(block, `本题最多选择 ${maxAllowed} 项，如需调整请先取消一项。`);
        return;
      }
    }

    clearBlockError(block);
  }

  /* -------------------------------
     4. 题目可见性与作答校验
     ------------------------------- */
  function isBlockActive(block) {
    if (block.closest("[hidden]")) return false;
    return true;
  }

  function isBlockAnswered(block) {
    if (block.dataset.type === "matrix") {
      const rows = Array.from(block.querySelectorAll(".likert-row"));
      return rows.every((row) => row.querySelector("input:checked") !== null);
    }

    const textInput = block.querySelector("textarea, input[type='text']");
    if (textInput) {
      return textInput.value.trim().length > 0;
    }

    return block.querySelector("input:checked") !== null;
  }

  function getActiveRequiredBlocks() {
    return Array.from(form.querySelectorAll(".question-block[data-required='true']")).filter(isBlockActive);
  }

  function updateProgress() {
    const requiredBlocks = getActiveRequiredBlocks();
    const total = requiredBlocks.length;
    const done = requiredBlocks.filter(isBlockAnswered).length;
    const pct = total === 0 ? 0 : Math.round((done / total) * 100);

    topProgressBar.style.width = `${pct}%`;
    railProgressFill.style.width = `${pct}%`;
    railProgressCount.textContent = `${done} / ${total}`;
    mobileProgressText.textContent = `${done} / ${total} 必答题`;

    if (done === total && total > 0) {
      submitStatusText.textContent = "所有必答题已完成，您可以核对后提交答卷。";
    } else {
      submitStatusText.textContent = `已完成 ${done} / ${total} 道必答题，标 * 项为必填。`;
    }
  }

  function showBlockError(block, message) {
    block.classList.add("has-error");
    const errEl = block.querySelector(".field-error");
    if (errEl) errEl.textContent = message;
  }

  function clearBlockError(block) {
    block.classList.remove("has-error");
    block.querySelectorAll(".likert-row.has-row-error").forEach((r) => r.classList.remove("has-row-error"));
    const errEl = block.querySelector(".field-error");
    if (errEl) errEl.textContent = "";
  }

  function validateSurvey() {
    const requiredBlocks = getActiveRequiredBlocks();
    let firstInvalidBlock = null;

    requiredBlocks.forEach((block) => {
      clearBlockError(block);

      if (block.dataset.type === "matrix") {
        const rows = Array.from(block.querySelectorAll(".likert-row"));
        let missingCount = 0;
        rows.forEach((row) => {
          if (!row.querySelector("input:checked")) {
            row.classList.add("has-row-error");
            missingCount += 1;
          }
        });
        if (missingCount > 0) {
          showBlockError(block, `尚有 ${missingCount} 行评分未选择，请补全本组量表。`);
          if (!firstInvalidBlock) firstInvalidBlock = block;
        }
        return;
      }

      if (!isBlockAnswered(block)) {
        const titleText = block.querySelector(".q-title")?.textContent?.replace("*", "").trim() || "该题";
        showBlockError(block, `请完成本题作答：${titleText.slice(0, 22)}${titleText.length > 22 ? "…" : ""}`);
        if (!firstInvalidBlock) firstInvalidBlock = block;
      }
    });

    if (firstInvalidBlock) {
      firstInvalidBlock.scrollIntoView({ behavior: "smooth", block: "center" });
      return false;
    }
    return true;
  }

  /* -------------------------------
     5. 收集数据与生成即时画像分析
     ------------------------------- */
  function collectFormData() {
    const durationSec = Math.max(1, Math.round((Date.now() - surveyStartTime) / 1000));
    const singleNames = ["q1", "q2", "q3", "q4", "q6", "q8", "q10", "q12", "q13", "q16a", "q17"];
    const multiNames = ["q5", "q7", "q11", "q14", "q15", "q16b", "q19"];
    const likertQ9 = ["q9_a", "q9_b", "q9_c", "q9_d", "q9_e", "q9_f"];
    const likertQ18 = ["q18_a", "q18_b", "q18_c", "q18_d"];

    const data = {
      meta: {
        surveyId: "ZDC-2026-FIN",
        submittedAt: new Date().toISOString(),
        durationSeconds: durationSec
      },
      answers: {}
    };

    singleNames.forEach((name) => {
      const val = getCheckedValues(name)[0] || null;
      if (val !== null) data.answers[name] = val;
    });

    multiNames.forEach((name) => {
      const vals = getCheckedValues(name);
      if (vals.length > 0) data.answers[name] = vals;
    });

    likertQ9.forEach((name) => {
      const val = getCheckedValues(name)[0];
      if (val) data.answers[name] = Number(val);
    });

    likertQ18.forEach((name) => {
      const val = getCheckedValues(name)[0];
      if (val) data.answers[name] = Number(val);
    });

    data.answers.q20 = document.getElementById("q20Input").value.trim();
    data.answers.q21 = document.getElementById("q21Input").value.trim();

    data.qualityCheck = {
      attentionCheckPassed: data.answers.q9_e === 4,
      branch: (data.answers.q11 || []).includes("未使用过任何超前消费工具") ? "non_user" : "credit_user"
    };

    return data;
  }

  function computePersona(data) {
    const a = data.answers;

    // 理性规划指数 (0 - 100)：正向项 q9_a, q9_b, q9_f；反向项 q9_c, q9_d；加上记账习惯 q8
    const q9a = a.q9_a || 3;
    const q9b = a.q9_b || 3;
    const q9cRev = 6 - (a.q9_c || 3);
    const q9dRev = 6 - (a.q9_d || 3);
    const q9f = a.q9_f || 3;
    const rawScaleAvg = (q9a + q9b + q9cRev + q9dRev + q9f) / 5; // 1..5

    let bonus = 0;
    if (a.q8 === "严格预算并复盘") bonus = 10;
    else if (a.q8 === "偶尔查看账单") bonus = 4;
    else if (a.q8 === "从不做预算") bonus = -6;

    const rationalScore = Math.max(15, Math.min(99, Math.round(((rawScaleAvg - 1) / 4) * 85 + 10 + bonus)));

    // 信用依赖度判断
    let creditLevel = "零使用（现金型）";
    let creditScoreNum = 0;

    if (data.qualityCheck.branch === "credit_user") {
      const ratioMap = {
        "10%及以下": 1,
        "11%-30%": 2,
        "31%-50%": 3,
        "51%-80%": 4,
        "80%以上": 5
      };
      const repayMap = {
        "轻松全额按时还清": 1,
        "按时还但压缩下月开支": 2,
        "使用过最低还款或分期": 4,
        "曾逾期或跨平台周转": 5
      };
      const ratioPt = ratioMap[a.q13] || 2;
      const repayPt = repayMap[a.q16a] || 1;
      creditScoreNum = ratioPt + repayPt;

      if (creditScoreNum <= 3) creditLevel = "低（工具便利型）";
      else if (creditScoreNum <= 6) creditLevel = "中（周转平衡型）";
      else creditLevel = "偏高（需警惕负债）";
    }

    let personaType = "";
    let personaSummary = "";

    if (data.qualityCheck.branch === "non_user" && rationalScore >= 68) {
      personaType = "稳健储蓄派";
      personaSummary = "您具备清晰的预算边界与延迟满足能力，日常坚持量入为出并保留应急结余，几乎不受直播促单或信用透支诱导。";
    } else if (data.qualityCheck.branch === "non_user") {
      personaType = "朴素现金派";
      personaSummary = "您远离信贷透支风险，但日常预算规划或抗促销冲动能力仍有提升空间，建议尝试简单的月度记账复盘。";
    } else if (rationalScore >= 68 && creditScoreNum <= 3) {
      personaType = "精明工具派";
      personaSummary = "您虽然使用花呗或免息分期等工具，但主要出于支付便利或折扣优惠，能够严守预算边界并轻松全额还款，属于典型的“驾驭工具而非被工具牵引”。";
    } else if (creditScoreNum >= 7) {
      personaType = "高杠杆承压型";
      personaSummary = "您当前的超前消费占比较高或已伴随还款挤压感。建议暂停非刚需分期，梳理各平台实际年化利率（APR），逐步建立月度现金流缓冲。";
    } else {
      personaType = "弹性平衡型";
      personaSummary = "您在享受信用支付带来的现金流灵活性的同时，基本保持了整体可控，但在直播种草与促销节点仍建议设定硬性支出上限。";
    }

    return { rationalScore, creditLevel, personaType, personaSummary };
  }

  function renderResult(data) {
    const persona = computePersona(data);
    document.getElementById("personaType").textContent = persona.personaType;
    document.getElementById("rationalScore").textContent = `${persona.rationalScore} / 100`;
    document.getElementById("creditLevel").textContent = persona.creditLevel;
    document.getElementById("personaSummary").textContent = persona.personaSummary;

    const qcEl = document.getElementById("qualityCheckNote");
    qcEl.textContent = data.qualityCheck.attentionCheckPassed
      ? `质控校验通过（作答耗时 ${data.meta.durationSeconds} 秒 · 注意力检验正确）`
      : `提示：第 Q9 注意力检验项未按要求选择“4（比较符合）”，正式调研清洗时该类样本通常会被复核。`;

    form.hidden = true;
    resultPanel.hidden = false;
    resultPanel.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  /* -------------------------------
     6. 表单提交与导出工具
     ------------------------------- */
  form.addEventListener("submit", (e) => {
    e.preventDefault();
    if (!validateSurvey()) return;

    lastSubmission = collectFormData();
    try {
      localStorage.setItem("zhengda_last_survey_response", JSON.stringify(lastSubmission));
    } catch (_) {
      // 忽略无痕模式存储限制
    }
    renderResult(lastSubmission);
  });

  function downloadFile(filename, content, mimeType) {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  exportJsonBtn.addEventListener("click", () => {
    if (!lastSubmission) return;
    downloadFile(
      `zhengda-survey-${Date.now()}.json`,
      JSON.stringify(lastSubmission, null, 2),
      "application/json;charset=utf-8"
    );
  });

  exportCsvBtn.addEventListener("click", () => {
    if (!lastSubmission) return;
    const flat = {
      submittedAt: lastSubmission.meta.submittedAt,
      durationSeconds: lastSubmission.meta.durationSeconds,
      branch: lastSubmission.qualityCheck.branch,
      attentionCheckPassed: lastSubmission.qualityCheck.attentionCheckPassed
    };
    Object.entries(lastSubmission.answers).forEach(([key, val]) => {
      flat[key] = Array.isArray(val) ? val.join(" | ") : val;
    });

    const headers = Object.keys(flat);
    const values = headers.map((h) => `"${String(flat[h] ?? "").replace(/"/g, '""')}"`);
    const csvContent = "\uFEFF" + headers.join(",") + "\r\n" + values.join(",") + "\r\n";
    downloadFile(`zhengda-sample-${Date.now()}.csv`, csvContent, "text/csv;charset=utf-8");
  });

  /* -------------------------------
     7. 交互事件绑定与字数统计
     ------------------------------- */
  form.addEventListener("change", (e) => {
    const target = e.target;
    if (!(target instanceof HTMLInputElement)) return;

    if (target.type === "checkbox") {
      handleCheckboxRules(target);
    } else {
      const block = target.closest(".question-block");
      if (block) clearBlockError(block);
    }

    if (target.name === "q1" || target.name === "q11") {
      updateScreeningAndBranches();
    } else {
      updateProgress();
    }
  });

  document.querySelectorAll("textarea[maxlength]").forEach((textarea) => {
    const counter = document.querySelector(`.char-counter[data-for="${textarea.id}"]`);
    const maxLen = textarea.getAttribute("maxlength");
    textarea.addEventListener("input", () => {
      if (counter) {
        counter.textContent = `${textarea.value.length} / ${maxLen}`;
      }
    });
  });

  resetFormBtn.addEventListener("click", () => {
    form.reset();
    surveyStartTime = Date.now();
    document.querySelectorAll(".question-block").forEach(clearBlockError);
    document.querySelectorAll("textarea[maxlength]").forEach((ta) => {
      const counter = document.querySelector(`.char-counter[data-for="${ta.id}"]`);
      if (counter) counter.textContent = `0 / ${ta.getAttribute("maxlength")}`;
    });
    updateScreeningAndBranches();
    window.scrollTo({ top: 0, behavior: "smooth" });
  });

  editAgainBtn.addEventListener("click", () => {
    resultPanel.hidden = true;
    form.hidden = false;
    window.scrollTo({ top: 0, behavior: "smooth" });
  });

  /* -------------------------------
     8. 模拟测试数据一键填充（便于展示与验收）
     ------------------------------- */
  fillDemoBtn.addEventListener("click", () => {
    resultPanel.hidden = true;
    form.hidden = false;
    form.reset();
    const setRadio = (name, value) => {
      const el = form.querySelector(`input[name="${name}"][value="${value}"]`);
      if (el) el.checked = true;
    };
    const setChecks = (name, values) => {
      values.forEach((v) => {
        const el = form.querySelector(`input[name="${name}"][value="${v}"]`);
        if (el) el.checked = true;
      });
    };

    setRadio("q1", "本科在读");
    setRadio("q2", "三年级");
    setRadio("q3", "经管类");
    setRadio("q4", "一线及新一线城市");
    setChecks("q5", ["家庭定期给付", "兼职实习"]);
    setRadio("q6", "1501-2000元");
    setChecks("q7", ["日常餐饮零食", "学习考证资料", "社交娱乐游戏"]);
    setRadio("q8", "严格预算并复盘");

    setRadio("q9_a", "4");
    setRadio("q9_b", "4");
    setRadio("q9_c", "2");
    setRadio("q9_d", "2");
    setRadio("q9_e", "4");
    setRadio("q9_f", "4");

    setRadio("q10", "压缩后续开支");
    setChecks("q11", ["支付宝花呗/借呗", "京东白条/金条"]);

    updateScreeningAndBranches();

    setRadio("q12", "仅大额或急需时");
    setRadio("q13", "11%-30%");
    setChecks("q14", ["数码电子换新", "学习考证培训"]);
    setChecks("q15", ["免息优惠划算", "平滑现金流压力"]);
    setRadio("q16a", "轻松全额按时还清");

    setRadio("q17", "非常清楚并会换算APR");
    setRadio("q18_a", "4");
    setRadio("q18_b", "5");
    setRadio("q18_c", "4");
    setRadio("q18_d", "5");
    setChecks("q19", ["高校普及实用理财教育", "平台显性标明APR并取消默认勾选", "个人养成记账与强制储蓄"]);

    const q20 = document.getElementById("q20Input");
    q20.value = "买非必需品前先放购物车冷静三天，优先看真实需求而不是直播间满减。";
    q20.dispatchEvent(new Event("input"));

    const q21 = document.getElementById("q21Input");
    q21.value = "建议调研后续可以对比大一新生与大四毕业生在分期意愿上的变化。";
    q21.dispatchEvent(new Event("input"));

    document.querySelectorAll(".question-block").forEach(clearBlockError);
    updateProgress();
    document.getElementById("part-1").scrollIntoView({ behavior: "smooth", block: "start" });
  });

  /* -------------------------------
     9. 左侧目录滚动高亮 (IntersectionObserver)
     ------------------------------- */
  const navItems = Array.from(document.querySelectorAll(".rail-nav-item"));
  const sections = navItems
    .map((item) => document.getElementById(item.dataset.section))
    .filter(Boolean);

  if ("IntersectionObserver" in window && sections.length > 0) {
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          const id = entry.target.id;
          navItems.forEach((item) => {
            item.classList.toggle("is-active", item.dataset.section === id);
          });
        });
      },
      { rootMargin: "-20% 0px -65% 0px", threshold: 0 }
    );
    sections.forEach((sec) => observer.observe(sec));
  }

  updateScreeningAndBranches();
})();
