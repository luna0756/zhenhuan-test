// ============================================================
// ZHZ-48 《甄嬛传》宫廷人格评估核心交互与变现网关
// ============================================================

(function () {
  const MERCHANT_CONFIG = {
    // 通用主激活码（建议小红书自动发货填 ZHZ2026，好记又有仪式感；同时也兼容你店里的 SEPI2026）
    masterCodes: ["ZHZ2026", "ZHZ888", "PALACE66", "SEPI2026"],
    buyGuideText: "返回小红书笔记左下角【个人售卖卡片】拍下后，系统自动秒发通关密令（一次启封，本机永久可查）。",
    storageKeyUnlocked: "zhz48_unlocked_v1",
    storageKeyAnswers: "zhz48_saved_answers_v1"
  };

  // 同时支持 ZH-XXXX-YY 动态一客一码算法校验
  function verifyCode(raw) {
    const clean = raw.trim().toUpperCase();
    if (MERCHANT_CONFIG.masterCodes.includes(clean)) return true;

    const match = /^ZH-([A-Z0-9]{4})-([A-Z0-9]{2})$/.exec(clean);
    if (!match) return false;
    const body = match[1];
    const check = match[2];
    let sum = 89;
    for (let i = 0; i < body.length; i++) {
      sum = (sum * 31 + body.charCodeAt(i)) % 1296;
    }
    const expected = sum.toString(36).toUpperCase().padStart(2, "0");
    return check === expected;
  }

  const questions = window.ZHZ_DATA.questions;
  const dimensions = window.ZHZ_DATA.dimensions;
  const archetypes = window.ZHZ_DATA.archetypes;

  let currentIdx = 0;
  let answers = {};
  let isUnlocked = localStorage.getItem(MERCHANT_CONFIG.storageKeyUnlocked) === "true";

  // URL 免密直通支持 (?vip=ZHZ2026)
  const urlParams = new URLSearchParams(window.location.search);
  const vipParam = urlParams.get("vip") || urlParams.get("code");
  if (vipParam && verifyCode(vipParam)) {
    isUnlocked = true;
    localStorage.setItem(MERCHANT_CONFIG.storageKeyUnlocked, "true");
  }

  const views = {
    landing: document.getElementById("viewLanding"),
    quiz: document.getElementById("viewQuiz"),
    analyzing: document.getElementById("viewAnalyzing"),
    report: document.getElementById("viewReport")
  };

  const topMeta = document.getElementById("topMeta");
  const guideEl = document.getElementById("buyGuideText");
  if (guideEl) guideEl.textContent = MERCHANT_CONFIG.buyGuideText;

  function switchView(name) {
    Object.values(views).forEach((v) => v.classList.remove("active"));
    views[name].classList.add("active");
    window.scrollTo({ top: 0, behavior: "smooth" });

    if (name === "landing") {
      topMeta.textContent = isUnlocked ? "已启封密卷版" : "共 48 题";
    } else if (name === "quiz") {
      topMeta.textContent = "命盘推演中";
    } else if (name === "report") {
      topMeta.textContent = isUnlocked ? "完整密卷已启封" : "本命角色初判";
    }
  }

  if (isUnlocked) topMeta.textContent = "已启封密卷版";

  // 交叉排列四个维度的题目
  const orderedQuestions = [...questions].sort((a, b) => {
    const modA = ((a.id - 1) % 12) * 4 + Math.floor((a.id - 1) / 12);
    const modB = ((b.id - 1) % 12) * 4 + Math.floor((b.id - 1) / 12);
    return modA - modB;
  });

  const dimLabelMap = {
    EDGE: "卷一 · 锋芒显隐度",
    HEART: "卷二 · 情义纯粹度",
    GAME: "卷三 · 执棋破局力",
    MIND: "卷四 · 心力抗压值"
  };

  function renderQuestion() {
    const q = orderedQuestions[currentIdx];
    const total = orderedQuestions.length;
    document.getElementById("qTotal").textContent = total;
    document.getElementById("qCurrent").textContent = currentIdx + 1;
    document.getElementById("qIndexText").textContent =
      `第 ${String(currentIdx + 1).padStart(2, "0")} 题 / 共 ${total} 题`;
    document.getElementById("quizDimLabel").textContent = dimLabelMap[q.dim];
    document.getElementById("qText").textContent = q.text;

    const pct = Math.max(2, Math.round(((currentIdx + 1) / total) * 100));
    document.getElementById("progressBar").style.width = pct + "%";

    const selected = answers[q.id];
    document.querySelectorAll("#optionsStack .opt-item").forEach((btn) => {
      const val = Number(btn.getAttribute("data-val"));
      btn.classList.toggle("selected", val === selected);
    });

    document.getElementById("btnPrevQ").disabled = currentIdx === 0;
  }

  document.querySelectorAll("#optionsStack .opt-item").forEach((btn) => {
    btn.addEventListener("click", () => {
      const val = Number(btn.getAttribute("data-val"));
      const q = orderedQuestions[currentIdx];
      answers[q.id] = val;

      document.querySelectorAll("#optionsStack .opt-item").forEach((b) => b.classList.remove("selected"));
      btn.classList.add("selected");

      setTimeout(() => {
        if (currentIdx < orderedQuestions.length - 1) {
          currentIdx++;
          renderQuestion();
        } else {
          finishQuiz();
        }
      }, 170);
    });
  });

  document.getElementById("btnPrevQ").addEventListener("click", () => {
    if (currentIdx > 0) {
      currentIdx--;
      renderQuestion();
    }
  });

  document.getElementById("btnStartQuiz").addEventListener("click", () => {
    currentIdx = 0;
    renderQuestion();
    switchView("quiz");
  });

  function finishQuiz() {
    localStorage.setItem(MERCHANT_CONFIG.storageKeyAnswers, JSON.stringify(answers));
    switchView("analyzing");
    const step = document.getElementById("analyzingStep");
    setTimeout(() => {
      step.textContent = "正在比对紫禁城 16 位本命角色档案与位分结局...";
    }, 650);
    setTimeout(() => {
      buildReport();
      switchView("report");
    }, 1350);
  }

  function computeScores() {
    const dimScores = {};
    dimensions.forEach((d) => {
      const qs = questions.filter((q) => q.dim === d.id);
      let sum = 0;
      qs.forEach((q) => {
        const ans = answers[q.id] || 3;
        sum += q.reverse ? 6 - ans : ans;
      });
      // 12题: 12..60 -> 0..100
      const pct = Math.round(((sum - 12) / (60 - 12)) * 100);
      dimScores[d.id] = Math.min(98, Math.max(6, pct));
    });

    const c1 = dimScores.EDGE >= 50 ? "B" : "V";
    const c2 = dimScores.HEART >= 50 ? "E" : "R";
    const c3 = dimScores.GAME >= 50 ? "S" : "P";
    const c4 = dimScores.MIND >= 50 ? "I" : "G";

    return {
      code: c1 + c2 + c3 + c4,
      dimScores
    };
  }

  function renderRadar(dimScores) {
    const svg = document.getElementById("radarSvg");
    const cx = 160;
    const cy = 120;
    const maxR = 68;

    const vals = [
      dimScores.EDGE / 100,
      dimScores.HEART / 100,
      dimScores.GAME / 100,
      dimScores.MIND / 100
    ];
    const labels = ["锋芒显露", "情义至上", "执棋破局", "心力韧度"];
    const angles = [-Math.PI / 2, 0, Math.PI / 2, Math.PI];

    function pt(r, a) {
      return [cx + r * Math.cos(a), cy + r * Math.sin(a)];
    }

    let html = "";
    [0.33, 0.66, 1].forEach((lv) => {
      const pts = angles.map((a) => pt(maxR * lv, a).join(",")).join(" ");
      html += `<polygon points="${pts}" fill="none" stroke="#D9CEBC" stroke-width="1" />`;
    });

    angles.forEach((a) => {
      const [x, y] = pt(maxR, a);
      html += `<line x1="${cx}" y1="${cy}" x2="${x}" y2="${y}" stroke="#D9CEBC" stroke-width="1" />`;
    });

    const dataPts = angles
      .map((a, i) => pt(maxR * Math.max(0.15, vals[i]), a).join(","))
      .join(" ");
    html += `<polygon points="${dataPts}" fill="rgba(142, 41, 34, 0.18)" stroke="#8E2922" stroke-width="2.4" />`;

    angles.forEach((a, i) => {
      const [x, y] = pt(maxR * Math.max(0.15, vals[i]), a);
      html += `<circle cx="${x}" cy="${y}" r="4" fill="#8E2922" />`;
    });

    const labelOffsets = [
      [cx, cy - maxR - 14, "middle"],
      [cx + maxR + 10, cy + 4, "start"],
      [cx, cy + maxR + 20, "middle"],
      [cx - maxR - 10, cy + 4, "end"]
    ];
    labelOffsets.forEach(([lx, ly, anchor], i) => {
      const n = Math.round(vals[i] * 100);
      html += `<text x="${lx}" y="${ly}" text-anchor="${anchor}" fill="#1F1A17" font-size="11.5" font-weight="700">${labels[i]} ${n}%</text>`;
    });

    svg.innerHTML = html;
  }

  function buildReport() {
    const res = computeScores();
    const arch = archetypes[res.code] || archetypes["BRSI"];

    const now = new Date();
    document.getElementById("reportDate").textContent =
      `${now.getFullYear()}.${String(now.getMonth() + 1).padStart(2, "0")}.${String(now.getDate()).padStart(2, "0")}`;

    document.getElementById("resCode").textContent = "命盘代号 · " + res.code;
    document.getElementById("resName").textContent = arch.name;
    document.getElementById("resQuote").textContent = arch.quote;
    document.getElementById("resRank").textContent = arch.rank;
    document.getElementById("resSurvival").textContent = arch.survival;

    renderRadar(res.dimScores);

    const barsBox = document.getElementById("dimBarsContainer");
    barsBox.innerHTML = "";
    dimensions.forEach((d) => {
      const val = res.dimScores[d.id];
      const side = val >= 50 ? d.highLabel : d.lowLabel;
      const row = document.createElement("div");
      row.className = "dim-row";
      row.innerHTML = `
        <div class="dim-top">
          <span>${d.name} · 偏向「${side}」</span>
          <span>${val}%</span>
        </div>
        <div class="dim-bar-track">
          <div class="dim-bar-fill" style="width: ${val}%;"></div>
        </div>
        <div class="dim-poles">
          <span>${d.lowLabel}</span>
          <span>${d.highLabel}</span>
        </div>
      `;
      barsBox.appendChild(row);
    });

    document.getElementById("resSummary").textContent = arch.summary;
    document.getElementById("resPalace").textContent = arch.palaceAnalysis;
    document.getElementById("resWork").textContent = arch.workplace;
    document.getElementById("resLove").textContent = arch.loveView;

    const advDiv = document.getElementById("resAdvice");
    advDiv.innerHTML = "";
    const seals = ["锦囊壹", "锦囊贰", "锦囊叁"];
    arch.advice.forEach((txt, idx) => {
      const item = document.createElement("div");
      item.className = "adv-item";
      item.innerHTML = `<span class="adv-num">${seals[idx] || "锦囊"}</span><div>${txt}</div>`;
      advDiv.appendChild(item);
    });

    applyPaywall();
  }

  function applyPaywall() {
    const wrap = document.getElementById("deepReportWrapper");
    const badge = document.getElementById("lockStatusBadge");
    const actions = document.getElementById("reportActions");

    if (isUnlocked) {
      wrap.classList.remove("locked");
      badge.textContent = "✓ 完整密卷已启封";
      badge.classList.add("is-unlocked");
      actions.style.display = "flex";
      topMeta.textContent = "完整密卷已启封";
    } else {
      wrap.classList.add("locked");
      badge.textContent = "待启封密卷";
      badge.classList.remove("is-unlocked");
      actions.style.display = "none";
    }
  }

  document.getElementById("btnUnlockReport").addEventListener("click", () => {
    const val = document.getElementById("codeInput").value || "";
    const err = document.getElementById("codeError");
    if (!val.trim()) {
      err.textContent = "请先输入通关密令";
      return;
    }
    if (verifyCode(val)) {
      isUnlocked = true;
      localStorage.setItem(MERCHANT_CONFIG.storageKeyUnlocked, "true");
      err.textContent = "";
      applyPaywall();
    } else {
      err.textContent = "密令核验未通过，请检查是否输入有误";
    }
  });

  const modal = document.getElementById("preUnlockModal");
  document.getElementById("btnPreUnlock").addEventListener("click", () => {
    modal.style.display = "flex";
  });
  document.getElementById("btnCloseModal").addEventListener("click", () => {
    modal.style.display = "none";
  });
  document.getElementById("btnModalVerify").addEventListener("click", () => {
    const val = document.getElementById("modalCodeInput").value || "";
    const msg = document.getElementById("modalCodeMsg");
    if (verifyCode(val)) {
      isUnlocked = true;
      localStorage.setItem(MERCHANT_CONFIG.storageKeyUnlocked, "true");
      modal.style.display = "none";
      currentIdx = 0;
      renderQuestion();
      switchView("quiz");
    } else {
      msg.textContent = "密令无效，请核对后重试";
    }
  });

  document.getElementById("btnPrintReport").addEventListener("click", () => {
    window.print();
  });

  document.getElementById("btnRetake").addEventListener("click", () => {
    answers = {};
    currentIdx = 0;
    switchView("landing");
  });

  const savedRaw = localStorage.getItem(MERCHANT_CONFIG.storageKeyAnswers);
  if (savedRaw) {
    try {
      const parsed = JSON.parse(savedRaw);
      if (Object.keys(parsed).length === questions.length) {
        answers = parsed;
        const cta = document.querySelector(".cta-area");
        const btn = document.createElement("button");
        btn.className = "btn-outline-full";
        btn.style.marginTop = "10px";
        btn.textContent = "查看我刚才测出的本命角色密卷 →";
        btn.addEventListener("click", () => {
          buildReport();
          switchView("report");
        });
        cta.appendChild(btn);
      }
    } catch (e) {}
  }
})();
