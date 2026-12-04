(function () {
  const DATA = window.IT_DATA;
  const STORAGE_KEY = "it_exam_2025_progress_v1";
  const SESSION_KEY = "it_exam_2025_state_v2";

  const mainEl = document.getElementById("app-main");
  const drawerEl = document.getElementById("cheat-drawer");
  const drawerTitle = document.getElementById("drawer-title");
  const drawerSub = document.getElementById("drawer-subtitle");
  const drawerPills = document.getElementById("drawer-unit-pills");
  const drawerBody = document.getElementById("drawer-body");
  const floatingBtn = document.getElementById("floating-cheat-btn");

  const savedAppState = loadAppState();

  const state = {
    view: savedAppState.view || "home", // "home" | "unit" | "theory"
    unitId: savedAppState.unitId || DATA.units[0].id,
    tab: savedAppState.tab || "cheatsheet", // "cheatsheet" | "quiz" | "pyq"
    theoryMode: savedAppState.theoryMode || "full", // "full" | "glance"
    drawerUnitId: savedAppState.unitId || DATA.units[0].id,
    // Persisted per-unit active quiz sessions
    sessions: savedAppState.sessions || {},
    // Persisted best scores { [unitId]: { correct, total } }
    scores: loadScores()
  };

  function loadAppState() {
    try {
      const raw = JSON.parse(localStorage.getItem(SESSION_KEY) || "{}");
      return raw && typeof raw === "object" ? raw : {};
    } catch {
      return {};
    }
  }

  function persistAppState() {
    try {
      const serializableSessions = {};
      for (const [uid, s] of Object.entries(state.sessions)) {
        serializableSessions[uid] = {
          qIndices: s.qIndices || null,
          idx: s.idx || 0,
          answers: s.answers || {},
          hintsShown: s.hintsShown || {},
          finished: !!s.finished,
          isRetry: !!s.isRetry
        };
      }
      localStorage.setItem(
        SESSION_KEY,
        JSON.stringify({
          view: state.view,
          unitId: state.unitId,
          tab: state.tab,
          theoryMode: state.theoryMode,
          sessions: serializableSessions
        })
      );
    } catch {}
  }

  function loadScores() {
    try {
      return JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}");
    } catch {
      return {};
    }
  }

  function saveScore(unitId, correct, total) {
    const prev = state.scores[unitId];
    if (!prev || correct >= prev.correct || prev.total !== total) {
      state.scores[unitId] = { correct: Math.max(correct, prev?.total === total ? prev.correct : 0), total };
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(state.scores));
      } catch {}
    }
  }

  function getSession(unit) {
    let s = state.sessions[unit.id];
    if (!s) {
      s = {
        qIndices: null,
        idx: 0,
        answers: {},
        hintsShown: {},
        finished: false,
        isRetry: false
      };
      state.sessions[unit.id] = s;
    }
    const questions = Array.isArray(s.qIndices)
      ? s.qIndices.map((i) => unit.quiz[i]).filter(Boolean)
      : unit.quiz;
    if (s.idx >= questions.length) s.idx = 0;
    s.questions = questions.length ? questions : unit.quiz;
    return s;
  }

  function fmt(str) {
    return String(str).replace(/`([^`]+)`/g, "<code>$1</code>");
  }

  function regimeBadgeHTML(regime) {
    if (regime === "BOTH") return `<span class="badge badge-both">SAME IN BOTH</span>`;
    if (regime === "OLD") return `<span class="badge badge-old">OLD REGIME ONLY</span>`;
    return `<span class="badge badge-diff">DIFFERS: OLD vs NEW</span>`;
  }

  // ---- Theme Toggle (Modern Web Guidance two-state override) ----
  const metaColorScheme = document.querySelector('meta[name="color-scheme"]');
  function getEffectiveTheme() {
    const stored = (() => {
      try { return localStorage.getItem("color-scheme"); } catch { return null; }
    })();
    if (stored === "light" || stored === "dark") return stored;
    return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  }

  document.getElementById("theme-toggle").addEventListener("click", () => {
    const current = getEffectiveTheme();
    const target = current === "dark" ? "light" : "dark";
    const sys = window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
    if (target === sys) {
      try { localStorage.removeItem("color-scheme"); } catch {}
      metaColorScheme.content = "light dark";
    } else {
      try { localStorage.setItem("color-scheme", target); } catch {}
      metaColorScheme.content = target;
    }
  });

  window.addEventListener("storage", (e) => {
    if (e.key === "color-scheme") {
      metaColorScheme.content = e.newValue === "light" || e.newValue === "dark" ? e.newValue : "light dark";
    }
  });

  // ---- Safari fallback for <dialog closedby="any"> ----
  if (!("closedBy" in HTMLDialogElement.prototype)) {
    const outside = (e, dialog) => {
      const r = dialog.getBoundingClientRect();
      return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
    };
    let pressedOutside = false;
    drawerEl.addEventListener("pointerdown", (e) => { pressedOutside = outside(e, drawerEl); });
    drawerEl.addEventListener("pointerup", (e) => {
      if (pressedOutside && outside(e, drawerEl)) drawerEl.close();
    });
  }

  // ---- Cheat Sheet Drawer ----
  function renderDrawer(unitId) {
    state.drawerUnitId = unitId || state.unitId;
    const isTheory = state.drawerUnitId === "theory";

    drawerPills.innerHTML =
      DATA.units
        .map(
          (u) =>
            `<button type="button" class="pill ${state.drawerUnitId === u.id ? "active" : ""}" data-drawer-unit="${u.id}">${u.num}</button>`
        )
        .join("") +
      `<button type="button" class="pill ${isTheory ? "active" : ""}" data-drawer-unit="theory">Theory</button>`;

    drawerPills.querySelectorAll("[data-drawer-unit]").forEach((btn) => {
      btn.addEventListener("click", () => renderDrawer(btn.dataset.drawerUnit));
    });

    if (isTheory) {
      drawerTitle.textContent = "Standalone 6-Mark Theory";
      drawerSub.textContent = "PAN · Tax Year (Sec 3) · Exempted Incomes";
      drawerBody.innerHTML = DATA.standaloneTheory
        .map(
          (t) => `
          <div class="card">
            <div class="subunit-head">
              <h3>${t.title}</h3>
              ${regimeBadgeHTML(t.regime)}
            </div>
            <ul class="clean-list">${t.points.map((p) => `<li>${p}</li>`).join("")}</ul>
          </div>`
        )
        .join("");
      return;
    }

    const unit = DATA.units.find((u) => u.id === state.drawerUnitId) || DATA.units[0];
    drawerTitle.textContent = `${unit.num}: ${unit.title}`;
    drawerSub.textContent = `${unit.qTag} · ${unit.regimeBadge}`;
    drawerBody.innerHTML = unit.subunits
      .map(
        (s) => `
        <div class="card">
          <div class="subunit-head">
            <h3>${s.name}</h3>
            ${regimeBadgeHTML(s.regime)}
          </div>
          <ul class="clean-list">${s.bullets.map((b) => `<li>${fmt(b)}</li>`).join("")}</ul>
        </div>`
      )
      .join("");
  }

  function openCheatDrawer(unitId) {
    renderDrawer(unitId || state.unitId);
    if (!drawerEl.open) drawerEl.showModal();
  }

  document.getElementById("open-drawer-top").addEventListener("click", () => openCheatDrawer(state.unitId));
  document.getElementById("open-theory-top").addEventListener("click", () => {
    state.view = "theory";
    render();
    window.scrollTo({ top: 0, behavior: "instant" });
  });
  floatingBtn.addEventListener("click", () => openCheatDrawer(state.unitId));
  document.getElementById("home-brand").addEventListener("click", () => {
    state.view = "home";
    render();
    window.scrollTo({ top: 0, behavior: "instant" });
  });

  // ---- Home View ----
  function renderHome() {
    floatingBtn.classList.add("hidden");
    const totalQs = DATA.units.reduce((acc, u) => acc + u.quiz.length, 0);
    const totalCorrect = DATA.units.reduce((acc, u) => acc + (state.scores[u.id]?.correct || 0), 0);
    const pct = totalQs ? Math.round((totalCorrect / totalQs) * 100) : 0;

    mainEl.innerHTML = `
      <section class="hero-card">
        <div>
          <h1>DU B.Com Sem 5 · Income Tax Revision Hub</h1>
          <p>Strictly <strong>Income-tax Act, 2025 + Income-tax Rules, 2026</strong> (Tax Year 2026–27). Fixed-order trap quizzes, optional hints, live Cheat Sheet drawer &amp; DU Exam Answer-Sheet PYQs.</p>
        </div>
        <div class="progress-pill">
          <div class="progress-pill-top">
            <span>Quiz Mastery (Saved Locally)</span>
            <strong>${totalCorrect} / ${totalQs} (${pct}%)</strong>
          </div>
          <div class="progress-track">
            <div class="progress-fill" style="width: ${pct}%"></div>
          </div>
          ${
            totalCorrect > 0 || Object.keys(state.sessions).length > 0
              ? `<button id="reset-all-progress" class="btn btn-ghost btn-sm" type="button" style="margin-top:10px;width:100%;font-size:12px;">Reset All Saved Progress</button>`
              : ""
          }
        </div>
      </section>

      <section class="unit-grid">
        ${DATA.units
          .map((u) => {
            const sc = state.scores[u.id];
            const scoreLabel = sc ? `Best: ${sc.correct}/${sc.total}` : `${u.quiz.length} Trap Qs`;
            return `
            <article class="unit-card">
              <div class="unit-card-top">
                <span class="badge badge-neutral">${u.num} · ${u.qTag}</span>
                <span class="badge ${sc && sc.correct === sc.total ? "badge-both" : "badge-diff"}">${scoreLabel}</span>
              </div>
              <h2>${u.title}</h2>
              <p>${u.shortDesc}</p>
              <div class="unit-card-actions">
                <button class="btn btn-outline" type="button" data-open-unit="${u.id}" data-tab="cheatsheet">Cheat Sheet</button>
                <button class="btn btn-primary" type="button" data-open-unit="${u.id}" data-tab="quiz">Trap Quiz</button>
                <button class="btn btn-outline" type="button" data-open-unit="${u.id}" data-tab="pyq">Solved PYQ</button>
              </div>
            </article>`;
          })
          .join("")}
      </section>

      <section>
        <div class="unit-nav-row" style="margin-bottom:12px;">
          <h2 class="section-heading" style="margin:0;">6-Mark Exam Theory (30 Marks · 12 High-Repeat Qs)</h2>
          <button id="home-open-theory" class="btn btn-primary btn-sm" type="button">Open 6-Mark Theory Tab →</button>
        </div>
        <div class="theory-grid">
          ${DATA.standaloneTheory
            .map(
              (t) => `
              <article class="card">
                <div class="subunit-head">
                  <h3>${t.title}</h3>
                  ${regimeBadgeHTML(t.regime)}
                </div>
                <ul class="clean-list">${t.points.map((p) => `<li>${p}</li>`).join("")}</ul>
              </article>`
            )
            .join("")}
        </div>
      </section>
    `;

    const resetAllBtn = document.getElementById("reset-all-progress");
    if (resetAllBtn) {
      resetAllBtn.addEventListener("click", () => {
        if (!window.confirm("Reset all saved quiz scores and in-progress answers?")) return;
        state.scores = {};
        state.sessions = {};
        try {
          localStorage.removeItem(STORAGE_KEY);
          localStorage.removeItem(SESSION_KEY);
        } catch {}
        render();
      });
    }

    const homeTheoryBtn = document.getElementById("home-open-theory");
    if (homeTheoryBtn) {
      homeTheoryBtn.addEventListener("click", () => {
        state.view = "theory";
        render();
        window.scrollTo({ top: 0, behavior: "instant" });
      });
    }

    mainEl.querySelectorAll("[data-open-unit]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.view = "unit";
        state.unitId = btn.dataset.openUnit;
        state.tab = btn.dataset.tab;
        render();
        window.scrollTo({ top: 0, behavior: "instant" });
      });
    });
  }

  // ---- Unit View ----
  function renderUnit() {
    const unit = DATA.units.find((u) => u.id === state.unitId) || DATA.units[0];
    floatingBtn.classList.toggle("hidden", state.tab !== "quiz");

    let tabBodyHTML = "";
    if (state.tab === "cheatsheet") tabBodyHTML = buildCheatSheetTab(unit);
    else if (state.tab === "quiz") tabBodyHTML = buildQuizTab(unit);
    else tabBodyHTML = buildPyqTab(unit);

    mainEl.innerHTML = `
      <div class="unit-nav-row">
        <button id="back-home" class="btn btn-outline btn-sm" type="button">← All Units</button>
        <div class="unit-pills">
          ${DATA.units
            .map(
              (u) =>
                `<button type="button" class="pill ${u.id === unit.id ? "active" : ""}" data-switch-unit="${u.id}">${u.num}</button>`
            )
            .join("")}
        </div>
      </div>

      <section class="unit-header-card">
        <div class="unit-card-top">
          <span class="badge badge-neutral">${unit.num} · ${unit.qTag}</span>
          <span class="badge badge-diff">${unit.regimeBadge}</span>
        </div>
        <h1>${unit.title}</h1>
        <p style="margin:0;color:var(--muted);font-size:14px;">${unit.shortDesc}</p>
      </section>

      <nav class="tabs" aria-label="Unit sections">
        <button class="tab-btn ${state.tab === "cheatsheet" ? "active" : ""}" data-set-tab="cheatsheet" type="button">Cheat Sheet (${unit.subunits.length} Subunits)</button>
        <button class="tab-btn ${state.tab === "quiz" ? "active" : ""}" data-set-tab="quiz" type="button">Trap Quiz (${unit.quiz.length} Qs)</button>
        <button class="tab-btn ${state.tab === "pyq" ? "active" : ""}" data-set-tab="pyq" type="button">Solved PYQ (Exam Format)</button>
      </nav>

      <div id="tab-content">${tabBodyHTML}</div>
    `;

    document.getElementById("back-home").addEventListener("click", () => {
      state.view = "home";
      render();
    });

    mainEl.querySelectorAll("[data-switch-unit]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.unitId = btn.dataset.switchUnit;
        render();
      });
    });

    mainEl.querySelectorAll("[data-set-tab]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.tab = btn.dataset.setTab;
        render();
      });
    });

    if (state.tab === "quiz") bindQuizEvents(unit);
  }

  function buildCheatSheetTab(unit) {
    return `
      <div class="subunit-stack">
        ${unit.subunits
          .map(
            (s) => `
            <article class="card">
              <div class="subunit-head">
                <h3>${s.name}</h3>
                ${regimeBadgeHTML(s.regime)}
              </div>
              <ul class="clean-list">${s.bullets.map((b) => `<li>${fmt(b)}</li>`).join("")}</ul>
            </article>`
          )
          .join("")}
      </div>
    `;
  }

  function buildQuizTab(unit) {
    const sess = getSession(unit);
    const qs = sess.questions;
    const total = qs.length;

    if (sess.finished) {
      const correct = Object.entries(sess.answers).filter(([i, a]) => qs[i].ans === a).length;
      const pct = Math.round((correct / total) * 100);
      const missed = qs.map((q, i) => ({ q, i })).filter(({ i }) => sess.answers[i] !== qs[i].ans);

      return `
        <div class="quiz-card">
          <div class="quiz-meta">
            <div>
              <span class="badge ${missed.length === 0 ? "badge-both" : "badge-diff"}">${sess.isRetry ? "Retry Complete" : "Quiz Complete"}</span>
              <h2 style="margin:8px 0 2px;">${correct} / ${total} (${pct}%)</h2>
              <p style="margin:0;font-size:13px;color:var(--muted);">${
                missed.length === 0
                  ? "Flawless! Every trap in this unit is locked in."
                  : `You missed ${missed.length} question(s) — review below or retry them now.`
              }</p>
            </div>
            <div style="display:flex;gap:8px;flex-wrap:wrap;">
              ${missed.length > 0 ? `<button id="quiz-retry-missed" class="btn btn-primary btn-sm" type="button">Retry Missed (${missed.length})</button>` : ""}
              <button id="quiz-restart" class="btn btn-outline btn-sm" type="button">Restart Full Quiz</button>
            </div>
          </div>
          ${
            missed.length > 0
              ? `<div class="subunit-stack" style="margin-top:16px;">
                  ${missed
                    .map(
                      ({ q }) => `
                      <div class="card" style="padding:14px;">
                        <div class="badge badge-neutral" style="margin-bottom:6px;">${q.tag}</div>
                        <div style="font-weight:600;font-size:14px;margin-bottom:6px;">${q.q}</div>
                        <div style="font-size:13px;color:var(--muted);"><strong>Answer:</strong> ${q.opts[q.ans]}<br/>${q.exp}</div>
                      </div>`
                    )
                    .join("")}
                </div>`
              : ""
          }
        </div>
      `;
    }

    const item = qs[sess.idx];
    const chosen = sess.answers[sess.idx];
    const hintVisible = !!sess.hintsShown[sess.idx];
    const answeredCount = Object.keys(sess.answers).length;
    const correctCount = Object.entries(sess.answers).filter(([i, a]) => qs[i].ans === a).length;
    const progressPct = Math.round(((sess.idx + 1) / total) * 100);

    return `
      <div class="quiz-card">
        <div class="quiz-meta">
          <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
            <span class="badge badge-diff">${item.tag}</span>
            <span style="font-size:13px;color:var(--muted);font-family:monospace;">Q ${sess.idx + 1} / ${total}</span>
          </div>
          <div style="display:flex;align-items:center;gap:8px;">
            <span style="font-size:13px;font-weight:700;font-family:monospace;">Score: ${correctCount}/${answeredCount}</span>
            <button id="quiz-reset-btn" class="btn btn-ghost btn-sm" type="button">Reset</button>
          </div>
        </div>

        <div class="progress-track" style="margin-bottom:14px;">
          <div class="progress-fill" style="width:${progressPct}%"></div>
        </div>

        <p class="quiz-question">${item.q}</p>

        <div style="margin-bottom:12px;display:flex;gap:8px;flex-wrap:wrap;">
          <button id="toggle-hint-btn" class="btn btn-outline btn-sm" type="button">
            ${hintVisible ? "Hide Hint" : "Show Hint"}
          </button>
          <button id="quiz-open-cheat" class="btn btn-ghost btn-sm" type="button">
            Open ${unit.num} Cheat Sheet
          </button>
        </div>

        ${hintVisible ? `<div class="hint-box"><strong>Hint:</strong> ${item.hint}</div>` : ""}

        <div class="options-stack">
          ${item.opts
            .map((opt, i) => {
              let cls = "opt-btn";
              let mark = String.fromCharCode(65 + i) + ".";
              if (chosen !== undefined) {
                if (i === item.ans) { cls += " correct"; mark = "✓"; }
                else if (i === chosen) { cls += " wrong"; mark = "✗"; }
                else { cls += " dim"; }
              }
              return `<button type="button" class="${cls}" data-opt="${i}" ${chosen !== undefined ? "disabled" : ""}>
                <span class="opt-letter">${mark}</span>
                <span>${opt}</span>
              </button>`;
            })
            .join("")}
        </div>

        ${
          chosen !== undefined
            ? `<div class="feedback-box ${chosen === item.ans ? "ok" : "bad"}">
                <strong>${chosen === item.ans ? "Correct!" : "Trap caught!"}</strong> ${item.exp}
              </div>`
            : ""
        }

        <div class="quiz-footer">
          <button id="quiz-prev" class="btn btn-outline btn-sm" type="button" ${sess.idx === 0 ? "disabled" : ""}>← Prev</button>
          <button id="quiz-next" class="btn btn-primary btn-sm" type="button">${sess.idx === total - 1 ? "Finish Quiz ✓" : "Next →"}</button>
        </div>
      </div>
    `;
  }

  function bindQuizEvents(unit) {
    const sess = getSession(unit);

    const restartBtn = document.getElementById("quiz-restart") || document.getElementById("quiz-reset-btn");
    if (restartBtn) {
      restartBtn.addEventListener("click", () => {
        state.sessions[unit.id] = {
          qIndices: null,
          questions: unit.quiz,
          idx: 0,
          answers: {},
          hintsShown: {},
          finished: false,
          isRetry: false
        };
        render();
      });
    }

    const retryBtn = document.getElementById("quiz-retry-missed");
    if (retryBtn) {
      retryBtn.addEventListener("click", () => {
        const missedIndices = [];
        sess.questions.forEach((q, i) => {
          if (sess.answers[i] !== q.ans) {
            const origIdx = unit.quiz.indexOf(q);
            if (origIdx !== -1) missedIndices.push(origIdx);
          }
        });
        state.sessions[unit.id] = {
          qIndices: missedIndices,
          questions: missedIndices.map((i) => unit.quiz[i]),
          idx: 0,
          answers: {},
          hintsShown: {},
          finished: false,
          isRetry: true
        };
        render();
      });
    }

    const hintBtn = document.getElementById("toggle-hint-btn");
    if (hintBtn) {
      hintBtn.addEventListener("click", () => {
        sess.hintsShown[sess.idx] = !sess.hintsShown[sess.idx];
        render();
      });
    }

    const openCheatBtn = document.getElementById("quiz-open-cheat");
    if (openCheatBtn) {
      openCheatBtn.addEventListener("click", () => openCheatDrawer(unit.id));
    }

    mainEl.querySelectorAll("[data-opt]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const pick = Number(btn.dataset.opt);
        sess.answers[sess.idx] = pick;
        if (!sess.isRetry) {
          const correct = Object.entries(sess.answers).filter(([i, a]) => sess.questions[i].ans === a).length;
          saveScore(unit.id, correct, unit.quiz.length);
        }
        render();
      });
    });

    const prevBtn = document.getElementById("quiz-prev");
    if (prevBtn) {
      prevBtn.addEventListener("click", () => {
        if (sess.idx > 0) { sess.idx--; render(); }
      });
    }

    const nextBtn = document.getElementById("quiz-next");
    if (nextBtn) {
      nextBtn.addEventListener("click", () => {
        if (sess.idx < sess.questions.length - 1) {
          sess.idx++;
        } else {
          sess.finished = true;
          if (!sess.isRetry) {
            const correct = Object.entries(sess.answers).filter(([i, a]) => sess.questions[i].ans === a).length;
            saveScore(unit.id, correct, unit.quiz.length);
          }
        }
        render();
      });
    }
  }

  function buildPyqTab(unit) {
    const p = unit.pyq;
    return `
      <article class="card">
        <div class="subunit-head">
          <div>
            <span class="badge badge-neutral">${p.source}</span>
            <h2 style="margin:8px 0 0;font-size:18px;">Exam Answer-Sheet Presentation</h2>
          </div>
          <span class="badge badge-diff">${p.regime}</span>
        </div>

        <div class="pyq-problem">
          <strong>Question:</strong> ${p.problem}
        </div>

        <h3>${p.part1Title}</h3>
        <ul class="clean-list" style="margin-bottom:16px;">
          ${p.part1Bullets.map((b) => `<li>${fmt(b)}</li>`).join("")}
        </ul>

        <h3>Computation Table</h3>
        <div class="table-wrap">
          <table class="exam-table">
            <thead>
              <tr>${p.tableHeaders.map((h) => `<th>${h}</th>`).join("")}</tr>
            </thead>
            <tbody>
              ${p.tableRows.map((row) => `<tr>${row.map((cell) => `<td>${cell}</td>`).join("")}</tr>`).join("")}
              <tr class="total-row">
                <td colspan="${p.tableHeaders.length - 1}">${p.totalLabel}</td>
                <td>${p.totalValue}</td>
              </tr>
            </tbody>
          </table>
        </div>

        <div class="notes-box">
          <h3 style="margin-top:0;">Examiner Working Notes (Write These for Full Marks!)</h3>
          <ul class="clean-list">${p.notes.map((n) => `<li>${n}</li>`).join("")}</ul>
        </div>
      </article>
    `;
  }

  function renderTheory() {
    floatingBtn.classList.add("hidden");
    const isGlance = state.theoryMode === "glance";

    mainEl.innerHTML = `
      <div class="unit-nav-row">
        <button id="theory-back-home" class="btn btn-outline btn-sm" type="button">← All Units</button>
        <span class="badge badge-diff">12 Expected 6-Mark Questions · 30 Marks</span>
      </div>

      <section class="theory-toolbar">
        <div>
          <h1 style="margin:0 0 2px;font-size:20px;">DU B.Com 6-Mark Theory Bank</h1>
          <p style="margin:0;font-size:13px;color:var(--muted);">
            ${
              isGlance
                ? "Quick Glance Mode — showing ONLY Main Body scoring bullet points for rapid recall."
                : "Full DU Answer-Sheet Mode — Introduction → Main Body Bullets → Conclusion."
            }
          </p>
        </div>
        <div class="mode-switch" role="group" aria-label="Theory display mode">
          <button type="button" class="mode-btn ${!isGlance ? "active" : ""}" data-theory-mode="full">Full 6-Mark Answer</button>
          <button type="button" class="mode-btn ${isGlance ? "active" : ""}" data-theory-mode="glance">Quick Glance (Bullets Only)</button>
        </div>
      </section>

      <div class="subunit-stack">
        ${DATA.theoryBank
          .map(
            (t, idx) => `
            <article class="theory-q-card">
              <div class="unit-card-top">
                <span class="badge badge-neutral">Q${idx + 1} · ${t.tag}</span>
                ${regimeBadgeHTML(t.regime)}
              </div>
              <h2 class="theory-q-title">${t.q}</h2>

              ${
                !isGlance
                  ? `<div class="theory-part">
                      <div class="theory-label">Introduction</div>
                      <p class="theory-prose">${fmt(t.intro)}</p>
                    </div>`
                  : ""
              }

              <div class="theory-part">
                <div class="theory-label">Main Body (Key Scoring Points)</div>
                <ul class="clean-list">${t.body.map((b) => `<li>${fmt(b)}</li>`).join("")}</ul>
              </div>

              ${
                !isGlance
                  ? `<div class="theory-conclusion">
                      <div class="theory-label" style="margin-bottom:3px;">Conclusion</div>
                      ${fmt(t.conclusion)}
                    </div>`
                  : ""
              }
            </article>`
          )
          .join("")}
      </div>
    `;

    document.getElementById("theory-back-home").addEventListener("click", () => {
      state.view = "home";
      render();
    });

    mainEl.querySelectorAll("[data-theory-mode]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.theoryMode = btn.dataset.theoryMode;
        render();
      });
    });
  }

  function render() {
    persistAppState();
    if (state.view === "home") renderHome();
    else if (state.view === "theory") renderTheory();
    else renderUnit();
  }

  render();
})();
