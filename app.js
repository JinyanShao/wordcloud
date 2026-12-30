import { lexicalCopy, lexemeKey, listSourceSenses, previewMeaning } from "./learning/lexical-policy.mjs?v=fr-default-1";
import { createTraceStore } from "./learning/trace-store.mjs?v=trace-1";

(() => {
  "use strict";

  const graphCorePromise = fetch("graph-core.json?v=split-senses-1").then((res) => {
    if (!res.ok) throw new Error(`graph-core.json ${res.status}`);
    return res.json();
  });
  const i18nPromise = import("./learning/i18n.mjs?v=fr-default-1").catch(() => null);

  return (async () => {

  const $ = (selector) => document.querySelector(selector);
  const canvas = $("#stage");
  const ctx = canvas.getContext("2d", { alpha: false });
  const viewport = $("#viewport");
  const panel = $("#panel");
  const panelContent = $("#panel-content");
  const panelResizer = $("#panel-resizer");
  const PANEL_WIDTH_KEY = "wordcloud.panelWidth.v1";
  function clampPanelWidth(px) {
    const vw = window.innerWidth || 1280;
    const minCanvas = vw >= 1100 ? 340 : 260;
    const maxW = Math.max(360, vw - minCanvas - 36);
    return Math.max(320, Math.min(maxW, Math.round(px)));
  }
  function applySavedPanelWidth() {
    try {
      const saved = Number(localStorage.getItem(PANEL_WIDTH_KEY));
      if (Number.isFinite(saved) && saved >= 320) {
        panel.style.setProperty("--panel-width", `${clampPanelWidth(saved)}px`);
      }
    } catch (_) {}
  }
  applySavedPanelWidth();

  const PANEL_DISPLAY_KEY = "wordcloud.panelDisplay.v1";
  const PANEL_FONT_MIN = 0.85;
  const PANEL_FONT_MAX = 1.5;
  const PANEL_FONT_STEP = 0.05;
  const PANEL_BLOCK_KEYS = ["study", "family", "gloss", "learner", "senses", "forms", "sourced", "more"];
  const PANEL_TOGGLE_KEYS = PANEL_BLOCK_KEYS.filter((k) => k !== "study");
  const panelDisplayToggle = $("#panel-display-toggle");
  const panelDisplayPopover = $("#panel-display-popover");

  function clampPanelFontScale(value) {
    const num = Number(value);
    if (!Number.isFinite(num)) return 1;
    const snapped = Math.round(num / PANEL_FONT_STEP) * PANEL_FONT_STEP;
    return Number(Math.max(PANEL_FONT_MIN, Math.min(PANEL_FONT_MAX, snapped)).toFixed(2));
  }

  function loadPanelDisplayState() {
    try {
      const raw = JSON.parse(localStorage.getItem(PANEL_DISPLAY_KEY) || "null");
      if (!raw || typeof raw !== "object") return { fontScale: 1, hidden: [] };
      const fontScale = clampPanelFontScale(raw.fontScale ?? 1);
      const validSet = new Set(PANEL_TOGGLE_KEYS);
      const hidden = Array.isArray(raw.hidden)
        ? [...new Set(raw.hidden.filter((key) => typeof key === "string" && validSet.has(key)))]
        : [];
      return { fontScale, hidden };
    } catch (_) {
      return { fontScale: 1, hidden: [] };
    }
  }

  let panelDisplayState = loadPanelDisplayState();

  function savePanelDisplayState() {
    try {
      if (panelDisplayState.fontScale === 1 && panelDisplayState.hidden.length === 0) {
        localStorage.removeItem(PANEL_DISPLAY_KEY);
      } else {
        localStorage.setItem(PANEL_DISPLAY_KEY, JSON.stringify(panelDisplayState));
      }
    } catch (_) {}
  }

  function applyPanelDisplaySettings() {
    panel.style.setProperty("--panel-scale", String(panelDisplayState.fontScale));
    const hiddenSet = new Set(panelDisplayState.hidden);
    for (const key of PANEL_BLOCK_KEYS) {
      panel.toggleAttribute(`data-hide-${key}`, hiddenSet.has(key));
    }
    if (panelDisplayToggle) {
      const isCustomized = panelDisplayState.fontScale !== 1 || panelDisplayState.hidden.length > 0;
      panelDisplayToggle.classList.toggle("is-customized", isCustomized);
    }
  }

  function closePanelDisplayPopover() {
    if (!panelDisplayPopover || !panelDisplayToggle) return;
    panelDisplayPopover.classList.add("hidden");
    panelDisplayToggle.setAttribute("aria-expanded", "false");
  }

  function renderPanelDisplayPopover() {
    if (!panelDisplayPopover) return;
    const title = tr("panelDisplayTitle", "字号与显示");
    const fontLabel = tr("panelFontSizeLabel", "字号大小");
    const decLabel = tr("panelFontDecrease", "减小字号");
    const incLabel = tr("panelFontIncrease", "增大字号");
    const resetLabel = uiLang === "fr" ? "Réinitialiser" : "恢复默认";
    const sectionsLabel = tr("panelSectionsLabel", "显示内容（取消勾选可隐藏）");
    const showAllLabel = tr("panelShowAll", "全部显示");
    const defaultLabels = {
      family: "其他词性 / 词族",
      gloss: "中文释义",
      learner: "学习提示与例句",
      senses: "法语义项",
      forms: "常见词形变化",
      sourced: "来源确认关系",
      more: "笔记、连接与线索",
    };
    const labels = uiMsg?.panelSectionLabels || defaultLabels;
    const hiddenSet = new Set(panelDisplayState.hidden);
    const pct = Math.round(panelDisplayState.fontScale * 100);
    const atMin = panelDisplayState.fontScale <= PANEL_FONT_MIN + 0.001;
    const atMax = panelDisplayState.fontScale >= PANEL_FONT_MAX - 0.001;
    const isCustomized = panelDisplayState.fontScale !== 1 || panelDisplayState.hidden.length > 0;

    panelDisplayPopover.innerHTML = `
      <div class="panel-display-head">
        <strong>${escapeHtml(title)}</strong>
        ${isCustomized ? `<button class="panel-display-reset" type="button" data-font-reset>${escapeHtml(resetLabel)}</button>` : ""}
      </div>
      <div class="panel-display-font-row">
        <span class="panel-display-label">${escapeHtml(fontLabel)}</span>
        <div class="panel-font-controls">
          <button class="panel-font-btn" type="button" data-font-step="-1" aria-label="${escapeHtml(decLabel)}"${atMin ? " disabled" : ""}>A−</button>
          <input class="panel-font-range" type="range" min="${PANEL_FONT_MIN}" max="${PANEL_FONT_MAX}" step="${PANEL_FONT_STEP}" value="${panelDisplayState.fontScale}" aria-label="${escapeHtml(fontLabel)}">
          <button class="panel-font-btn" type="button" data-font-step="1" aria-label="${escapeHtml(incLabel)}"${atMax ? " disabled" : ""}>A+</button>
          <span class="panel-font-pct" aria-live="polite">${pct}%</span>
        </div>
      </div>
      <div class="panel-display-sections">
        <div class="panel-display-sec-head">
          <span class="panel-display-label">${escapeHtml(sectionsLabel)}</span>
          ${panelDisplayState.hidden.length ? `<button class="panel-display-reset" type="button" data-show-all>${escapeHtml(showAllLabel)}</button>` : ""}
        </div>
        <div class="panel-display-checks">
          ${PANEL_TOGGLE_KEYS.map((key) => `
            <label class="panel-display-check">
              <input type="checkbox" data-panel-vis="${escapeHtml(key)}"${hiddenSet.has(key) ? "" : " checked"}>
              <span>${escapeHtml(labels[key] || defaultLabels[key] || key)}</span>
            </label>
          `).join("")}
        </div>
      </div>
    `;

    panelDisplayPopover.querySelectorAll("[data-font-step]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const dir = Number(btn.dataset.fontStep);
        panelDisplayState.fontScale = clampPanelFontScale(panelDisplayState.fontScale + dir * PANEL_FONT_STEP);
        applyPanelDisplaySettings();
        savePanelDisplayState();
        renderPanelDisplayPopover();
      });
    });
    const rangeInput = panelDisplayPopover.querySelector(".panel-font-range");
    rangeInput?.addEventListener("input", () => {
      panelDisplayState.fontScale = clampPanelFontScale(rangeInput.value);
      applyPanelDisplaySettings();
      savePanelDisplayState();
      const pctEl = panelDisplayPopover.querySelector(".panel-font-pct");
      if (pctEl) pctEl.textContent = `${Math.round(panelDisplayState.fontScale * 100)}%`;
      const decBtn = panelDisplayPopover.querySelector('[data-font-step="-1"]');
      const incBtn = panelDisplayPopover.querySelector('[data-font-step="1"]');
      if (decBtn) decBtn.disabled = panelDisplayState.fontScale <= PANEL_FONT_MIN + 0.001;
      if (incBtn) incBtn.disabled = panelDisplayState.fontScale >= PANEL_FONT_MAX - 0.001;
    });
    rangeInput?.addEventListener("change", () => {
      renderPanelDisplayPopover();
    });
    panelDisplayPopover.querySelector("[data-font-reset]")?.addEventListener("click", () => {
      panelDisplayState.fontScale = 1;
      panelDisplayState.hidden = [];
      applyPanelDisplaySettings();
      savePanelDisplayState();
      renderPanelDisplayPopover();
    });
    panelDisplayPopover.querySelector("[data-show-all]")?.addEventListener("click", () => {
      panelDisplayState.hidden = [];
      applyPanelDisplaySettings();
      savePanelDisplayState();
      renderPanelDisplayPopover();
    });
    panelDisplayPopover.querySelectorAll("[data-panel-vis]").forEach((checkbox) => {
      checkbox.addEventListener("change", () => {
        const key = checkbox.dataset.panelVis;
        const nextHidden = new Set(panelDisplayState.hidden);
        if (checkbox.checked) nextHidden.delete(key);
        else nextHidden.add(key);
        panelDisplayState.hidden = PANEL_TOGGLE_KEYS.filter((k) => nextHidden.has(k));
        applyPanelDisplaySettings();
        savePanelDisplayState();
        renderPanelDisplayPopover();
      });
    });
  }

  applyPanelDisplaySettings();
  panelDisplayToggle?.addEventListener("click", () => {
    if (!panelDisplayPopover) return;
    const willOpen = panelDisplayPopover.classList.contains("hidden");
    if (willOpen) {
      if (isMobileLayout() && (sheetMode === "peek" || (window.innerHeight < 820 && sheetMode === "half"))) {
        setSheetMode("expanded");
      }
      if (panel.scrollTop > 20) panel.scrollTop = 0;
      renderPanelDisplayPopover();
      panelDisplayPopover.classList.remove("hidden");
      panelDisplayToggle.setAttribute("aria-expanded", "true");
    } else {
      closePanelDisplayPopover();
    }
  });
  if (panelResizer) {
    let dragStartX = 0;
    let dragStartW = 420;
    let dragging = false;
    panelResizer.addEventListener("pointerdown", (e) => {
      if (isMobileLayout() || e.button !== 0) return;
      dragging = true;
      dragStartX = e.clientX;
      dragStartW = panel.getBoundingClientRect().width || 420;
      panel.classList.add("is-resizing");
      panelResizer.setPointerCapture?.(e.pointerId);
      e.preventDefault();
    });
    panelResizer.addEventListener("pointermove", (e) => {
      if (!dragging) return;
      const nextW = clampPanelWidth(dragStartW + (dragStartX - e.clientX));
      panel.style.setProperty("--panel-width", `${nextW}px`);
    });
    const finishResize = () => {
      if (!dragging) return;
      dragging = false;
      panel.classList.remove("is-resizing");
      const finalW = clampPanelWidth(panel.getBoundingClientRect().width || 420);
      panel.style.setProperty("--panel-width", `${finalW}px`);
      try { localStorage.setItem(PANEL_WIDTH_KEY, String(finalW)); } catch (_) {}
      if (selected && !selected.startsWith("family-")) {
        enterFocus(selected, { addTrail: false, preserveCenter: true });
      }
      requestDraw();
    };
    panelResizer.addEventListener("pointerup", finishResize);
    panelResizer.addEventListener("pointercancel", finishResize);
    panelResizer.addEventListener("dblclick", () => {
      panel.style.removeProperty("--panel-width");
      try { localStorage.removeItem(PANEL_WIDTH_KEY); } catch (_) {}
      if (selected && !selected.startsWith("family-")) {
        enterFocus(selected, { addTrail: false, preserveCenter: true });
      }
      requestDraw();
    });
  }
  const tooltip = $("#tooltip");
  const search = $("#search");
  const searchResults = $("#search-results");
  function setActiveSearchOption(button) {
    searchResults.querySelectorAll(".search-result.active").forEach((el) => {
      el.classList.remove("active");
      el.removeAttribute("aria-selected");
    });
    if (button && button.id) {
      button.classList.add("active");
      button.setAttribute("aria-selected", "true");
      search?.setAttribute("aria-activedescendant", button.id);
    } else {
      search?.removeAttribute("aria-activedescendant");
    }
  }
  function setSearchResultsOpen(open) {
    searchResults.classList.toggle("hidden", !open);
    search?.setAttribute("aria-expanded", String(open));
    if (!open) setActiveSearchOption(null);
  }
  const focusBar = $("#focus-bar");
  const trailEl = $("#trail");
  const focusLegend = $("#focus-legend");
  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
  const coarsePointer = matchMedia("(pointer: coarse)");
  const PERSONAL_KEY = "wordcloud.personal.v2";
  const MOBILE_BREAKPOINT = 720;
  const CANVAS_FONT = 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
  const CANVAS_PIXEL_BUDGET = { mobile: 3600000, desktop: 9000000 };

  const SIGNALS = [[1, "Proximité sémantique"], [2, "Dérivation sourcée"], [4, "Proximité graphique"], [8, "Proximité phonétique"], [16, "Relation vérifiée"], [32, "Squelette de carte"], [64, "Piste morphologique Lexique"]];
  const RELATION_NAMES = { syn: "Synonyme", compare: "Nuance", fam: "Dérivation", drift: "Glissement", trap: "Confusion", ant: "Antonyme", cause: "Cause" };
  const RELATION_ORDER = ["fam", "syn", "ant", "compare", "drift", "cause", "trap", "personal"];
  const FOCUS_LIMITS = { syn: 5, ant: 4, compare: 3, drift: 3, cause: 3, trap: 3, fam: 6, personal: 3 };
  const RELATION_STYLE = {
    syn: { color: "#7b8188", dash: [], arrow: false },
    compare: { color: "#c07a22", dash: [], arrow: true },
    fam: { color: "#3477b8", dash: [], arrow: false },
    drift: { color: "#7859a6", dash: [], arrow: false },
    trap: { color: "#c7465d", dash: [], arrow: false },
    ant: { color: "#278867", dash: [], arrow: false },
    cause: { color: "#6f647d", dash: [], arrow: true },
    personal: { color: "#b96d22", dash: [2, 5], arrow: false },
    satellite: { color: "#a8a69f", dash: [], arrow: false },
  };
  const NODE = { id: 0, word: 1, pos: 2, level: 3, gloss: 4, x: 5, y: 6, size: 7, community: 8, freq: 9, hasGloss: 10, status: 11, note: 12 };

  function runtimeNode(row) {
    const x = row[NODE.x], y = row[NODE.y];
    return {
      id: String(row[NODE.id]), word: row[NODE.word], pos: row[NODE.pos], level: row[NODE.level] || "—",
      gloss: row[NODE.gloss], x, y, homeX: x, homeY: y, drawX: x, drawY: y, targetX: x, targetY: y,
      size: row[NODE.size], community: row[NODE.community], freq: row[NODE.freq], status: row[NODE.status],
      note: row[NODE.note], personal: false, alpha: 1, targetAlpha: 1, focusRole: "global", focusColor: null,
    };
  }

  const {
    meta: GRAPH_META,
    nodes: GRAPH_NODES,
    links: GRAPH_LINKS,
    official_edges: GRAPH_OFFICIAL_EDGES,
    sense_buckets: GRAPH_SENSE_BUCKETS,
    sense_files: GRAPH_SENSE_FILES,
    sense_mask: GRAPH_SENSE_MASK,
  } = await graphCorePromise;

  const officialNodes = GRAPH_NODES.map(runtimeNode);
  const officialBySpelling = new Map();
  for (const node of officialNodes) {
    const key = node.word.toLocaleLowerCase("fr");
    if (!officialBySpelling.has(key)) officialBySpelling.set(key, []);
    officialBySpelling.get(key).push(node);
  }
  const familyWords = {
    lent: ["Adjectif · masculin", "Qualifie une personne ou une chose qui se déplace ou agit sans rapidité.", "Le bus est lent.", ""],
    lente: ["Adjectif · féminin", "Forme féminine de lent (+e), accordée avec un nom féminin ; c’est le même adjectif.", "La voiture est lente.", ""],
    lentement: ["Adverbe", "Formé sur le féminin lente + -ment pour préciser la manière dont l’action se déroule.", "Le bus avance lentement.", ""],
    lenteur: ["Nom · féminin (la lenteur)", "Formé de lent + -eur pour nommer la qualité elle-même (et non l’agent).", "La lenteur du bus me surprend.", ""],
  };
  const familyPosShort = { lent: "ADJ", lente: "ADJ", lentement: "ADV", lenteur: "NOM" };
  const familyNodes = Object.entries(familyWords).map(([word, detail]) => ({
    id: `family-${word}`, word, pos: familyPosShort[word] || "ADJ", gloss: detail[1], status: "sample", level: "Famille",
    x: 0, y: 0, homeX: 0, homeY: 0, drawX: 0, drawY: 0, targetX: 0, targetY: 0,
    size: 3.4, alpha: 0, targetAlpha: 0, focusRole: "background", personal: false,
  }));
  const familyEdges = [
    ["lent", "lente", "féminin +e"], ["lente", "lentement", "+ment · adv."], ["lent", "lenteur", "+eur · nom"],
  ];
  const nodeById = new Map(officialNodes.map((node) => [node.id, node]));
  const baseLinks = GRAPH_LINKS.map((row) => ({ a: String(row[0]), b: String(row[1]), mask: row[2], weight: row[3] }));
  const globalDrawableLinks = [];
  for (const edge of baseLinks) {
    if (!(edge.mask & (1 | 2 | 16)) || edge.weight < .26) continue;
    const a = nodeById.get(edge.a);
    const b = nodeById.get(edge.b);
    if (a && b) globalDrawableLinks.push({ a, b, weight: edge.weight });
  }
  function normalizeOfficialEdge(row) {
    return {
      a: String(row[0]), b: String(row[1]), relation: row[2], dimension: row[3], subtype: row[4], direction: row[5],
      label: row[6], explanation: row[7], confidence: row[8], review: row[9], kind: "official",
    };
  }
  const officialEdges = (GRAPH_OFFICIAL_EDGES || []).map(normalizeOfficialEdge);
  const learnerRelationsByPair = new Map();
  const learnerSenseByLexeme = new Map();
  const curatedNodeIds = new Set();
  let learnerSensePromise = null;
  function indexLearnerSenseContent(data) {
    const records = Array.isArray(data?.records) ? data.records : [];
    for (const record of records) {
      learnerSenseByLexeme.set(String(record.lexeme_id), record);
      curatedNodeIds.add(String(record.lexeme_id));
    }
  }
  function loadLearnerSenseContent() {
    if (learnerSensePromise) return learnerSensePromise;
    if (typeof LEARNER_SENSE_CONTENT !== "undefined") {
      indexLearnerSenseContent(LEARNER_SENSE_CONTENT);
      return Promise.resolve();
    }
    learnerSensePromise = new Promise((resolve) => {
      const script = document.createElement("script");
      script.src = "learner-sense-content.js?v=learning-21";
      script.async = true;
      script.onload = () => {
        if (typeof LEARNER_SENSE_CONTENT !== "undefined") indexLearnerSenseContent(LEARNER_SENSE_CONTENT);
        if (selected && nodeById.has(selected)) renderPanel(nodeById.get(selected), { preserveScroll: true });
        updateStats();
        requestDraw();
        resolve();
      };
      script.onerror = () => {
        learnerSensePromise = null;
        resolve();
      };
      document.head.appendChild(script);
    });
    return learnerSensePromise;
  }
  if (typeof LEARNER_SENSE_CONTENT !== "undefined") indexLearnerSenseContent(LEARNER_SENSE_CONTENT);
  const familyInsightsByPair = new Map();
  let familyInsightsList = [];
  let coreCuratedEdges = [];
  const comparisonCardsByNode = new Map();
  const comparisonCardByRelation = new Map();
  const comparisonKey = (a, b, relation) => `${pairKey(String(a), String(b))}|${relation}`;
  let glossOverrides = {};
  const BLOCKED_WORDS = new Set(["con", "connerie", "merde", "putain", "salaud", "cul", "anus"]);
  let suppressedEdgePairs = new Set();
  let suppressedTypedEdges = new Set();
  function isEdgeSuppressed(idA, idB, relation) {
    if (suppressedEdgePairs.has(pairKey(idA, idB))) return true;
    return relation ? suppressedTypedEdges.has(`${pairKey(idA, idB)}|${relation}`) : false;
  }
  function mergeCoreRelations(payload) {
    if (!payload || typeof payload !== "object") return;
    if (Array.isArray(payload.suppressEdges)) {
      suppressedEdgePairs = new Set(payload.suppressEdges.map(([a, b]) => pairKey(String(a), String(b))));
    }
    if (Array.isArray(payload.suppressTypedEdges)) {
      suppressedTypedEdges = new Set(payload.suppressTypedEdges.map(([a, b, rel]) => `${pairKey(String(a), String(b))}|${rel}`));
    }
    if (suppressedEdgePairs.size || suppressedTypedEdges.size) {
      for (const [id, list] of officialAdj) {
        const filtered = list.filter((edge) => !isEdgeSuppressed(id, edge.other, edge.relation));
        if (filtered.length !== list.length) officialAdj.set(id, filtered);
      }
    }
    if (Array.isArray(payload.comparisonCards?.records)) {
      comparisonCardsByNode.clear();
      comparisonCardByRelation.clear();
      for (const card of payload.comparisonCards.records) {
        const ids = [String(card.a), String(card.b)];
        if (!ids.every(id => nodeById.has(id) && !BLOCKED_WORDS.has(nodeById.get(id).word))) continue;
        if (isEdgeSuppressed(ids[0], ids[1], card.relation)) continue;
        for (const id of ids) {
          if (!comparisonCardsByNode.has(id)) comparisonCardsByNode.set(id, []);
          comparisonCardsByNode.get(id).push(card);
        }
        comparisonCardByRelation.set(comparisonKey(card.a, card.b, card.relation), card);
      }
    }
    if (Array.isArray(payload.familyInsights)) {
      familyInsightsList = payload.familyInsights;
      familyInsightsByPair.clear();
      for (const item of payload.familyInsights) {
        familyInsightsByPair.set(pairKey(String(item.a), String(item.b)), item);
      }
    }
    if (Array.isArray(payload.relations)) {
      coreCuratedEdges = [];
      for (const rel of payload.relations) {
        const a = String(rel.a), b = String(rel.b);
        if (!nodeById.has(a) || !nodeById.has(b) || a === b || isEdgeSuppressed(a, b, rel.relation)) continue;
        curatedNodeIds.add(a);
        curatedNodeIds.add(b);
        const edgeObj = {
          a, b, relation: rel.relation, dimension: rel.relation === "fam" ? "derivational_morphology" : "pedagogical_core",
          subtype: rel.subtype || "core_curated",
          direction: rel.direction || "", label: rel.label || "", label_fr: rel.label_fr || "",
          explanation: rel.explanation || "", explanation_fr: rel.explanation_fr || "",
          confidence: 0.99, review: "editorial_reviewed", kind: "official",
        };
        if (rel.relation === "fam") coreCuratedEdges.push(edgeObj);
        const already = (officialAdj.get(a) || []).some((e) => e.other === b && e.relation === rel.relation);
        if (already) continue;
        if (!officialAdj.has(a)) officialAdj.set(a, []);
        if (!officialAdj.has(b)) officialAdj.set(b, []);
        officialAdj.get(a).push({ ...edgeObj, other: b });
        officialAdj.get(b).push({ ...edgeObj, other: a });
      }
    }
    if (selected && !selected.startsWith("family-")) {
      enterFocus(selected, { addTrail: false, preserveCenter: true });
    } else if (mapFilter === "curated") {
      updateStats();
      requestDraw();
    }
  }
  let coreRelationsPromise = null;
  function loadCoreRelations() {
    if (!coreRelationsPromise) {
      coreRelationsPromise = fetch("learning/core-relations.json?v=lexical-1")
        .then((res) => (res.ok ? res.json() : null))
        .catch(() => null)
        .then((data) => {
          mergeCoreRelations(data);
          return data;
        });
    }
    return coreRelationsPromise;
  }
  let uiLang = "fr";
  let i18nMod = null;
  let uiMsg = null;
  let sheetMode = "half";
  function tr(key, fallback) {
    return (uiMsg && key in uiMsg) ? uiMsg[key] : fallback;
  }
  function hasCjkText(text) {
    return i18nMod ? i18nMod.hasCjk(text) : /[\u4e00-\u9fff]/.test(String(text || ""));
  }
  function formatMorph(label, subtype, toPos = "") {
    return i18nMod ? i18nMod.translateMorphLabel(label, subtype, uiLang, toPos) : (label || "");
  }
  function formatMorphChip(label, subtype, toPos = "") {
    if (i18nMod?.translateMorphChip) return i18nMod.translateMorphChip(label, subtype, uiLang, toPos);
    return formatMorph(label, subtype, toPos);
  }
  function formatFormTag(tag) {
    return i18nMod ? i18nMod.translateFormTag(tag, uiLang) : (tag || "");
  }
  function syncResetButton() {
    const btn = $("#reset");
    if (!btn) return;
    btn.classList.toggle("hidden", !selected && mapFilter === "all");
    btn.textContent = resetLabel();
  }
  function syncSheetLabels() {
    const labelEl = $("#panel-sheet-label");
    const toggleBtn = $("#panel-sheet-toggle");
    const peekBtn = $("#panel-sheet-peek");
    const expandTxt = tr("panelExpandLabel", "展开详情");
    const halfTxt = tr("panelHalfLabel", "恢复半屏");
    const collapseTxt = tr("panelCollapseLabel", "收起看图");
    if (labelEl) labelEl.textContent = sheetMode === "expanded" ? halfTxt : expandTxt;
    if (toggleBtn) toggleBtn.setAttribute("aria-label", sheetMode === "expanded" ? halfTxt : expandTxt);
    if (peekBtn) peekBtn.textContent = sheetMode === "peek" ? halfTxt : collapseTxt;
  }
  function setSheetMode(nextMode, { animate = true } = {}) {
    sheetMode = nextMode;
    panel.dataset.sheet = sheetMode;
    syncSheetLabels();
    if (selected && focusCenter && isMobileLayout()) {
      const target = focusViewTarget(focusCenter, focusScaleFor(focusConnections.length), !panel.classList.contains("hidden"));
      if (animate) animateView(target, 280);
      else { view = target; requestDraw(); }
    }
  }
  function resetLabel() {
    if (isMobileLayout()) return tr("navResetMobile", "全图");
    return selected ? tr("navResetBack", "返回全图") : tr("navResetHome", "全图");
  }
  function syncUrlState({ lang, word, pos } = {}) {
    try {
      const url = new URL(window.location.href);
      if (lang !== undefined) {
        if (lang && lang !== "fr") url.searchParams.set("lang", lang);
        else url.searchParams.delete("lang");
      }
      if (word !== undefined) {
        if (word) url.searchParams.set("word", word);
        else url.searchParams.delete("word");
        if (pos) url.searchParams.set("pos", pos);
        else url.searchParams.delete("pos");
      }
      history.replaceState(null, "", url.pathname + (url.search ? url.search : "") + url.hash);
    } catch (_) {
      // Ignore history restrictions
    }
  }
  function openInitialWordFromUrl() {
    try {
      const params = new URLSearchParams(window.location.search);
      const targetWord = (params.get("word") || "").trim().toLocaleLowerCase("fr");
      if (!targetWord) return;
      const matches = BLOCKED_WORDS.has(targetWord) ? [] : officialBySpelling.get(targetWord) || [];
      const pos = params.get("pos");
      const target = pos ? matches.find(n => n.pos === pos) : matches.length === 1 ? matches[0] : null;
      if (target) enterFocus(target.id, { resetTrail: true });
      else if (matches.length) {
        search.value = targetWord;
        doSearch();
      }
    } catch (_) {
      // Ignore invalid query
    }
  }
  function applyUiLanguage(lang) {
    if (!i18nMod) return;
    uiLang = lang;
    uiMsg = i18nMod.getMessages(lang);
    document.documentElement.lang = uiMsg.htmlLang;
    document.title = uiMsg.title;
    const setText = (sel, val) => { const el = $(sel); if (el) el.textContent = val; };
    const setAttr = (sel, attr, val) => { const el = $(sel); if (el && val !== undefined) el.setAttribute(attr, val); };
    setText(".brand small", uiMsg.brandSub);
    setAttr("#brand", "aria-label", uiMsg.brandAria);
    if (search) {
      search.placeholder = uiMsg.searchPlaceholder;
      search.setAttribute("aria-label", uiMsg.searchAria);
    }
    setText("#daily-list-open-label", uiMsg.navDailyList);
    setText("#study-open-label", uiMsg.navStudy);
    syncResetButton();
    const langBtn = $("#lang-toggle");
    if (langBtn) {
      langBtn.textContent = uiMsg.langPill;
      langBtn.title = uiMsg.langTitle;
    }
    setAttr("#stage", "aria-label", uiMsg.stageAria);
    setAttr("#focus-bar", "aria-label", uiMsg.focusBarAria);
    setAttr("#focus-back", "aria-label", uiMsg.brandAria);
    setAttr("#focus-back", "title", uiMsg.focusBackTitle);
    setAttr(".zoom-controls", "aria-label", uiMsg.zoomGroupAria);
    setAttr("#zoom-in", "aria-label", uiMsg.zoomInAria);
    setAttr("#zoom-in", "title", uiMsg.zoomInTitle);
    setAttr("#zoom-out", "aria-label", uiMsg.zoomOutAria);
    setAttr("#zoom-out", "title", uiMsg.zoomOutTitle);
    setAttr("#map-filter", "aria-label", uiMsg.mapFilterAria);
    setAttr("#map-filter", "title", uiMsg.mapFilterAria);
    setText("#map-filter", uiMsg.mapFilterLabel);
    setAttr("#add-open", "aria-label", uiMsg.addOpenAria);
    setAttr("#add-open", "title", uiMsg.addOpenAria);
    setAttr("#panel-resizer", "aria-label", uiLang === "fr" ? "Redimensionner le panneau de détails" : "调整详情面板宽度");
    setAttr("#panel-resizer", "title", uiLang === "fr" ? "Glisser pour ajuster la largeur (double-clic pour réinitialiser)" : "拖动调整宽度（双击恢复默认）");
    setAttr("#panel-close", "aria-label", uiMsg.panelCloseAria);
    setAttr("#panel-display-toggle", "aria-label", uiMsg.panelDisplayAria);
    setAttr("#panel-display-toggle", "title", uiMsg.panelDisplayTitle);
    setAttr("#panel-display-popover", "aria-label", uiMsg.panelDisplayTitle);
    if (panelDisplayPopover && !panelDisplayPopover.classList.contains("hidden")) {
      renderPanelDisplayPopover();
    }
    setAttr("[data-patterns-close]", "aria-label", uiMsg.patternsCloseAria);
    setAttr("[data-study-close]", "aria-label", uiMsg.studyCloseAria);
    setAttr("[data-notice-close]", "aria-label", uiMsg.noticeCloseAria);
    setAttr("#add-mask", "aria-label", uiMsg.addMaskAria);
    setAttr("#add-close", "aria-label", uiMsg.addMaskAria);
    setAttr("#focus-legend", "aria-label", uiMsg.focusLegendAria);
    syncSheetLabels();
    setText("#map-copy p", uiMsg.mapIntro);
    setText("#family-start", uiMsg.familyStart);
    document.querySelectorAll("[data-curated-id]").forEach((btn) => {
      const label = uiMsg.curatedEntries?.[btn.dataset.curatedId];
      if (label) btn.textContent = label;
    });
    setAttr("#level-filter-strip", "aria-label", uiMsg.mapFilterGroupAria);
    document.querySelectorAll("[data-map-filter]").forEach((btn) => {
      const label = uiMsg.mapFilters?.[btn.dataset.mapFilter];
      if (label) btn.textContent = label;
    });
    setText("#legend-toggle", uiMsg.legendToggle);
    setText("#notice-open", uiMsg.legendNoticeBtn);
    const legendSpans = document.querySelectorAll("#legend-body > p:not([data-legend-form-row]) > span");
    if (legendSpans.length >= 5) {
      legendSpans[0].innerHTML = `${escapeHtml(uiMsg.legendRadial)}<br><small>${escapeHtml(uiMsg.legendRadialSub)}</small>`;
      legendSpans[1].innerHTML = `${escapeHtml(uiMsg.legendLayout)}<br><small>${escapeHtml(uiMsg.legendLayoutSub)}</small>`;
      legendSpans[2].textContent = uiMsg.legendOfficial;
      legendSpans[3].textContent = uiMsg.legendPersonal;
      legendSpans[4].innerHTML = `${escapeHtml(uiMsg.legendStudy)}<br><small>${escapeHtml(uiMsg.legendStudySub)}</small>`;
    }
    const formLegendSpan = document.querySelector("[data-legend-form-row] span");
    if (formLegendSpan) {
      const formLabel = tr("edgeFormChip", uiLang === "fr" ? "Forme ?" : "形近");
      const formSub = uiLang === "fr" ? "Candidat automatique en pointillé" : "细虚线自动候选，非已确认关系";
      formLegendSpan.innerHTML = `${escapeHtml(formLabel)}<br><small>${escapeHtml(formSub)}</small>`;
    }
    setText("[data-legend-trace-key]", uiMsg.legendTraceKey);
    const flKeys = ["syn", "fam", "compare", "drift", "trap", "ant", "cause"];
    const flSpans = document.querySelectorAll("#focus-legend > span");
    flSpans.forEach((span, i) => {
      const k = flKeys[i];
      const dot = span.querySelector("i");
      if (k && uiMsg.relShort?.[k] && dot) {
        span.replaceChildren(dot, document.createTextNode(uiMsg.relShort[k]));
      }
    });
    setText("#focus-legend small", uiMsg.focusLegendNote);
    setText("#add-dialog .eyebrow", uiMsg.addEyebrow);
    setText("#add-title", uiMsg.addTitle);
    setText('[data-add-label="word"]', uiMsg.addWordLabel);
    setText('[data-add-label="gloss"]', uiMsg.addGlossLabel);
    setText('[data-add-label="target"]', uiMsg.addTargetLabel);
    setText('[data-add-label="reason"]', uiMsg.addReasonLabel);
    setAttr("#add-word", "placeholder", uiMsg.addWordPh);
    setAttr("#add-gloss", "placeholder", uiMsg.addGlossPh);
    setAttr("#add-target", "placeholder", uiMsg.addTargetPh);
    setAttr("#add-relation", "placeholder", uiMsg.addReasonPh);
    setText("#add-cancel", uiMsg.addCancel);
    setText("#add-form .primary-button", uiMsg.addSubmit);
    setText("#study-dialog .eyebrow", uiMsg.studyEyebrow);
    setText("#study-title", uiMsg.studyTitle);
    setText("#notice-dialog .eyebrow", uiMsg.noticeEyebrow);
    setText("#notice-title", uiMsg.noticeTitle);
    setText("#notice-dialog .study-summary", uiMsg.noticeIntro);
    setText("#notice-dialog .candidate-note", uiMsg.noticeFooter);
    const noticeList = $("#notice-dialog .study-defs");
    if (noticeList && Array.isArray(uiMsg.noticeItems)) {
      noticeList.innerHTML = uiMsg.noticeItems.map((item) => `<li><strong>${escapeHtml(item.name)}</strong>${uiLang === "zh" ? "：" : ": "}${escapeHtml(item.desc)}</li>`).join("");
    }
    Object.assign(posNames, uiMsg.pos);
    if (uiMsg.sampleFamily) {
      for (const fn of familyNodes) {
        const d = uiMsg.sampleFamily.words?.[fn.word];
        if (d) fn.gloss = d[1];
        fn.level = uiMsg.sampleFamily.level || fn.level;
      }
    }
    updateStats();
    studyApi?.refreshLanguage?.();
    patternsApi?.refreshLang?.();
    if (search.value.trim() && !searchResults.classList.contains("hidden")) doSearch();
    if (selected) {
      const current = nodeById.get(selected);
      if (current) renderPanel(current, { preserveScroll: true });
    }
    delete document.documentElement.dataset.i18nPending;
    requestDraw();
  }
  i18nPromise
    .then((mod) => {
      if (!mod) throw new Error("i18n unavailable");
      i18nMod = mod;
      const initial = mod.resolveInitialLang(window.location.search, mod.loadSavedLang());
      applyUiLanguage(initial);
    syncViewportTop();
      openInitialWordFromUrl();
      try {
        const savedDaily = JSON.parse(localStorage.getItem("wordcloud.dailySession.v1") || "null");
        if (savedDaily?.active) getStudy().then((s) => s.restoreDailySession?.());
      } catch (_) {}
      $("#lang-toggle")?.addEventListener("click", () => {
        const next = mod.nextLang(uiLang);
        mod.saveLang(next);
        syncUrlState({ lang: next });
        applyUiLanguage(next);
      });
    })
    .catch(() => {
      delete document.documentElement.dataset.i18nPending;
    });

  let glossOverridesPromise = null;
  function loadGlossOverrides() {
    if (!glossOverridesPromise) {
      glossOverridesPromise = fetch("learning/gloss-overrides.json?v=lexical-1")
        .then((res) => (res.ok ? res.json() : null))
        .catch(() => null)
        .then((data) => {
          if (!data || typeof data.overrides !== "object") return;
          glossOverrides = data.overrides;
          if (selected) {
            const current = nodeById.get(selected);
            if (current) renderPanel(current, { preserveScroll: true });
          }
        });
    }
    return glossOverridesPromise;
  }
  let learnerContentData = typeof LEARNER_CONTENT !== "undefined" ? LEARNER_CONTENT : null;
  let learnerPatterns = learnerContentData?.observed_patterns || {};
  let learnerContentPromise = null;
  function indexLearnerContent(data) {
    if (!data) return;
    learnerContentData = data;
    learnerPatterns = data.observed_patterns || {};
    learnerRelationsByPair.clear();
    for (const relation of Object.values(data.relations || {})) {
      const key = [relation.a_id, relation.b_id].sort((a, b) => a - b).join("|");
      if (!learnerRelationsByPair.has(key)) learnerRelationsByPair.set(key, []);
      learnerRelationsByPair.get(key).push(relation);
    }
  }
  if (learnerContentData) indexLearnerContent(learnerContentData);

  function ensureLearnerContent() {
    if (learnerContentData) return Promise.resolve(learnerContentData);
    if (typeof LEARNER_CONTENT !== "undefined") {
      indexLearnerContent(LEARNER_CONTENT);
      return Promise.resolve(learnerContentData);
    }
    if (!learnerContentPromise) {
      learnerContentPromise = new Promise((resolve, reject) => {
        const script = document.createElement("script");
        script.src = "learner-content.js?v=phase-1";
        script.async = true;
        script.onload = () => {
          if (typeof LEARNER_CONTENT !== "undefined") {
            indexLearnerContent(LEARNER_CONTENT);
            resolve(learnerContentData);
          } else {
            reject(new Error("LEARNER_CONTENT unavailable"));
          }
        };
        script.onerror = () => {
          learnerContentPromise = null;
          reject(new Error("Failed to load learner-content.js"));
        };
        document.head.appendChild(script);
      });
    }
    return learnerContentPromise;
  }
  const layoutAdj = new Map();
  const officialAdj = new Map();

  function addAdj(map, id, value) {
    if (!map.has(id)) map.set(id, []);
    map.get(id).push(value);
  }
  for (const edge of baseLinks) {
    addAdj(layoutAdj, edge.a, { ...edge, other: edge.b });
    addAdj(layoutAdj, edge.b, { ...edge, other: edge.a });
  }
  for (const edge of officialEdges) {
    addAdj(officialAdj, edge.a, { ...edge, other: edge.b });
    addAdj(officialAdj, edge.b, { ...edge, other: edge.a });
  }

  // Only source-labelled morphology contributes to the learning family index.
  const sourcedFamilyEdges = officialEdges.filter(e => e.relation === "fam" && e.review === "sourced" && e.dimension === "derivational_morphology");
  const familyAdj = new Map(), familyGroups = new Map();
  const posNames = { VER: "Verbe", NOM: "Nom", ADJ: "Adjectif", ADV: "Adverbe" };
  function orientedPair(edge) {
    const ids = edge.direction.split("->");
    return ids.length === 2 && ids.includes(edge.a) && ids.includes(edge.b) ? ids : null;
  }
  for (const edge of sourcedFamilyEdges) {
    addAdj(familyAdj, edge.a, { ...edge, other: edge.b });
    addAdj(familyAdj, edge.b, { ...edge, other: edge.a });
  }
  for (const id of familyAdj.keys()) {
    if (familyGroups.has(id)) continue;
    const group = [], pending = [id], seen = new Set([id]);
    while (pending.length) {
      const current = pending.pop(); group.push(current);
      for (const edge of familyAdj.get(current) || []) if (!seen.has(edge.other)) { seen.add(edge.other); pending.push(edge.other); }
    }
    for (const member of group) familyGroups.set(member, group);
  }

  let graphDetailsPromise = null;
  function indexDeferredGraphData(payload) {
    if (!payload || typeof payload !== "object") return;
    for (const row of payload.links || []) {
      const edge = { a: String(row[0]), b: String(row[1]), mask: row[2], weight: row[3] };
      baseLinks.push(edge);
      addAdj(layoutAdj, edge.a, { ...edge, other: edge.b });
      addAdj(layoutAdj, edge.b, { ...edge, other: edge.a });
    }
    const incomingOfficialEdges = (payload.official_edges || []).map(normalizeOfficialEdge);
    officialEdges.push(...incomingOfficialEdges);
    for (const edge of incomingOfficialEdges) {
      addAdj(officialAdj, edge.a, { ...edge, other: edge.b });
      addAdj(officialAdj, edge.b, { ...edge, other: edge.a });
    }
    sourcedFamilyEdges.length = 0;
    sourcedFamilyEdges.push(...officialEdges.filter(e => e.relation === "fam" && e.review === "sourced" && e.dimension === "derivational_morphology"));
    familyAdj.clear();
    familyGroups.clear();
    for (const edge of sourcedFamilyEdges) {
      addAdj(familyAdj, edge.a, { ...edge, other: edge.b });
      addAdj(familyAdj, edge.b, { ...edge, other: edge.a });
    }
    for (const id of familyAdj.keys()) {
      if (familyGroups.has(id)) continue;
      const group = [], pending = [id], seen = new Set([id]);
      while (pending.length) {
        const current = pending.pop(); group.push(current);
        for (const edge of familyAdj.get(current) || []) if (!seen.has(edge.other)) { seen.add(edge.other); pending.push(edge.other); }
      }
      for (const member of group) familyGroups.set(member, group);
    }
    if (selected && !selected.startsWith("family-")) {
      enterFocus(selected, { addTrail: false, preserveCenter: true });
    } else {
      requestDraw();
    }
  }
  function loadGraphDetails() {
    if (!graphDetailsPromise) {
      graphDetailsPromise = fetch("graph-details.json?v=split-details-1")
        .then((res) => (res.ok ? res.json() : null))
        .catch(() => null)
        .then((payload) => {
          indexDeferredGraphData(payload);
          return payload;
        });
    }
    return graphDetailsPromise;
  }
  function morphologyCaption(edge) {
    const pair = orientedPair(edge);
    const toPos = pair ? nodeById.get(pair[1])?.pos : nodeById.get(edge.other)?.pos;
    const direction = pair
      ? pair.map(id => posNames[nodeById.get(id).pos] || nodeById.get(id).pos).join(" → ")
      : tr("familyUndirected", "同族关联");
    return `${formatMorph(edge.label, edge.subtype, toPos)} · ${direction}`;
  }
  function learnerRelationFor(edge) {
    const key = [Number(edge.a), Number(edge.b)].sort((a, b) => a - b).join("|");
    return (learnerRelationsByPair.get(key) || []).find((relation) =>
      (edge.subtype === "prefixation" && relation.relation_type === "prefix")
      || (edge.subtype === "suffixation" && relation.relation_type === "suffix")
      || (edge.subtype === "conversion" && relation.relation_type === "conversion")
      || (edge.subtype === "semantic_derivation" && relation.relation_type === "irregular_family"));
  }
  function renderFamily(node) {
    const edges = familyAdj.get(node.id) || [];
    if (!edges.length) return "";
    const memberIds = familyGroups.get(node.id);
    const others = memberIds.filter(id => id !== node.id).map(id=>nodeById.get(id)).sort((a,b)=>b.freq-a.freq || a.word.localeCompare(b.word,"fr"));
    const direct = new Map(edges.map(e=>[e.other,e]));
    const alignMap = uiMsg?.alignmentLabels || { transparent: "可按规律直推", shifted: "⚠ 词义偏移 · 留意区别", opaque: "⚠ 不可直猜 · 独立记" };
    const links = others.map((other) => {
      const insight = familyInsightsByPair.get(pairKey(node.id, other.id));
      const alignHtml = insight ? `<span class="align-pill align-${escapeHtml(insight.alignment)}">${escapeHtml(alignMap[insight.alignment] || insight.alignment)}</span>` : "";
      const insightNote = insight ? (uiLang === "fr" ? insight.note_fr : insight.note_zh) : "";
      const noteHtml = insightNote && (uiLang === "zh" || !hasCjkText(insightNote)) ? `<p class="family-insight-note">${escapeHtml(insightNote)}</p>` : "";
      const speakTitle = tr("speakClickTitle", "点击听发音");
      const speakWordAria = uiLang === "fr" ? `Écouter : ${other.word}` : `听发音：${other.word}`;
      return `<div class="family-row-item"><button class="relation-item official" style="--relation-color:#3477b8" data-node="${escapeHtml(other.id)}"><strong>${escapeHtml(other.word)}</strong><em>${escapeHtml(posNames[other.pos] || other.pos)}</em><small>${escapeHtml(direct.has(other.id) ? morphologyCaption(direct.get(other.id)) : tr("familyIndirect", "经其他成员相连 · 同词族"))}</small>${alignHtml}${glossPreview(other)}${noteHtml}</button><button class="family-spk-btn" type="button" lang="fr" data-speak-text="${escapeHtml(other.word)}" title="${escapeHtml(speakTitle)}" aria-label="${escapeHtml(speakWordAria)}">▷</button></div>`;
    }).join("");
    const blockedPatternWords = new Set(["con", "connerie", "merde", "putain", "salaud", "cul"]);
    if (!learnerContentData) {
      ensureLearnerContent()
        .then(() => {
          if (selected === node.id) renderPanel(node, { preserveScroll: true });
        })
        .catch(() => {});
    }
    const patterns = learnerContentData ? [...new Map(edges.map((edge) => {
      const relation = learnerRelationFor(edge);
      const pattern = relation?.observed_pattern_key && learnerPatterns[relation.observed_pattern_key];
      return pattern?.teaching_status === "deterministic" ? [pattern.pattern_key, { edge, pattern }] : null;
    }).filter(Boolean)).values()].map(({ edge, pattern }, idx) => {
      const examples = pattern.example_relation_keys.map(key => learnerContentData.relations[key]).filter((other) => {
        if (!other || memberIds.includes(String(other.a_id)) || memberIds.includes(String(other.b_id))) return false;
        const w1 = nodeById.get(String(other.a_id))?.word;
        const w2 = nodeById.get(String(other.b_id))?.word;
        return w1 && w2 && !blockedPatternWords.has(w1) && !blockedPatternWords.has(w2);
      });
      if (!examples.length) return "";
      const patSummary = uiMsg?.familyPatternSummary
        ? uiMsg.familyPatternSummary(morphologyCaption(edge), pattern.observed_pair_count)
        : `按同规律再解锁 · ${morphologyCaption(edge)} · ${pattern.observed_pair_count} 对`;
      return `<details class="family-pattern"><summary>${escapeHtml(patSummary)}</summary><div class="relation-list">${examples.map((other) => {
        const from = other.direction.known ? String(other.direction.from_id) : String(other.a_id);
        const to = other.direction.known ? String(other.direction.to_id) : String(other.b_id);
        const fn = nodeById.get(from);
        const tn = nodeById.get(to);
        const gf = uiLang === "zh" ? previewGloss(fn) : "";
        const gt = uiLang === "zh" ? previewGloss(tn) : "";
        const glossLine = (gf || gt) ? `${gf || "—"} ${other.direction.known ? "→" : "↔"} ${gt || "—"}` : tr("familyPatternOpen", "打开这个词族");
        return `<button class="relation-item" data-node="${escapeHtml(from)}"><strong>${escapeHtml(fn.word)} ${other.direction.known ? "→" : "↔"} ${escapeHtml(tn.word)}</strong><small>${escapeHtml(glossLine)}</small></button>`;
      }).join("")}</div></details>`;
    }).join("") : "";
    const heading = uiMsg?.familyHeading ? uiMsg.familyHeading(memberIds.length) : `一起认识 · ${memberIds.length} 个词`;
    const allFamilyTracked = Boolean(studyApi && [node, ...others].every((m) => studyApi.isTracked?.(m)));
    const studyAllLabel = allFamilyTracked
      ? tr("familyStudyAllDone", "★ 本族已收")
      : (uiMsg?.familyStudyAll ? uiMsg.familyStudyAll(memberIds.length) : `☆ 整串收进学习 (${memberIds.length})`);
    return `<section class="panel-section family-section" data-panel-block="family"><div class="family-head"><h2>${escapeHtml(heading)}</h2><button class="family-study-btn${allFamilyTracked ? " is-active" : ""}" type="button" data-study-family aria-pressed="${allFamilyTracked}">${escapeHtml(studyAllLabel)}</button></div><div class="relation-list">${links}</div>${patterns?`<div class="family-more-patterns">${patterns}</div>`:""}<a class="sense-source" href="https://demonette.fr/" target="_blank" rel="noopener noreferrer">${escapeHtml(tr("familySource", "构词来源：Démonette 2 · CC BY-SA 4.0 ↗"))}</a></section>`;
  }

  let personal = loadPersonal();
  let personalNodes = [];
  let personalEdges = [];
  let allNodes = [];
  let searchIndex = [];
  const normalizeSearch = word => word.toLocaleLowerCase("fr").replace(/œ/g, "oe").replace(/æ/g, "ae").normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  const officialSearchIndex = officialNodes.filter(node => !BLOCKED_WORDS.has(node.word)).map(node => ({ node, key: normalizeSearch(node.word) }));
  let selected = null;
  let hovered = null;
  let focusConnections = [];
  let focusEdges = [];
  let focusStarted = 0;
  let focusCenter = null;
  let trail = [];
  let width = 0;
  let height = 0;
  let dpr = 1;
  let dragging = false;
  let dragStart = null;
  let moved = false;
  let framePending = false;
  let hitBoxes = new Map();
  let view = { x: 0, y: 0, scale: 1 };
  let homeView = { x: 0, y: 0, scale: 1 };
  let viewTween = null;
  const activePointers = new Map();
  let pinchStart = null;

  let studyApi = null;
  let studyPromise = null;
  let patternsApi = null;
  let patternsMod = null;
  let patternsPromise = null;
  let activePatternRule = null;
  let rootGalaxyState = null;
  let rootGalaxyPromise = null;
  let galaxyHitBoxes = [];
  let hoveredGalaxyId = null;
  let mapFilter = "all";

  const curatedByNodeId = new Map();
  const curatedByKey = new Map();
  let curatedPrototypePromise = null;
  function loadCuratedPrototype() {
    if (!curatedPrototypePromise) {
      curatedPrototypePromise = fetch("learning/decks/curated-prototype.json")
        .then((res) => (res.ok ? res.json() : null))
        .catch(() => null)
        .then((data) => {
          if (!data || !Array.isArray(data.items)) return;
          for (const item of data.items) {
            if (item?.id != null) curatedByNodeId.set(String(item.id), item);
            if (item?.key) curatedByKey.set(item.key, item);
          }
          if (selected && nodeById.has(selected)) renderPanel(nodeById.get(selected), { preserveScroll: true });
        });
    }
    return curatedPrototypePromise;
  }

  function syncTraceControls() {
    const s = traceStore?.getSettings?.();
    if (!s) return;
    const showEl = $("#trace-show-toggle");
    const lookupEl = $("#trace-lookup-toggle");
    if (showEl) showEl.checked = Boolean(s.showTraces);
    if (lookupEl) lookupEl.checked = Boolean(s.recordLookup);
  }

  const traceStore = createTraceStore({
    onChange: () => {
      syncTraceControls();
      if (!selected && mapFilter === "traced") updateStats();
      requestDraw();
    },
  });
  syncTraceControls();

  function loadPersonal() {
    try {
      const value = JSON.parse(localStorage.getItem(PERSONAL_KEY) || "{}");
      return {
        nodes: Array.isArray(value.nodes) ? value.nodes : [],
        edges: Array.isArray(value.edges) ? value.edges : [],
        notes: value.notes && typeof value.notes === "object" && !Array.isArray(value.notes) ? value.notes : {},
      };
    } catch (_) {
      return { nodes: [], edges: [], notes: {} };
    }
  }

  function savePersonal() {
    try {
      localStorage.setItem(PERSONAL_KEY, JSON.stringify(personal));
    } catch (_) {
      // Ignore storage quota or private browsing write failures.
    }
  }

  function personalKeyFor(node) {
    if (!node || node.status === "sample") return "";
    return node.personal ? `mine:${node.id}` : `${node.word}|${node.pos}`;
  }

  function getNote(node) {
    const key = personalKeyFor(node);
    if (key && typeof personal.notes[key] === "string" && personal.notes[key]) return personal.notes[key];
    return node?.personal && typeof node.note === "string" ? node.note : "";
  }

  function setNote(node, text) {
    const key = personalKeyFor(node);
    if (!key) return;
    const clean = String(text || "").trim();
    if (clean) personal.notes[key] = clean;
    else delete personal.notes[key];
    if (node.personal) {
      const raw = personal.nodes.find((item) => String(item.id) === String(node.id));
      if (raw) raw.note = clean;
    }
    savePersonal();
    rebuildPersonal();
  }

  function addPersonalEdge(fromNode, targetNode, label) {
    if (!fromNode || !targetNode || fromNode.id === targetNode.id) return false;
    const key = pairKey(fromNode.id, targetNode.id);
    const exists = personal.edges.some((edge) => pairKey(String(edge.a), String(edge.b)) === key);
    if (exists) return false;
    personal.edges.push({ a: fromNode.id, b: targetNode.id, label: (label || "").trim() || tr("edgePersonalDefault", "我的联想") });
    savePersonal();
    rebuildPersonal();
    return true;
  }

  function removePersonalEdge(aId, bId) {
    const key = pairKey(String(aId), String(bId));
    const next = personal.edges.filter((edge) => pairKey(String(edge.a), String(edge.b)) !== key);
    if (next.length === personal.edges.length) return false;
    personal.edges = next;
    savePersonal();
    rebuildPersonal();
    return true;
  }

  function deletePersonalNode(id) {
    const targetId = String(id);
    const raw = personal.nodes.find((item) => String(item.id) === targetId);
    if (!raw) return false;
    personal.nodes = personal.nodes.filter((item) => String(item.id) !== targetId);
    personal.edges = personal.edges.filter((edge) => String(edge.a) !== targetId && String(edge.b) !== targetId);
    delete personal.notes[`mine:${targetId}`];
    savePersonal();
    rebuildPersonal();
    studyApi?.syncNodes(allNodes);
    return true;
  }

  function rebuildPersonal() {
    for (const node of personalNodes) nodeById.delete(node.id);
    personalNodes = personal.nodes.map((raw) => {
      const x = raw.x, y = raw.y;
      return {
        ...raw, id: String(raw.id), x, y, homeX: x, homeY: y, drawX: x, drawY: y, targetX: x, targetY: y,
        personal: true, size: raw.size || 3.2, status: "personal", level: "我的", alpha: 1, targetAlpha: 1,
        focusRole: "global", focusColor: RELATION_STYLE.personal.color,
      };
    });
    personalEdges = personal.edges.map((edge) => ({ ...edge, a: String(edge.a), b: String(edge.b), kind: "personal", relation: "personal" }));
    for (const node of personalNodes) nodeById.set(node.id, node);
    for (const node of familyNodes) nodeById.set(node.id, node);
    allNodes = officialNodes.concat(personalNodes, familyNodes);
    searchIndex = officialSearchIndex.concat(personalNodes.filter(node => typeof node.word === "string").map(node => ({ node, key: normalizeSearch(node.word) })));
  }
  rebuildPersonal();

  const xs = officialNodes.map((node) => node.x);
  const ys = officialNodes.map((node) => node.y);
  const bounds = { minX: Math.min(...xs), maxX: Math.max(...xs), minY: Math.min(...ys), maxY: Math.max(...ys) };
  const mapCenterX = (bounds.minX + bounds.maxX) / 2;
  const mapCenterY = (bounds.minY + bounds.maxY) / 2;
  const maxMapRadius = Math.max(1, ...officialNodes.map((n) => Math.hypot(n.x - mapCenterX, n.y - mapCenterY)));
  // Preselect recognizable word-family anchors distributed across concentric rings & sectors
  // so the landing galaxy surfaces high-leverage roots instead of obscure peripheral nouns.
  const globalLandmarkIds = (() => {
    const picked = new Set();
    const sectors = new Map();
    for (const node of officialNodes) {
      if (node.status !== "eligible" || node.word.length > 12 || node.word.includes(" ") || BLOCKED_WORDS.has(node.word)) continue;
      const dx = node.x - mapCenterX;
      const dy = node.y - mapCenterY;
      const rNorm = Math.hypot(dx, dy) / maxMapRadius;
      const ring = rNorm < 0.16 ? 0 : rNorm < 0.42 ? 1 : rNorm < 0.68 ? 2 : rNorm < 0.90 ? 3 : -1;
      if (ring < 0) continue;
      const sectorCount = ring === 0 ? 1 : ring === 1 ? 6 : 8;
      const ang = (Math.atan2(dy, dx) + Math.PI * 2) % (Math.PI * 2);
      const sector = Math.floor((ang / (Math.PI * 2)) * sectorCount);
      const key = `${ring}:${sector}`;
      const famLen = (familyGroups.get(node.id) || []).length;
      const cefrBoost = node.level === "A1" ? 3 : node.level === "A2" ? 1.8 : node.level === "B1" ? 1.2 : 1;
      const famBoost = famLen >= 4 ? 12 : famLen >= 2 ? 4 : 1;
      const score = Math.log10((node.freq || 1) + 1) * cefrBoost * famBoost;
      const best = sectors.get(key);
      if (!best || score > best.score) sectors.set(key, { node, score });
    }
    for (const { node } of sectors.values()) picked.add(node.id);
    return picked;
  })();

  function isMobileLayout() {
    return width <= MOBILE_BREAKPOINT;
  }

  function isCoarsePointer() {
    return isMobileLayout() || coarsePointer.matches;
  }

  function syncViewportTop() {
    const topbar = document.querySelector(".topbar");
    if (!topbar) return;
    const h = Math.ceil(topbar.getBoundingClientRect().height);
    document.documentElement.style.setProperty("--topbar-h", `${h}px`);
    viewport.style.top = window.innerWidth <= MOBILE_BREAKPOINT ? `${h}px` : "";
  }

  function canvasDpr(cssWidth, cssHeight) {
    const deviceDpr = Math.max(1, window.devicePixelRatio || 1);
    const mobile = cssWidth <= MOBILE_BREAKPOINT;
    const maxDpr = mobile ? 3 : 2.5;
    const pixelBudget = mobile ? CANVAS_PIXEL_BUDGET.mobile : CANVAS_PIXEL_BUDGET.desktop;
    const budgetDpr = Math.sqrt(pixelBudget / Math.max(1, cssWidth * cssHeight));
    return Math.max(1, Math.min(deviceDpr, maxDpr, budgetDpr));
  }

  let lastResizeWidth = 0;
  let lastResizeHeight = 0;
  function resize() {
    syncViewportTop();
    const rect = viewport.getBoundingClientRect();
    const nextWidth = Math.max(1, rect.width);
    const nextHeight = Math.max(1, rect.height);
    const widthChanged = Math.abs(nextWidth - lastResizeWidth) > 1;
    const heightJump = Math.abs(nextHeight - lastResizeHeight) > 140;
    const keyboardOpen = document.documentElement.classList.contains("keyboard-open");
    width = nextWidth;
    height = nextHeight;
    lastResizeWidth = nextWidth;
    lastResizeHeight = nextHeight;
    const resetEl = $("#reset");
    if (resetEl) resetEl.textContent = resetLabel();
    dpr = canvasDpr(width, height);
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;
    if (!keyboardOpen && (widthChanged || heightJump || !lastResizeWidth)) {
      if (selected) enterFocus(selected, { addTrail: false, preserveCenter: true });
      else fitHome(false);
    }
    requestDraw();
  }

  function computeHomeView() {
    const spanX = Math.max(1, bounds.maxX - bounds.minX);
    const spanY = Math.max(1, bounds.maxY - bounds.minY);
    return {
      x: (bounds.minX + bounds.maxX) / 2,
      y: (bounds.minY + bounds.maxY) / 2,
      scale: Math.min((width - 70) / spanX, (height - 70) / spanY),
    };
  }

  function fitHome(animate = true) {
    activeSpeech?.stop();
    homeView = computeHomeView();
    selected = null;
    hovered = null;
    focusConnections = [];
    focusEdges = [];
    focusCenter = null;
    trail = [];
    for (const node of allNodes) {
      node.targetX = node.homeX; node.targetY = node.homeY;
      node.targetAlpha = node.status === "sample" ? 0 : node.status === "eligible" || node.personal ? 1 : .44;
      node.focusRole = "global"; node.focusColor = null;
      node.galaxyColor = null; node.galaxyId = null;
    }
    if (mapFilter === "roots" && rootGalaxyState) {
      applyRootGalaxyTargets();
    }
    panel.classList.add("hidden");
    viewport.classList.remove("is-focused", "panel-open");
    focusBar.classList.add("hidden");
    focusLegend.classList.add("hidden");
    $("#legend").classList.remove("focus-hidden");
    $("#map-copy").classList.remove("quiet");
    syncResetButton();
    if (animate) {
      search.value = "";
      setSearchResultsOpen(false);
      syncUrlState({ word: "" });
    }
    updateStats();
    const targetView = (!selected && mapFilter === "roots" && rootGalaxyState)
      ? computeFilteredView("roots")
      : homeView;
    if (animate) animateView(targetView, 520); else view = { ...targetView };
    studyApi?.onFocusNodeChange?.(null);
    requestDraw();
  }

  function animateView(target, duration = 420) {
    if (reducedMotion.matches) {
      view = { ...target };
      viewTween = null;
    } else {
      viewTween = { from: { ...view }, to: { ...target }, began: performance.now(), duration };
    }
    requestDraw();
  }

  function screen(node) {
    return { x: (node.drawX - view.x) * view.scale + width / 2, y: (node.drawY - view.y) * view.scale + height / 2 };
  }

  function worldAt(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    return { x: view.x + (clientX - rect.left - width / 2) / view.scale, y: view.y + (clientY - rect.top - height / 2) / view.scale };
  }

  function visible(point, margin = 10) {
    return point.x >= -margin && point.x <= width + margin && point.y >= -margin && point.y <= height + margin;
  }

  function nodeRadius(node) {
    const base = node.personal ? 3.4 : node.size;
    return Math.max(1.05, Math.min(4.4, base * Math.sqrt(Math.max(.32, Math.min(view.scale, 1.8)))));
  }

  function pairKey(a, b) {
    return a < b ? `${a}|${b}` : `${b}|${a}`;
  }

  function personalFor(id) {
    return personalEdges.flatMap((edge) => {
      if (edge.a === id) return [{ ...edge, other: edge.b }];
      if (edge.b === id) return [{ ...edge, other: edge.a }];
      return [];
    });
  }

  function strongStructuralFor(id) {
    const officialPairs = new Set((officialAdj.get(id) || []).map((edge) => pairKey(id, edge.other)));
    return (layoutAdj.get(id) || [])
      .filter((edge) => (edge.mask & 2) && edge.weight >= .72 && !officialPairs.has(pairKey(id, edge.other)))
      .filter((edge) => nodeById.get(edge.other)?.word !== nodeById.get(id)?.word)
      .map((edge) => ({
        ...edge, a: id, b: edge.other, other: edge.other, relation: "fam", label: "构词线索", kind: "structural", review: "candidate",
      }));
  }

  function strongFormFor(id) {
    const officialPairs = new Set((officialAdj.get(id) || []).map((edge) => pairKey(id, edge.other)));
    return (layoutAdj.get(id) || [])
      .filter((edge) => (edge.mask & 4) && (edge.mask & 8) && edge.weight >= .76 && !officialPairs.has(pairKey(id, edge.other)))
      .filter((edge) => nodeById.get(edge.other)?.word !== nodeById.get(id)?.word)
      .map((edge) => ({
        ...edge, a: id, b: edge.other, other: edge.other, relation: "trap", label: "形音相近", kind: "form", review: "candidate",
      }));
  }

  function relationRank(edge) {
    const rank = RELATION_ORDER.indexOf(edge.relation);
    return rank < 0 ? RELATION_ORDER.length : rank;
  }

  function isProjectReviewed(edge) {
    return ["editorial_seed", "ai_reviewed", "editorial_reviewed", "human_reviewed"].includes(edge.review);
  }

  function connectionsFor(id, limit = 16) {
    if (String(id).startsWith("family-")) return familyEdges.filter(([a,b]) => id === `family-${a}` || id === `family-${b}`).map(([a,b,label]) => ({ a:`family-${a}`, b:`family-${b}`, other:id === `family-${a}` ? `family-${b}` : `family-${a}`, kind:"lesson", relation:"fam", label, direction:"a_to_b" }));
    const byNeighbor = new Map();
    const officialByNeighbor = new Map();
    for (const edge of officialAdj.get(id) || []) {
      if (isEdgeSuppressed(id, edge.other, edge.relation)) continue;
      if (BLOCKED_WORDS.has(nodeById.get(edge.other)?.word)) continue;
      if (!officialByNeighbor.has(edge.other)) officialByNeighbor.set(edge.other, []);
      officialByNeighbor.get(edge.other).push({ ...edge, kind: "official" });
    }
    for (const [other, relations] of officialByNeighbor) {
      relations.sort((a, b) => Number(isProjectReviewed(b)) - Number(isProjectReviewed(a)) || relationRank(a) - relationRank(b));
      byNeighbor.set(other, { ...relations[0], relations });
    }
    const candidates = [...personalFor(id), ...strongFormFor(id), ...strongStructuralFor(id)];
    const priority = { official: 4, personal: 3, form: 2, structural: 1 };
    for (const edge of candidates) {
      if (!nodeById.has(edge.other) || edge.other === id) continue;
      if (BLOCKED_WORDS.has(nodeById.get(edge.other)?.word)) continue;
      const existing = byNeighbor.get(edge.other);
      if (!existing || priority[edge.kind] > priority[existing.kind]) byNeighbor.set(edge.other, edge);
    }
    const ordered = [...byNeighbor.values()]
      .sort((a, b) => {
        const pa = priority[a.kind], pb = priority[b.kind];
        if (pa !== pb) return pb - pa;
        const revDiff = Number(isProjectReviewed(b)) - Number(isProjectReviewed(a));
        if (revDiff) return revDiff;
        const ra = relationRank(a), rb = relationRank(b);
        if (ra !== rb) return ra - rb;
        const freqDiff = (nodeById.get(b.other)?.freq || 0) - (nodeById.get(a.other)?.freq || 0);
        if (Math.abs(freqDiff) > 0.01) return freqDiff;
        return (nodeById.get(a.other)?.word || "").localeCompare(nodeById.get(b.other)?.word || "", "fr");
      });
    const counts = new Map();
    const selected = [];
    for (const edge of ordered) {
      const key = edge.kind === "official" ? edge.relation : edge.kind;
      const relationLimit = edge.kind === "official" ? (FOCUS_LIMITS[edge.relation] || 3) : edge.kind === "form" ? 2 : 3;
      if ((counts.get(key) || 0) >= relationLimit) continue;
      counts.set(key, (counts.get(key) || 0) + 1);
      selected.push(edge);
      if (selected.length >= limit) break;
    }
    return selected;
  }

  function studyConnectionsFor(node, studyState) {
    const id = String(node.id);
    const byNeighbor = new Map();
    const officialByNeighbor = new Map();
    for (const edge of officialAdj.get(id) || []) {
      if (isEdgeSuppressed(id, edge.other, edge.relation)) continue;
      if (BLOCKED_WORDS.has(nodeById.get(edge.other)?.word)) continue;
      if (!officialByNeighbor.has(edge.other)) officialByNeighbor.set(edge.other, []);
      officialByNeighbor.get(edge.other).push({ ...edge, kind: "official" });
    }
    for (const [other, relations] of officialByNeighbor) {
      relations.sort((a, b) => Number(isProjectReviewed(b)) - Number(isProjectReviewed(a)) || relationRank(a) - relationRank(b));
      byNeighbor.set(other, { ...relations[0], relations });
    }
    for (const edge of personalFor(id)) {
      if (!nodeById.has(edge.other) || edge.other === id) continue;
      if (BLOCKED_WORDS.has(nodeById.get(edge.other)?.word)) continue;
      if (!byNeighbor.has(edge.other)) byNeighbor.set(edge.other, edge);
    }

    const pool = [...byNeighbor.values()].sort((a, b) => {
      const pa = a.kind === "official" ? 2 : 1;
      const pb = b.kind === "official" ? 2 : 1;
      if (pa !== pb) return pb - pa;
      const revDiff = Number(isProjectReviewed(b)) - Number(isProjectReviewed(a));
      if (revDiff) return revDiff;
      const ra = relationRank(a), rb = relationRank(b);
      if (ra !== rb) return ra - rb;
      return (nodeById.get(b.other)?.freq || 0) - (nodeById.get(a.other)?.freq || 0);
    });

    if (studyState.type === "review" && !studyState.revealed && !studyState.roaming) {
      if (!studyState.hintShown) return [];
      const antOrContrast = pool.find((e) => e.relation === "ant" || e.relation === "compare" || e.relation === "trap");
      if (antOrContrast) return [antOrContrast];
      const cues = getStudyCues(node);
      const nonFamCue = cues.find((c) => c.category !== "family") || cues[0];
      if (nonFamCue) {
        const hit = byNeighbor.get(String(nonFamCue.other.id));
        if (hit) return [hit];
        return [{ a: id, b: String(nonFamCue.other.id), other: String(nonFamCue.other.id), kind: "official", relation: nonFamCue.relation || "compare" }];
      }
      return pool.slice(0, 1);
    }

    const picked = [];
    const seen = new Set();
    for (const cue of getStudyCues(node).slice(0, 2)) {
      const oid = String(cue.other.id);
      if (seen.has(oid) || oid === id) continue;
      seen.add(oid);
      const hit = byNeighbor.get(oid);
      picked.push(hit || { a: id, b: oid, other: oid, kind: "official", relation: cue.relation || "compare" });
    }

    let anchorCount = 0;
    const masteryScore = (edge) => {
      const m = studyApi?.getRecord?.(nodeById.get(edge.other))?.mastery;
      return m === "known" ? 2 : m === "learning" ? 1 : 0;
    };
    const anchors = pool
      .filter((e) => !seen.has(String(e.other)) && masteryScore(e) > 0)
      .sort((a, b) => masteryScore(b) - masteryScore(a));
    for (const edge of anchors) {
      if (picked.length >= 5 || anchorCount >= 3) break;
      seen.add(String(edge.other));
      picked.push(edge);
      anchorCount += 1;
    }

    for (const edge of pool) {
      if (picked.length >= 5) break;
      if (seen.has(String(edge.other))) continue;
      seen.add(String(edge.other));
      picked.push(edge);
    }
    return picked;
  }

  function mobileBand() {
    const topSafe = 62;
    const panelVisible = !panel.classList.contains("hidden");
    const bottomSafe = !panelVisible
      ? 24
      : sheetMode === "peek"
        ? 72
        : sheetMode === "expanded"
          ? Math.round(height * 0.84)
          : Math.round(height * 0.42) + 12;
    const availH = Math.max(140, height - topSafe - bottomSafe);
    return { topSafe, bottomSafe, availH, centerScreenY: topSafe + availH / 2 };
  }

  function desktopPanelReserve(panelVisible = !panel.classList.contains("hidden")) {
    if (isMobileLayout() || !panelVisible) return 0;
    const measured = panel.getBoundingClientRect().width;
    const panelW = measured || (width <= 900 ? 308 : width <= 1024 ? 340 : 360);
    const rightGap = width <= 1024 ? 16 : 18;
    return panelW + rightGap + 12;
  }

  function focusScaleFor(count) {
    if (isMobileLayout()) return count > 6 ? .86 : .94;
    if (width <= 900) return count > 10 ? .72 : .80;
    if (width <= 1024) return count > 12 ? .78 : .90;
    if (count > 12) return .86;
    return 1.02;
  }

  function focusViewTarget(center, scale, panelVisible = true) {
    if (!isMobileLayout()) {
      const reserve = desktopPanelReserve(panelVisible);
      const openCenterX = (width - reserve) / 2;
      const xShift = reserve ? (width / 2 - openCenterX) / scale : 0;
      return { x: center.x + xShift, y: center.y, scale };
    }
    const topSafe = 62;
    const bottomSafe = !panelVisible
      ? 24
      : sheetMode === "peek"
        ? 72
        : sheetMode === "expanded"
          ? Math.round(height * 0.84)
          : Math.round(height * 0.42) + 12;
    const availH = Math.max(140, height - topSafe - bottomSafe);
    const centerScreenY = topSafe + availH / 2;
    const yShift = (height / 2 - centerScreenY) / scale;
    return { x: center.x, y: center.y + yShift, scale };
  }

  function positionRing(items, center, radiusX, startAngle = -Math.PI / 2, radiusY = radiusX) {
    items.forEach((connection, index) => {
      const angle = startAngle + index / Math.max(1, items.length) * Math.PI * 2;
      const node = nodeById.get(connection.other);
      node.targetX = center.x + Math.cos(angle) * radiusX;
      node.targetY = center.y + Math.sin(angle) * radiusY;
      node._focusAngle = angle;
      node.focusRole = "direct";
      node.focusColor = visualFor(connection).color;
      node.targetAlpha = 1;
      connection.angle = angle;
    });
  }

  function enterFocus(id, options = {}) {
    const node = nodeById.get(String(id));
    if (!node) return;
    void ensureDeferredData();
    hovered = null;
    hoveredGalaxyId = null;
    tooltip.classList.add("hidden");
    $("#legend-body")?.classList.add("hidden");
    $("#legend-toggle")?.setAttribute("aria-expanded", "false");
    if (options.resetTrail) trail = [];
    const previousSelected = selected;
    const center = options.preserveCenter && focusCenter
      ? focusCenter
      : previousSelected && node.focusRole === "direct"
        ? { x: node.drawX, y: node.drawY }
        : { x: node.drawX, y: node.drawY };

    selected = node.id;
    focusCenter = center;
    if (isMobileLayout() && !options.preserveCenter) {
      sheetMode = "half";
      panel.dataset.sheet = "half";
      syncSheetLabels();
    }
    const studyState = studyApi?.getSessionState?.();
    focusConnections = studyState?.active
      ? studyConnectionsFor(node, studyState)
      : connectionsFor(node.id, isMobileLayout() ? 8 : 16);
    const focusScale = focusScaleFor(focusConnections.length);

    for (const item of allNodes) {
      item.targetX = item.homeX; item.targetY = item.homeY;
      item.targetAlpha = .075;
      item.focusRole = "background"; item.focusColor = null;
    }
    node.targetX = center.x; node.targetY = center.y;
    node.targetAlpha = 1; node.focusRole = "center"; node.focusColor = "#2c2e2a";

    const showPanel = options.showPanel !== false;
    if (focusConnections.length <= 10) {
      if (isMobileLayout()) {
        const mobileAvail = showPanel
          ? Math.max(140, height - 62 - (Math.round(height * 0.42) + 12))
          : Math.max(180, height - 120);
        const rx = Math.max(88, Math.min(width * .285, 128));
        const ry = Math.max(80, Math.min(width * .30, (mobileAvail - 34) * .42));
        positionRing(focusConnections, center, rx / focusScale, -Math.PI / 2, ry / focusScale);
      } else {
        const availW = Math.max(320, width - desktopPanelReserve(showPanel));
        const availH = Math.max(320, height - 130);
        const radiusScreen = width <= 900
          ? Math.min(215, availW * .30, availH * .32)
          : Math.min(215, availW * .33, availH * .34);
        positionRing(focusConnections, center, radiusScreen / focusScale);
      }
    } else {
      const availW = Math.max(320, width - desktopPanelReserve(showPanel));
      const availH = Math.max(320, height - 130);
      const outerScreen = Math.min(300, availW * .38, availH * .38);
      const innerScreen = Math.min(178, outerScreen * .6);
      const split = Math.ceil(focusConnections.length / 2);
      positionRing(focusConnections.slice(0, split), center, innerScreen / focusScale);
      positionRing(focusConnections.slice(split), center, outerScreen / focusScale, -Math.PI / 2 + Math.PI / Math.max(1, focusConnections.length - split));
    }

    focusEdges = focusConnections.map((edge, index) => ({
      ...edge, from: node.id, to: edge.other, satellite: false, delay: 100 + index * 86,
    }));

    if (!isMobileLayout() && !studyState?.active && focusConnections.length && focusConnections.length <= 12) {
      const directIds = new Set([node.id, ...focusConnections.map((edge) => edge.other)]);
      const usedSatellites = new Set();
      let satelliteIndex = 0;
      const satDistScreen = width <= 900 ? 58 : width <= 1024 ? 70 : 84;
      for (const parentConnection of focusConnections) {
        if (satelliteIndex >= 16) break;
        const parent = nodeById.get(parentConnection.other);
        const satellites = connectionsFor(parent.id, 8)
          .filter((edge) => !directIds.has(String(edge.other))
            && nodeById.get(String(edge.other))?.focusRole === "background"
            && !usedSatellites.has(String(edge.other)))
          .slice(0, 2);
        satellites.forEach((edge, localIndex) => {
          if (satelliteIndex >= 16) return;
          usedSatellites.add(String(edge.other));
          const satellite = nodeById.get(String(edge.other));
          const branchSpread = satellites.length > 1 ? .68 : 0;
          const angle = parent._focusAngle + (localIndex - (satellites.length - 1) / 2) * branchSpread;
          satellite.targetX = parent.targetX + Math.cos(angle) * satDistScreen / focusScale;
          satellite.targetY = parent.targetY + Math.sin(angle) * satDistScreen / focusScale;
          satellite._focusAngle = angle;
          satellite.targetAlpha = .52;
          satellite.focusRole = "satellite";
          satellite.focusColor = visualFor(edge).color;
          focusEdges.push({ ...edge, from: parent.id, to: edge.other, satellite: true, delay: 540 + satelliteIndex * 34 });
          satelliteIndex += 1;
        });
      }
    }

    if (options.addTrail !== false) {
      if (trail[trail.length - 1] !== node.id) trail.push(node.id);
      if (trail.length > 8) trail = trail.slice(-8);
    }
    focusStarted = performance.now();
    renderTrail();
    if (showPanel) {
      renderPanel(node, options);
      viewport.classList.add("is-focused", "panel-open");
    } else {
      panel.classList.add("hidden");
      viewport.classList.add("is-focused");
      viewport.classList.remove("panel-open");
    }
    $("#map-copy").classList.add("quiet");
    if (studyState?.active) {
      focusBar.classList.add("hidden");
      focusLegend.classList.add("hidden");
    } else {
      focusBar.classList.remove("hidden");
      focusLegend.classList.remove("hidden");
    }
    $("#legend").classList.add("focus-hidden");
    syncResetButton();
    setSearchResultsOpen(false);
    search.blur();
    updateStats();
    if (!node.personal && node.status !== "sample") syncUrlState({ word: node.word, pos: officialBySpelling.get(node.word.toLocaleLowerCase("fr"))?.length > 1 ? node.pos : "" });
    animateView(focusViewTarget(center, focusScale, showPanel), 560);
    studyApi?.onFocusNodeChange?.(node, options);
    requestDraw();
  }

  function visualFor(edge) {
    const relMap = uiMsg?.relNames || RELATION_NAMES;
    const relShort = uiMsg?.relShort || RELATION_NAMES;
    if (edge.relation === "fam" && edge.review === "sourced" && edge.dimension === "derivational_morphology") {
      const pair = orientedPair(edge);
      const toPos = pair ? nodeById.get(pair[1])?.pos : nodeById.get(edge.other)?.pos;
      const insight = familyInsightsByPair.get(pairKey(String(edge.a), String(edge.b)));
      const baseLabel = formatMorphChip(edge.label, edge.subtype, toPos);
      const chip = insight && (insight.alignment === "shifted" || insight.alignment === "opaque") ? `${baseLabel} ⚠` : baseLabel;
      return { ...RELATION_STYLE.fam, alpha: .95, label: chip, arrow: Boolean(pair) };
    }
    if (edge.kind === "lesson") {
      const sampleEdges = uiMsg?.sampleFamily?.edges || familyEdges;
      const hit = sampleEdges.find(([a, b]) => `family-${a}` === edge.a && `family-${b}` === edge.b);
      return { ...RELATION_STYLE.fam, alpha: .95, label: hit ? hit[2] : edge.label };
    }
    if (edge.satellite) return { ...RELATION_STYLE.satellite, alpha: .34, label: "" };
    if (edge.kind === "personal") {
      const cleanLabel = edge.label && (uiLang === "zh" || !hasCjkText(edge.label)) ? edge.label : tr("edgePersonalDefault", "我的联想");
      return { ...RELATION_STYLE.personal, alpha: .88, label: cleanLabel };
    }
    if (edge.kind === "structural") return { ...RELATION_STYLE.fam, dash: [6, 5], alpha: .68, label: tr("edgeStructuralChip", "构词线索 · 待核准") };
    if (edge.kind === "form") return { ...RELATION_STYLE.trap, dash: [3, 5], alpha: .58, label: tr("edgeFormChip", "形音相近 · 候选") };
    const style = RELATION_STYLE[edge.relation] || RELATION_STYLE.syn;
    const mappedLabel = edge.label && relMap[edge.label] ? relMap[edge.label] : null;
    const relationName = relMap[edge.relation] || edge.relation || tr("edgeReviewedFallback", "项目审校");
    const chipLabel = (edge.relation === "fam" && isProjectReviewed(edge))
      ? ((uiLang === "zh" ? edge.label : edge.label_fr) || relationName)
      : (uiLang === "zh" ? (mappedLabel || relationName) : (relShort[edge.relation] || relationName));
    let note = "";
    if (uiLang === "fr") {
      const rawFr = edge.label_fr || (mappedLabel || !edge.label ? "" : edge.label);
      note = rawFr && !hasCjkText(rawFr) ? rawFr : "";
    } else {
      note = mappedLabel || !edge.label ? "" : edge.label;
    }
    const rawExplanation = uiLang === "fr" ? (edge.explanation_fr || "") : (edge.explanation || "");
    const explanation = rawExplanation && (uiLang === "zh" || !hasCjkText(rawExplanation)) ? rawExplanation : "";
    const audited = isProjectReviewed(edge) ? comparisonCardByRelation.get(comparisonKey(edge.a, edge.b, edge.relation)) : null;
    if (audited?.kind === "related") {
      const label = uiLang === "zh" ? "相关" : "Lié";
      return { ...style, alpha: .95, label, fullLabel: lexicalCopy(uiLang).adjacent, note: "", explanation: audited[uiLang] };
    }
    return { ...style, alpha: .95, label: chipLabel, fullLabel: relationName, note, explanation: audited?.[uiLang] || explanation };
  }

  function updateAnimations(now) {
    let active = false;
    if (viewTween) {
      const t = Math.min(1, (now - viewTween.began) / viewTween.duration);
      const eased = 1 - Math.pow(1 - t, 3);
      view.x = viewTween.from.x + (viewTween.to.x - viewTween.from.x) * eased;
      view.y = viewTween.from.y + (viewTween.to.y - viewTween.from.y) * eased;
      view.scale = viewTween.from.scale + (viewTween.to.scale - viewTween.from.scale) * eased;
      if (t >= 1) viewTween = null; else active = true;
    }
    const factor = reducedMotion.matches ? 1 : .13;
    for (const node of allNodes) {
      const dx = node.targetX - node.drawX, dy = node.targetY - node.drawY, da = node.targetAlpha - node.alpha;
      if (Math.abs(dx) > .05 || Math.abs(dy) > .05 || Math.abs(da) > .005) {
        node.drawX += dx * factor; node.drawY += dy * factor; node.alpha += da * factor;
        active = true;
      } else {
        node.drawX = node.targetX; node.drawY = node.targetY; node.alpha = node.targetAlpha;
      }
    }
    if (selected && now - focusStarted < 1100 + focusEdges.length * 45) active = true;
    return active;
  }

  function roundedRect(x, y, w, h, radius) {
    const r = Math.min(radius, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function drawArrow(from, to, color, alpha) {
    const angle = Math.atan2(to.y - from.y, to.x - from.x);
    const tip = { x: to.x - Math.cos(angle) * 18, y: to.y - Math.sin(angle) * 18 };
    ctx.globalAlpha = alpha;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(tip.x, tip.y);
    ctx.lineTo(tip.x - Math.cos(angle - .52) * 7, tip.y - Math.sin(angle - .52) * 7);
    ctx.lineTo(tip.x - Math.cos(angle + .52) * 7, tip.y - Math.sin(angle + .52) * 7);
    ctx.closePath(); ctx.fill();
  }

  function directionTarget(edge) {
    if (!edge.direction || !edge.direction.includes("->")) return edge.to;
    return edge.direction.split("->")[1];
  }

  function drawEdgeChip(text, x, y, color, alpha) {
    if (!text) return;
    const mobile = isMobileLayout();
    const compactTablet = !mobile && width <= 900;
    const fontSize = mobile ? 10 : compactTablet ? 8.5 : 9.5;
    const h = mobile ? 20 : compactTablet ? 17 : 18.5;
    ctx.font = `550 ${fontSize}px ${CANVAS_FONT}`;
    const w = ctx.measureText(text).width + (mobile ? 15 : compactTablet ? 11 : 13);
    ctx.globalAlpha = Math.min(1, alpha * .98);
    roundedRect(x - w / 2, y - h / 2, w, h, h / 2);
    ctx.fillStyle = "#fbfaf7"; ctx.fill();
    ctx.strokeStyle = color; ctx.lineWidth = mobile ? 1.15 : .95; ctx.stroke();
    ctx.fillStyle = color; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.fillText(text, x, y + .5);
    ctx.textAlign = "left"; ctx.textBaseline = "alphabetic";
  }

  function drawFocusEdge(edge, now) {
    const a = nodeById.get(edge.from), b = nodeById.get(edge.to);
    if (!a || !b) return;
    const pa = screen(a), pb = screen(b);
    const raw = reducedMotion.matches ? 1 : Math.max(0, Math.min(1, (now - focusStarted - edge.delay) / 360));
    if (raw <= 0) return;
    const progress = 1 - Math.pow(1 - raw, 3);
    const end = { x: pa.x + (pb.x - pa.x) * progress, y: pa.y + (pb.y - pa.y) * progress };
    const visual = visualFor(edge);
    ctx.globalAlpha = visual.alpha * Math.min(a.alpha, b.alpha);
    ctx.strokeStyle = visual.color;
    ctx.lineWidth = edge.satellite ? .9 : edge.kind === "official" ? 2 : 1.5;
    ctx.setLineDash(visual.dash);
    ctx.beginPath(); ctx.moveTo(pa.x, pa.y); ctx.lineTo(end.x, end.y); ctx.stroke();
    ctx.setLineDash([]);

    if (raw > .86 && visual.arrow && !edge.satellite) {
      const target = directionTarget(edge);
      if (target === edge.to) drawArrow(pa, pb, visual.color, visual.alpha);
      else drawArrow(pb, pa, visual.color, visual.alpha);
    }
    if (raw > .68 && (!edge.satellite || edge.kind === "lesson")) {
      const t = .52;
      const mx = pa.x + (pb.x - pa.x) * t, my = pa.y + (pb.y - pa.y) * t;
      const edgeLen = Math.hypot(pb.x - pa.x, pb.y - pa.y);
      if (edge.relation === "trap" && edge.kind === "official") {
        ctx.globalAlpha = 1; ctx.strokeStyle = "#fbfaf7"; ctx.lineWidth = 5;
        ctx.beginPath(); ctx.moveTo(mx - 4, my - 4); ctx.lineTo(mx + 4, my + 4); ctx.moveTo(mx - 4, my + 4); ctx.lineTo(mx + 4, my - 4); ctx.stroke();
        ctx.strokeStyle = visual.color; ctx.lineWidth = 1.8; ctx.stroke();
      } else if (!isMobileLayout() || edgeLen >= 152) {
        drawEdgeChip(visual.label, mx, my, visual.color, visual.alpha);
      }
    }
  }

  function drawFocusCard(node, point, qMarks) {
    const mobile = isMobileLayout();
    const compactMobile = mobile && height < 620;
    const center = node.focusRole === "center";
    const studyState = studyApi?.getSessionState?.();
    const maskWord = center && studyState?.active && studyState.type === "review"
      && studyState.practiceMode === "cloze" && !studyState.revealed && !studyState.roaming;
    const displayWord = maskWord ? "_____" : node.word;
    const wordFont = `650 ${center ? (compactMobile ? 14.5 : mobile ? 16 : 15) : (compactMobile ? 12.5 : mobile ? 13.5 : 12.5)}px ${CANVAS_FONT}`;
    const posFont = `550 ${compactMobile ? 8.5 : mobile ? 9.5 : 9}px ${CANVAS_FONT}`;
    ctx.font = wordFont;
    const wordWidth = ctx.measureText(displayWord).width;
    ctx.font = posFont;
    const posWidth = ctx.measureText(node.pos).width;
    const leftPad = compactMobile ? 11 : mobile ? 14 : 12;
    const gap = compactMobile ? 5 : mobile ? 6 : 5;
    const rightPad = compactMobile ? 10 : mobile ? 13 : 11;
    const w = wordWidth + gap + posWidth + leftPad + rightPad;
    const h = center ? (compactMobile ? 35 : mobile ? 40 : 36) : (compactMobile ? 30 : mobile ? 35 : 31);
    const x = point.x - w / 2, y = point.y - h / 2;
    ctx.globalAlpha = node.alpha;
    roundedRect(x, y, w, h, h / 2);
    if (center) {
      ctx.fillStyle = node.personal ? RELATION_STYLE.personal.color : "#2c2e2a";
      ctx.fill();
    } else {
      ctx.fillStyle = "rgba(251,250,247,.97)"; ctx.fill();
      ctx.strokeStyle = node.focusColor || "#777871"; ctx.lineWidth = mobile ? 1.45 : 1.2; ctx.stroke();
    }
    ctx.font = wordFont;
    ctx.fillStyle = center ? "#fbfaf7" : "#252622";
    ctx.textBaseline = "middle"; ctx.textAlign = "left";
    ctx.fillText(displayWord, x + leftPad, point.y + .3);
    ctx.font = posFont;
    ctx.fillStyle = center ? "rgba(251,250,247,.7)" : "#74756e";
    ctx.fillText(node.pos, x + leftPad + wordWidth + gap, point.y + .3);
    ctx.textBaseline = "alphabetic";
    if (qMarks) {
      const nid = String(node.id);
      if (qMarks.currentId === nid && !center) {
        ctx.save();
        ctx.globalAlpha = 0.85;
        ctx.strokeStyle = "#1f6b51";
        ctx.lineWidth = 2;
        roundedRect(x - 3, y - 3, w + 6, h + 6, (h + 6) / 2);
        ctx.stroke();
        ctx.restore();
      } else if (qMarks.doneIds?.has(nid)) {
        ctx.save();
        ctx.globalAlpha = 0.9;
        ctx.fillStyle = "#1f6b51";
        ctx.beginPath(); ctx.arc(x + w - 2, y + 2, 4, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
      } else if (qMarks.pendingIds?.has(nid)) {
        ctx.save();
        ctx.globalAlpha = 0.85;
        ctx.fillStyle = "#c07a22";
        ctx.beginPath(); ctx.arc(x + w - 2, y + 2, 3.2, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
      }
    }
    const hitPadding = isCoarsePointer() ? 7 : 3;
    hitBoxes.set(node.id, { x: x - hitPadding, y: y - hitPadding, w: w + hitPadding * 2, h: h + hitPadding * 2 });
  }

  function drawFocusNode(node, qMarks) {
    const p = screen(node);
    if (!visible(p, 50)) return;
    if (node.focusRole === "center" || node.focusRole === "direct") {
      drawFocusCard(node, p, qMarks);
      return;
    }
    if (node.focusRole === "satellite") {
      ctx.globalAlpha = node.alpha;
      ctx.fillStyle = node.focusColor || "#8c8b84";
      ctx.beginPath(); ctx.arc(p.x, p.y, 3.2, 0, Math.PI * 2); ctx.fill();
      ctx.font = `500 9.5px ${CANVAS_FONT}`; ctx.fillStyle = "#686963";
      const labelWidth = ctx.measureText(node.word).width;
      const labelOnLeft = Math.cos(node._focusAngle || 0) < 0;
      ctx.textAlign = labelOnLeft ? "right" : "left";
      ctx.fillText(node.word, p.x + (labelOnLeft ? -6 : 6), p.y - 3);
      const labelX = labelOnLeft ? p.x - labelWidth - 10 : p.x - 7;
      const satPad = isCoarsePointer() ? 6 : 0;
      hitBoxes.set(node.id, { x: labelX - satPad, y: p.y - 9 - satPad, w: labelWidth + 17 + satPad * 2, h: 18 + satPad * 2 });
      ctx.textAlign = "left";
      return;
    }
    const isHovered = node.id === hovered;
    ctx.globalAlpha = isHovered ? .92 : node.alpha;
    ctx.fillStyle = isHovered ? "#343530" : "#85857e";
    ctx.beginPath(); ctx.arc(p.x, p.y, isHovered ? 4.2 : Math.max(.8, nodeRadius(node) * .68), 0, Math.PI * 2); ctx.fill();
    if (isHovered) {
      ctx.globalAlpha = .48; ctx.strokeStyle = "#343530"; ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.arc(p.x, p.y, 7.2, 0, Math.PI * 2); ctx.stroke();
      ctx.globalAlpha = .94; ctx.fillStyle = "#343530"; ctx.font = `600 ${isMobileLayout() ? 12 : 11}px ${CANVAS_FONT}`;
      ctx.fillText(node.word, p.x + 10, p.y - 5);
    }
  }

  function matchesMapFilter(node) {
    if (!node || mapFilter === "all") return true;
    if (node.status === "sample") return false;
    if (mapFilter === "roots") return Boolean(rootGalaxyState?.nodePositions.has(node.id));
    if (mapFilter === "mine") return Boolean(node.personal || studyApi?.isTracked?.(node));
    if (mapFilter === "traced") return Boolean(traceStore?.getTrace(lexemeKey(node)));
    if (mapFilter === "curated") return curatedNodeIds.has(node.id);
    if (mapFilter.startsWith("pattern:")) return Boolean(activePatternRule?.id === mapFilter.slice(8) && activePatternRule.nodeIds.has(node.id));
    if (mapFilter.startsWith("level:")) return node.status !== "support" && node.level === mapFilter.slice(6);
    return true;
  }

  function ensureRootGalaxies() {
    if (rootGalaxyState) return Promise.resolve(rootGalaxyState);
    if (!rootGalaxyPromise) {
      rootGalaxyPromise = import("./learning/root-galaxies.mjs").then(({ buildRootGalaxies }) => {
        rootGalaxyState = buildRootGalaxies(officialNodes);
        return rootGalaxyState;
      }).catch((err) => {
        rootGalaxyPromise = null;
        throw err;
      });
    }
    return rootGalaxyPromise;
  }

  function applyRootGalaxyTargets() {
    const isRoots = mapFilter === "roots" && Boolean(rootGalaxyState);
    for (const node of allNodes) {
      if (isRoots) {
        const pos = rootGalaxyState.nodePositions.get(node.id);
        if (pos) {
          node.targetX = pos.x;
          node.targetY = pos.y;
          node.targetAlpha = 1;
          node.galaxyColor = pos.color;
          node.galaxyId = pos.galaxyId;
        } else {
          node.targetX = node.homeX;
          node.targetY = node.homeY;
          node.targetAlpha = 0;
          node.galaxyColor = null;
          node.galaxyId = null;
        }
      } else {
        node.targetX = node.homeX;
        node.targetY = node.homeY;
        node.targetAlpha = node.status === "sample" ? 0 : node.status === "eligible" || node.personal ? 1 : .44;
        node.galaxyColor = null;
        node.galaxyId = null;
      }
    }
    requestDraw();
  }

  function syncFilterButtons() {
    const mineBtn = $("#map-filter");
    if (mineBtn) mineBtn.setAttribute("aria-pressed", String(mapFilter === "mine"));
    document.querySelectorAll("[data-map-filter]").forEach((btn) => {
      const active = btn.dataset.mapFilter === mapFilter;
      btn.setAttribute("aria-pressed", String(active));
      btn.classList.toggle("is-active", active);
    });
  }

  function computeFilteredView(filter) {
    if (!filter || filter === "all") return homeView;
    if (filter === "roots" && rootGalaxyState?.galaxies?.length) {
      let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
      for (const g of rootGalaxyState.galaxies) {
        minX = Math.min(minX, g.cx - g.radius);
        maxX = Math.max(maxX, g.cx + g.radius);
        minY = Math.min(minY, g.cy - g.radius - 26);
        maxY = Math.max(maxY, g.cy + g.radius);
      }
      const spanX = Math.max(120, maxX - minX);
      const spanY = Math.max(120, maxY - minY);
      const topSafe = isMobileLayout() ? 145 : 95;
      const bottomSafe = isMobileLayout() ? 85 : 65;
      const availW = Math.max(120, width - (isMobileLayout() ? 40 : 100));
      const availH = Math.max(120, height - topSafe - bottomSafe);
      const targetScale = Math.min(2.2, clampScale(Math.min(availW / spanX, availH / spanY)));
      const yShift = (topSafe - bottomSafe) / 2 / targetScale;
      return { x: (minX + maxX) / 2, y: (minY + maxY) / 2 - yShift, scale: targetScale };
    }
    const hits = allNodes.filter((n) => n.status !== "sample" && (filter === "mine" ? matchesMapFilter(n) : (n.status !== "support" && matchesMapFilter(n))));
    if (!hits.length) return homeView;
    const xs = hits.map((n) => n.drawX).sort((a, b) => a - b);
    const ys = hits.map((n) => n.drawY).sort((a, b) => a - b);
    const lo = Math.floor(xs.length * 0.02);
    const hi = Math.min(xs.length - 1, Math.ceil(xs.length * 0.98));
    const minX = xs[lo], maxX = xs[hi];
    const minY = ys[lo], maxY = ys[hi];
    const spanX = Math.max(90, maxX - minX);
    const spanY = Math.max(90, maxY - minY);
    const topSafe = isMobileLayout() ? 145 : 95;
    const bottomSafe = isMobileLayout() ? 85 : 65;
    const availW = Math.max(120, width - (isMobileLayout() ? 40 : 120));
    const availH = Math.max(120, height - topSafe - bottomSafe);
    const targetScale = Math.min(3.4, clampScale(Math.min(availW / spanX, availH / spanY)));
    const yShift = (topSafe - bottomSafe) / 2 / targetScale;
    return {
      x: (minX + maxX) / 2,
      y: (minY + maxY) / 2 - yShift,
      scale: targetScale,
    };
  }

  function setMapFilter(nextFilter, options = {}) {
    const target = nextFilter === "curated" || nextFilter === "roots" ? "all" : (nextFilter || "all");
    mapFilter = (target !== "all" && mapFilter === target && !options.force) ? "all" : target;
    syncFilterButtons();
    syncResetButton();
    applyRootGalaxyTargets();
    if (!selected) updateStats();
    if (options.draw !== false) {
      if (selected) {
        const selectedNode = nodeById.get(selected);
        if (selectedNode && (mapFilter === "all" || matchesMapFilter(selectedNode))) {
          requestDraw();
        } else {
          fitHome();
        }
      } else {
        animateView(mapFilter === "all" ? homeView : computeFilteredView(mapFilter), 420);
      }
    }
  }

  function drawGlobal(now, qMarks) {
    ctx.lineCap = "round";
    galaxyHitBoxes = [];
    const mobile = isMobileLayout();
    const hasFilter = mapFilter !== "all";
    const filterRoots = mapFilter === "roots" && Boolean(rootGalaxyState);
    const filterMine = mapFilter === "mine";
    const filterTraced = mapFilter === "traced";
    const showTraces = Boolean(traceStore?.getSettings?.().showTraces);
    const isMineNode = (node) => Boolean(node.personal || studyApi?.isTracked?.(node));
    // Filter checks can read study/trace state; resolve them once per frame instead of for every edge endpoint.
    const filterHits = hasFilter ? new Set(allNodes.filter(matchesMapFilter).map((node) => node.id)) : null;
    if (filterRoots) {
      for (const g of rootGalaxyState.galaxies) {
        const centerPt = screen({ drawX: g.cx, drawY: g.cy });
        const sr = g.radius * view.scale;
        if (!visible(centerPt, sr + 90)) continue;
        const isHoveredG = hoveredGalaxyId === g.id;
        const isGreek = g.origin === "greek";
        const washRgb = isHoveredG ? "157, 92, 32" : (isGreek ? "46, 110, 101" : "50, 52, 47");
        ctx.save();
        // Whisper-quiet organic cloud wash (no hard circle border, no radar rings)
        const grad = ctx.createRadialGradient(centerPt.x, centerPt.y, sr * 0.04, centerPt.x, centerPt.y, sr * 1.25);
        grad.addColorStop(0, `rgba(${washRgb}, ${isHoveredG ? 0.075 : 0.036})`);
        grad.addColorStop(0.6, `rgba(${washRgb}, ${isHoveredG ? 0.024 : 0.012})`);
        grad.addColorStop(1, `rgba(${washRgb}, 0)`);
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(centerPt.x, centerPt.y, sr * 1.25, 0, Math.PI * 2);
        ctx.fill();

        // Delicate semantic hairlines matching Wordcloud's native #8f9089 edge tone
        ctx.strokeStyle = isHoveredG ? "rgba(157, 92, 32, 0.34)" : "rgba(143, 144, 137, 0.22)";
        ctx.lineWidth = isHoveredG ? 0.85 : 0.62;
        const links = g.links || [];
        for (const [u, v] of links) {
          const a = g.members[u];
          const b = g.members[v];
          if (!a || !b) continue;
          const pa = screen(a);
          const pb = screen(b);
          ctx.beginPath();
          ctx.moveTo(pa.x, pa.y);
          ctx.lineTo(pb.x, pb.y);
          ctx.stroke();
        }
        ctx.restore();
      }
    } else {
      ctx.strokeStyle = "#8f9089";
      ctx.lineWidth = mobile ? .62 : .68;
      const baseAlpha = mobile ? .032 : .045;
      const weightAlpha = mobile ? .026 : .034;
      for (const edge of globalDrawableLinks) {
        const a = edge.a, b = edge.b;
        const aHit = !hasFilter || filterHits.has(a.id);
        const bHit = !hasFilter || filterHits.has(b.id);
        if ((filterMine || filterTraced) && !aHit && !bHit) continue;
        const pa = screen(a), pb = screen(b);
        if (!visible(pa, 30) && !visible(pb, 30)) continue;
        ctx.globalAlpha = hasFilter
          ? ((aHit && bHit) ? (filterTraced ? .24 : .15) : (aHit || bHit ? .04 : .015))
          : (baseAlpha + edge.weight * weightAlpha);
        ctx.beginPath(); ctx.moveTo(pa.x, pa.y); ctx.lineTo(pb.x, pb.y); ctx.stroke();
      }
    }
    for (const edge of personalEdges) {
      const a = nodeById.get(edge.a), b = nodeById.get(edge.b);
      if (!a || !b) continue;
      const pa = screen(a), pb = screen(b);
      ctx.globalAlpha = hasFilter && !filterMine ? .22 : .82;
      ctx.strokeStyle = RELATION_STYLE.personal.color; ctx.lineWidth = 1.2; ctx.setLineDash([3, 4]);
      ctx.beginPath(); ctx.moveTo(pa.x, pa.y); ctx.lineTo(pb.x, pb.y); ctx.stroke(); ctx.setLineDash([]);
    }

    const labels = [];
    const filterDotColor = mapFilter === "curated"
      ? "#9d5c20"
      : mapFilter.startsWith("pattern:")
        ? "#2e6e65"
        : "#5c5f58";
    for (const node of allNodes) {
      const p = screen(node);
      if (!visible(p, 16)) continue;
      const mineFlag = isMineNode(node);
      const hit = !hasFilter || filterHits.has(node.id);
      const rawRadius = nodeRadius(node);
      const radius = filterRoots
        ? Math.max(1.8, Math.min(4.4, rawRadius * .85))
        : hasFilter && !filterMine ? Math.max(1.15, Math.min(3.2, rawRadius * .68)) : rawRadius;
      const studyState = studyApi?.mark(node.id) || (filterMine && studyApi?.isTracked?.(node) ? (studyApi.getRecord(node)?.mastery === "known" ? "known" : "learning") : undefined);
      const trace = (showTraces || filterTraced) ? traceStore?.getTrace(lexemeKey(node)) : null;
      const traceColor = trace?.state === "core" ? "#1f6b51" : (trace?.state === "discovered" ? "#b8864b" : null);
      const drawRadius = trace?.state === "core"
        ? Math.max(radius + 0.8, 3.0)
        : trace?.state === "discovered"
          ? Math.max(radius + 0.3, 2.4)
          : (studyState === "known" ? Math.max(radius, 2.5) : radius);
      ctx.globalAlpha = filterRoots ? node.alpha : hasFilter ? (hit ? .82 : .11) : node.alpha;
      ctx.fillStyle = studyState === "known"
        ? "#2664a8"
        : (traceColor && (!hasFilter || hit)
          ? traceColor
          : (node.personal ? RELATION_STYLE.personal.color : (filterRoots && node.galaxyColor ? node.galaxyColor : (hasFilter && hit ? filterDotColor : "#686963"))));
      ctx.beginPath(); ctx.arc(p.x, p.y, drawRadius, 0, Math.PI * 2); ctx.fill();
      if (trace && trace.revisitCount > 0 && (showTraces || filterTraced) && (!hasFilter || hit)) {
        ctx.globalAlpha = Math.min(1, node.alpha * .92);
        ctx.strokeStyle = "#b96d22";
        ctx.lineWidth = 1.25;
        ctx.beginPath(); ctx.arc(p.x, p.y, drawRadius + 2.6, 0, Math.PI * 2); ctx.stroke();
      }
      if (studyState === "learning" && (!hasFilter || hit)) {
        ctx.globalAlpha = Math.min(1, node.alpha * .92);
        ctx.strokeStyle = "#3477b8";
        ctx.lineWidth = 1.35;
        ctx.beginPath(); ctx.arc(p.x, p.y, radius + 2.4, 0, Math.PI * 2); ctx.stroke();
      }
      if (qMarks && (!hasFilter || hit)) {
        const nid = String(node.id);
        if (qMarks.currentId === nid) {
          ctx.globalAlpha = 0.9;
          ctx.strokeStyle = "#1f6b51";
          ctx.lineWidth = 1.8;
          ctx.beginPath(); ctx.arc(p.x, p.y, radius + 4.2, 0, Math.PI * 2); ctx.stroke();
        } else if (qMarks.doneIds?.has(nid)) {
          ctx.globalAlpha = 0.8;
          ctx.strokeStyle = "#1f6b51";
          ctx.lineWidth = 1.25;
          ctx.beginPath(); ctx.arc(p.x, p.y, radius + 2.8, 0, Math.PI * 2); ctx.stroke();
        } else if (qMarks.pendingIds?.has(nid)) {
          ctx.globalAlpha = 0.55;
          ctx.strokeStyle = "#c07a22";
          ctx.lineWidth = 1.25;
          ctx.beginPath(); ctx.arc(p.x, p.y, radius + 2.6, 0, Math.PI * 2); ctx.stroke();
        }
      }
      const isDefaultLandmark = !hasFilter && view.scale <= 1.18 && globalLandmarkIds.has(node.id);
      const isFilteredLandmark = hasFilter && !filterMine && hit && view.scale <= 3.6 && node.status !== "sample";
      const labelByZoom = filterMine
        ? (mineFlag && node.status !== "sample")
        : hasFilter
          ? (hit && (isFilteredLandmark || (view.scale > 2.4 && node.size > 2.8) || view.scale > 3.6))
          : (isDefaultLandmark || (view.scale > 1.18 && node.size > 4.4) || (view.scale > 2.15 && node.size > 3.1) || view.scale > 4.5);
      if (labelByZoom && !(filterRoots && view.scale < 0.82)) {
        const priority = (filterMine && mineFlag) ? 70 : (isDefaultLandmark || isFilteredLandmark) ? (20 + Math.log10((node.freq || 0) + 1) * 10 + (curatedNodeIds.has(node.id) ? 4 : 0)) : node.size;
        labels.push({ node, p, priority, isLandmark: (isDefaultLandmark || isFilteredLandmark) && !mineFlag });
      }
    }
    labels.sort((a, b) => b.priority - a.priority);
    const occupied = [];
    const landmarkCap = hasFilter ? (isMobileLayout() ? 16 : 28) : (isMobileLayout() ? 11 : 18);
    let landmarkCount = 0;
    for (const item of labels.slice(0, 220)) {
      if (item.isLandmark && landmarkCount >= landmarkCap) continue;
      ctx.font = item.isLandmark
        ? `550 ${isMobileLayout() ? 11 : 11.5}px ${CANVAS_FONT}`
        : `550 ${isMobileLayout() ? 11 : 10.5}px ${CANVAS_FONT}`;
      const textWidth = ctx.measureText(item.node.word).width;
      const x = item.p.x + nodeRadius(item.node) + 5, y = item.p.y - 3;
      const padX = item.isLandmark ? (hasFilter ? (isMobileLayout() ? 14 : 20) : (isMobileLayout() ? 22 : 34)) : 4;
      const padY = item.isLandmark ? (hasFilter ? (isMobileLayout() ? 8 : 12) : (isMobileLayout() ? 14 : 18)) : 0;
      const box = { x: x - padX / 2, y: y - 11 - padY / 2, w: textWidth + padX, h: 15 + padY };
      const collides = occupied.some((other) => box.x < other.x + other.w && box.x + box.w > other.x && box.y < other.y + other.h && box.y + box.h > other.y);
      if (collides) continue;
      occupied.push(box);
      const isHoveredItem = item.node.id === hovered;
      hitBoxes.set(item.node.id, { x: x - 4, y: y - 12, w: textWidth + 8, h: 16 });
      if (item.isLandmark) {
        landmarkCount += 1;
        ctx.save();
        ctx.globalAlpha = isHoveredItem ? .96 : .88;
        ctx.lineWidth = 3.2;
        ctx.strokeStyle = "#f4f2ec";
        ctx.strokeText(item.node.word, x, y);
        ctx.globalAlpha = isHoveredItem ? 1 : .74;
        ctx.fillStyle = isHoveredItem ? "#222320" : "#3f403b";
        ctx.fillText(item.node.word, x, y);
        ctx.restore();
      } else {
        ctx.globalAlpha = isHoveredItem ? 1 : .9;
        ctx.fillStyle = item.node.personal ? "#9a5619" : (isHoveredItem ? "#222320" : "#3a3b36");
        ctx.fillText(item.node.word, x, y);
      }
    }
    if (filterRoots) {
      const compact = view.scale < 0.82;
      const SERIF_FONT = 'Iowan Old Style, Baskerville, "Times New Roman", serif';
      for (const g of rootGalaxyState.galaxies) {
        const centerPt = screen({ drawX: g.cx, drawY: g.cy });
        const sr = g.radius * view.scale;
        // Place typographic region label cleanly above the organic cloud's topmost nodes
        const pt = { x: centerPt.x, y: compact ? centerPt.y - sr * 1.15 - 12 : centerPt.y - sr * 1.22 - 16 };
        if (!visible(pt, 140)) continue;
        const isHoveredG = hoveredGalaxyId === g.id;
        const isGreek = g.origin === "greek";
        const meaning = uiLang === "fr" ? g.meaning_fr : g.meaning_zh;
        const rootText = compact ? g.root.split(" / ")[0] : g.root;
        const meaningText = compact ? meaning.split(/[、,]/)[0].trim() : meaning;
        const subLabel = `${meaningText} · ${g.members.length}`;

        ctx.save();
        ctx.globalAlpha = 1;
        const rootFontSize = compact ? (isMobileLayout() ? 12.5 : 14) : 17;
        const subFontSize = compact ? 9.5 : 10.5;
        ctx.font = `italic 500 ${rootFontSize}px ${SERIF_FONT}`;
        const rootW = ctx.measureText(rootText).width;
        ctx.font = `500 ${subFontSize}px ${CANVAS_FONT}`;
        const subW = ctx.measureText(subLabel).width;
        const boxW = Math.max(rootW, subW) + 14;
        const boxH = rootFontSize + subFontSize + 10;

        ctx.textAlign = "center";
        ctx.textBaseline = "middle";

        const rootY = pt.y - subFontSize * 0.55;
        const subY = pt.y + rootFontSize * 0.6;

        ctx.font = `italic 500 ${rootFontSize}px ${SERIF_FONT}`;
        ctx.lineWidth = 3.8;
        ctx.strokeStyle = "#f7f6f2";
        ctx.strokeText(rootText, pt.x, rootY);
        ctx.fillStyle = isHoveredG ? "#9d5c20" : (isGreek ? "#2e6e65" : "#222320");
        ctx.fillText(rootText, pt.x, rootY);

        ctx.font = `500 ${subFontSize}px ${CANVAS_FONT}`;
        ctx.lineWidth = 3.2;
        ctx.strokeStyle = "#f7f6f2";
        ctx.strokeText(subLabel, pt.x, subY);
        ctx.fillStyle = isHoveredG ? "#222320" : "#5d5d56";
        ctx.fillText(subLabel, pt.x, subY);
        ctx.restore();

        galaxyHitBoxes.push({
          galaxy: g,
          cx: centerPt.x,
          cy: centerPt.y,
          sr,
          x: pt.x - boxW / 2,
          y: pt.y - boxH / 2,
          w: boxW,
          h: boxH,
        });
      }
    }
    if (hovered && !selected) {
      const hNode = nodeById.get(hovered);
      if (hNode) {
        const hp = screen(hNode);
        if (visible(hp, 20)) {
          const hr = hasFilter && !filterMine ? Math.max(1.5, Math.min(3.4, nodeRadius(hNode) * .72)) : nodeRadius(hNode);
          ctx.save();
          ctx.globalAlpha = .42;
          ctx.strokeStyle = hNode.personal ? RELATION_STYLE.personal.color : "#32342f";
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.arc(hp.x, hp.y, hr + 3.4, 0, Math.PI * 2);
          ctx.stroke();
          ctx.globalAlpha = .95;
          ctx.fillStyle = hNode.personal ? RELATION_STYLE.personal.color : "#32342f";
          ctx.beginPath();
          ctx.arc(hp.x, hp.y, Math.max(hr, 2.3), 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
      }
    }
  }

  function drawFocus(now, qMarks) {
    for (const edge of focusEdges) drawFocusEdge(edge, now);
    for (const node of allNodes) {
      if (node.focusRole === "background") drawFocusNode(node, qMarks);
    }
    for (const node of allNodes) {
      if (node.focusRole === "satellite") drawFocusNode(node, qMarks);
    }
    for (const node of allNodes) {
      if (node.focusRole === "direct") drawFocusNode(node, qMarks);
    }
    const center = nodeById.get(selected);
    if (center) drawFocusNode(center, qMarks);

    const studyState = studyApi?.getSessionState?.();
    if (!focusConnections.length && center && !(studyState?.active && studyState.type === "review" && !studyState.revealed)) {
      const p = screen(center);
      ctx.globalAlpha = .76; ctx.fillStyle = "#686963"; ctx.font = `550 11.5px ${CANVAS_FONT}`; ctx.textAlign = "center";
      ctx.fillText(tr("emptyCanvasTitle", "暂无可展示的可信关系"), p.x, p.y + 44);
      ctx.font = `450 10px ${CANVAS_FONT}`; ctx.fillStyle = "#8d8e87";
      ctx.fillText(tr("emptyCanvasSub", "自动近邻仍在清理，不作为正式关系显示"), p.x, p.y + 61);
      ctx.textAlign = "left";
    }

    const rippleAge = now - focusStarted;
    if (rippleAge >= 0 && rippleAge < 720 && center) {
      const p = screen(center), t = rippleAge / 720;
      ctx.globalAlpha = (1 - t) * .28; ctx.strokeStyle = center.personal ? RELATION_STYLE.personal.color : "#3b3d38"; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.arc(p.x, p.y, 15 + t * 44, 0, Math.PI * 2); ctx.stroke();
    }
  }

  function draw(now = performance.now()) {
    framePending = false;
    const active = updateAnimations(now);
    const qMarks = studyApi?.queueMarks?.();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = "#f7f6f2"; ctx.fillRect(0, 0, width, height);
    hitBoxes = new Map();
    if (selected) drawFocus(now, qMarks); else drawGlobal(now, qMarks);
    ctx.globalAlpha = 1; ctx.setLineDash([]);
    if (active) requestDraw();
  }

  function requestDraw() {
    if (framePending) return;
    framePending = true;
    requestAnimationFrame(draw);
  }

  function hitTest(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    const x = clientX - rect.left, y = clientY - rect.top;
    for (const [id, box] of hitBoxes) {
      if (x >= box.x && x <= box.x + box.w && y >= box.y && y <= box.y + box.h) return nodeById.get(id);
    }
    const coarse = isCoarsePointer();
    const mobile = isMobileLayout();
    const hasFilter = !selected && mapFilter !== "all";
    let best = null, bestDistance = selected ? (coarse ? 10 : 5) : (coarse ? 19 : 12);
    const coarseLimit = coarse ? 25 : 13;
    const wx = view.x + (x - width / 2) / view.scale;
    const wy = view.y + (y - height / 2) / view.scale;
    const worldCoarseLimit = coarseLimit / view.scale;
    for (const node of allNodes) {
      if (selected && mobile && node.focusRole === "background") continue;
      if (hasFilter && !matchesMapFilter(node)) continue;
      if (Math.abs(node.drawX - wx) > worldCoarseLimit || Math.abs(node.drawY - wy) > worldCoarseLimit) continue;
      const p = screen(node);
      const hitRadius = selected && node.focusRole === "background" ? Math.max(2, nodeRadius(node) * .68) : nodeRadius(node);
      const distance = Math.hypot(p.x - x, p.y - y) - hitRadius;
      if (distance < bestDistance) { bestDistance = distance; best = node; }
    }
    return best;
  }

  function signals(mask) {
    const list = uiMsg?.signals || SIGNALS;
    return list.filter(([bit]) => mask & bit).map(([, label]) => label).join(" · ");
  }

  function escapeHtml(value) {
    return String(value ?? "").replace(/[&<>'"]/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "'": "&#39;", '"': "&quot;" }[char]));
  }

  function lexicalPreview(node, includeUnaligned = false) {
    const id = String(node.id);
    const learner = learnerSenseByLexeme.get(id);
    const curated = glossOverrides[id];
    if (!learner?.gloss_zh_short && curated?.pending && !node.personal) return null;
    const sharesRawAcrossPOS = includeUnaligned && !node.personal && (officialBySpelling
      .get(node.word.toLocaleLowerCase("fr")) || [])
      .some(other => other.pos !== node.pos && other.gloss && other.gloss === node.gloss);
    return previewMeaning(node, {
      language: uiLang, learner, curated,
      includeUnaligned: includeUnaligned && !sharesRawAcrossPOS,
    });
  }

  function previewGloss(node) { return lexicalPreview(node)?.text || ""; }

  function glossPreview(node) {
    const gloss = previewGloss(node);
    return gloss ? `<span class="relation-gloss">${escapeHtml(gloss)}</span>` : "";
  }

  function relationButton(node, edge) {
    const visual = visualFor(edge);
    const baseLabel = visual.fullLabel || visual.label;
    const caption = visual.note && visual.note !== baseLabel ? `${baseLabel} · ${visual.note}` : baseLabel;
    const explainHtml = visual.explanation ? `<span class="relation-explain">${escapeHtml(visual.explanation)}</span>` : "";
    return `<button class="relation-item ${edge.kind}" style="--relation-color:${visual.color}" data-node="${escapeHtml(node.id)}"><strong>${escapeHtml(node.word)}</strong><em>${escapeHtml(posNames[node.pos] || node.pos)}</em><small>${escapeHtml(caption)}</small>${edge.review === "sourced" ? "" : glossPreview(node)}${explainHtml}</button>`;
  }

  function createLruCache(maxEntries) {
    const map = new Map();
    return {
      has(key) { return map.has(key); },
      get(key) {
        if (!map.has(key)) return undefined;
        const val = map.get(key);
        map.delete(key);
        map.set(key, val);
        return val;
      },
      set(key, val) {
        if (map.has(key)) map.delete(key);
        map.set(key, val);
        while (map.size > maxEntries) {
          map.delete(map.keys().next().value);
        }
        return this;
      },
      delete(key) { return map.delete(key); },
      get size() { return map.size; },
    };
  }

  const senseMask = atob(GRAPH_SENSE_MASK);
  const senseCache = createLruCache(16);
  const metaBuckets = createLruCache(20);

  function formatGender(genre) {
    const g = uiMsg?.gender;
    if (g && g[genre]) return g[genre];
    if (genre === "m") return "阳性 · m.";
    if (genre === "f") return "阴性 · f.";
    if (genre === "e") return "阴阳性同形 · m./f.";
    return "";
  }

  function loadMeta(node) {
    const id = Number(node?.id);
    if (!Number.isSafeInteger(id) || id < 0) return Promise.resolve(null);
    const bucket = id % 64;
    if (!metaBuckets.has(bucket)) {
      metaBuckets.set(bucket, fetch(`learning/meta/${bucket}.json?v=1`)
        .then(response => {
          if (!response.ok) throw new Error("meta unavailable");
          return response.json();
        }).catch(() => {
          metaBuckets.delete(bucket);
          return {};
        }));
    }
    return metaBuckets.get(bucket).then(entries => {
      const row = entries?.[String(id)];
      if (!row) return null;
      return {
        ipa: row[0] || "",
        genre: row[1] || "",
        genderLabel: formatGender(row[1] || ""),
        forms: Array.isArray(row[2]) ? row[2] : [],
      };
    });
  }

  function fetchSensesFor(node) {
    const id = Number(node?.id);
    if (!Number.isSafeInteger(id) || id < 0 || !(senseMask.charCodeAt(Math.floor(id / 8)) & (1 << (id % 8)))) {
      return Promise.resolve([]);
    }
    const file = GRAPH_SENSE_FILES[id % GRAPH_SENSE_BUCKETS];
    if (!senseCache.has(file)) {
      const entry = {};
      entry.request = fetch(file).then(response => {
        if (!response.ok) throw new Error(`sense data: ${response.status}`);
        return response.json();
      }).then(groups => {
        if (!groups || typeof groups !== "object") throw new Error("sense data: invalid payload");
        entry.groups = groups;
        return groups;
      }).catch(error => {
        senseCache.delete(file);
        throw error;
      });
      senseCache.set(file, entry);
    }
    const entry = senseCache.get(file);
    if (entry.groups) return Promise.resolve(entry.groups[id] || []);
    return entry.request.then(groups => groups?.[id] || []);
  }

  let contextsRequest;
  let contexts;
  function getContexts() {
    if (!contextsRequest) {
      contextsRequest = fetch("learning/contexts.json?v=learning-21")
        .then(response => {
          if (!response.ok) throw new Error("contexts unavailable");
          return response.json();
        }).then(data => (contexts = data)).catch(() => {
          contextsRequest = undefined;
          return {};
        });
    }
    return contextsRequest;
  }

  function loadSenses(node, container) {
    if (!container) return;
    const id = Number(node.id);
    if (!Number.isSafeInteger(id) || id < 0 || !(senseMask.charCodeAt(Math.floor(id / 8)) & (1 << (id % 8)))) {
      container.innerHTML = renderSenseGroups(node, []);
      return;
    }
    const file = GRAPH_SENSE_FILES[id % GRAPH_SENSE_BUCKETS];
    const cached = senseCache.get(file);
    function display(groups) {
      if (!container?.isConnected) return;
      container.innerHTML = renderSenseGroups(node, groups);
      bindInlineSpeech(container);
      if (!contexts) getContexts().then(data => {
        if (!container.isConnected) return;
        attachContexts(node, container, data);
      });
      else attachContexts(node, container, contexts);
    }
    getContexts();
    if (cached?.groups) {
      display(cached.groups[id]);
      return;
    }
    container.innerHTML = `<p class="candidate-note" role="status">${escapeHtml(tr("panelSensesLoading", "正在载入法语义项…"))}</p>`;
    fetchSensesFor(node).then(groups => {
      display(groups);
    }).catch(() => {
      if (!container.isConnected) return;
      container.innerHTML = `<p class="candidate-note" role="status">${escapeHtml(tr("panelSensesError", "法语义项暂时无法载入。"))} <button class="quiet-button" type="button">${escapeHtml(tr("panelRetry", "重试"))}</button></p>`;
      container.querySelector("button").addEventListener("click", () => loadSenses(node, container));
    });
  }

  function attachContexts(node, container, data) {
    const records = data[node.id] || [];
    for (const row of records) {
      const slot = [...container.querySelectorAll("[data-context]")].find(el => el.dataset.context === `${row.entry}:${row.sense}`);
      if (!slot) continue;
      const sourceLabel = row.source.filter(([value,type]) => value && ["title","author","date","biblScope","publisher"].includes(type))
        .map(([value]) => value).join(" · ");
      const zhLine = uiLang === "zh"
        ? `<p><strong>${escapeHtml(row.zh)}</strong> · ${escapeHtml(tr("panelContextRewrite", "教学改写（AI 辅助）"))}</p>`
        : "";
      const ctxNote = uiLang === "zh"
        ? row.note
        : (row.note_fr || (row.note && !hasCjkText(row.note) ? row.note : ""));
      const noteLine = ctxNote
        ? `<p class="candidate-note">${escapeHtml(ctxNote)}</p>`
        : "";
      slot.insertAdjacentHTML("beforeend", `<details class="sense-usage context-example">
        <summary lang="fr">${escapeHtml(row.pattern || row.example)}</summary>
        ${zhLine}
        <p lang="fr">${escapeHtml(row.fr)}</p>
        ${noteLine}
        <p lang="fr"><q>${escapeHtml(String(row.example || "").replace(/^[\s•]+|[\s•]+$/g, ""))}</q></p>
        <p class="candidate-note">${escapeHtml(tr("panelContextCorpus", "真实语料摘录"))} · ${escapeHtml(sourceLabel || tr("panelContextSourceFallback", "书目信息见 BEL-RL-fr"))}</p>
        <p class="candidate-note"><a class="sense-source" href="https://doi.org/10.82270/lexical-system-fr/v3.2" target="_blank" rel="noopener noreferrer">RL-fr ${escapeHtml(row.rl)}${row.lex ? " · " + escapeHtml(row.lex) : ""} ↗</a>
        <a class="sense-source" href="https://doi.org/10.82270/examples-ls-fr/v3.2" target="_blank" rel="noopener noreferrer">BEL-RL-fr ${escapeHtml(row.bel)} · CC BY 4.0 ↗</a></p>
      </details>`);
    }
    const details = [...container.querySelectorAll(".context-example")];
    const button = panelContent.querySelector("[data-context-jump]");
    if (!button || !details.length) return;
    button.hidden = false;
    button.textContent = uiMsg?.panelContextBtn ? uiMsg.panelContextBtn(details.length) : `语境 · ${details.length}`;
    button.onclick = () => {
      const first = details[0];
      const outer = first.parentElement.closest("details");
      if (outer) outer.open = true;
      first.open = true;
      first.querySelector("summary").focus({ preventScroll: true });
      first.scrollIntoView({block:"nearest"});
    };
  }

  function usageForSense(node, group, sense) {
    if (node.id !== "7199" || node.word !== "jour" || group.entry !== 1 || sense.number !== "8") return "";
    const sum = uiLang === "fr" ? "Collocations & exemples" : "搭配与例证";
    const note = uiLang === "fr" ? "Emplois associés · aube et crépuscule" : "相关用法 · 黎明与入夜";
    return `<details class="sense-usage">
      <summary>${escapeHtml(sum)}</summary>
      <p lang="fr">Le jour se lève. · Le jour tombe.</p>
      <p class="candidate-note">${escapeHtml(note)}</p>
      <p lang="fr"><q>le jour se levait à peine</q></p>
      <p class="candidate-note"><cite lang="fr">37°2 le matin</cite> · Philippe Djian, 1985, p. 57 · 10879</p>
      <p lang="fr"><q>le jour tombe vite</q></p>
      <p class="candidate-note"><cite lang="fr">Tranquille</cite> · Anne-Marie Garat, 2013, p. 21 · 34030</p>
      <a class="sense-source" href="https://doi.org/10.82270/lexical-system-fr/v3.2" target="_blank" rel="noopener noreferrer">ATILF · RL-fr v3.2 · jour I ↗</a>
      <a class="sense-source" href="https://doi.org/10.82270/examples-ls-fr/v3.2" target="_blank" rel="noopener noreferrer">BEL-RL-fr v3.2 · CC BY 4.0 ↗</a>
    </details>`;
  }

  function speakLabelFor(text) {
    return uiLang === "fr" ? `Écouter : ${text}` : `听发音：${text}`;
  }

  function renderSenseExamples(sense) {
    const examples = Array.isArray(sense.examples) ? sense.examples.filter(Boolean).slice(0, 3) : [];
    if (!examples.length) return "";
    const sum = uiMsg?.panelSenseExamples ? uiMsg.panelSenseExamples(examples.length) : `Wiktionnaire 例句 · ${examples.length}`;
    return `<details class="sense-usage"><summary>${escapeHtml(sum)}</summary>${examples.map((ex) => `<p lang="fr"><q>${escapeHtml(ex)}</q><button class="word-action inline-speak" type="button" data-speak-text="${escapeHtml(ex)}" aria-label="${escapeHtml(speakLabelFor(ex))}">▷</button></p>`).join("")}</details>`;
  }

  const SENSE_ARCHAIC_TAG_RE = /^(?:vieilli|désuet|archaïque|rare|très rare|plus rare|peu usité)(?:\b|\s+ou\s+)/i;
  const SENSE_DOMAIN_TAG_RE = /^(?:droit(?:\s+(?:féodal|canon|romain|civil|pénal|international))?|militaire|histoire militaire|histoire des techniques|religion|théologie|liturgie|histoire|héraldique|féodalité|marine|armement|antiquité|mythologie|chasse|fauconnerie|hippologie|sylviculture|gynécologie|botanique|zoologie|anatomie|minéralogie|géologie|chimie|biochimie|musique|phonation|informatique|télécommunications|logique|christianisme|catholicisme|islam|judaïsme)$/i;

  function senseDisplayRank(sense, group, learner) {
    if (learner && Number(group?.entry) === Number(learner.entry_rank) && String(sense.number) === String(learner.sense_number)) {
      return -1;
    }
    const prefix = String(sense?.definition || "").match(/^\s*(?:\([^)]+\)\s*)+/);
    if (!prefix) return 0;
    let rank = 0;
    const tagGroups = prefix[0].match(/\(([^)]+)\)/g) || [];
    for (const raw of tagGroups) {
      const inner = raw.slice(1, -1);
      for (const part of inner.split(/[,;/]/)) {
        const tag = part.trim();
        if (!tag) continue;
        if (SENSE_ARCHAIC_TAG_RE.test(tag)) return 2;
        if (SENSE_DOMAIN_TAG_RE.test(tag)) rank = Math.max(rank, 1);
      }
    }
    return rank;
  }

  function flattenAndSortSenses(node, groups = []) {
    const learner = learnerSenseByLexeme.get(String(node?.id));
    return groups
      .flatMap((group, groupIndex) => (group.senses || []).map((sense, senseIndex) => ({
        ...sense,
        groupIndex,
        sourceUrl: group.sourceUrl,
        _rank: senseDisplayRank(sense, group, learner),
        _order: groupIndex * 10000 + senseIndex,
      })))
      .sort((a, b) => a._rank - b._rank || a._order - b._order);
  }

  function renderSenseGroups(node, groups = []) {
    const learner = learnerSenseByLexeme.get(String(node.id));
    if (!groups.length) return `<p class="candidate-note">${escapeHtml(tr("panelSensesEmpty", "暂缺法语义项；构词关系不能代替词义解释。"))}</p>`;
    const flattened = flattenAndSortSenses(node, groups);
    const matchTag = tr("panelLearnerMatch", "学习提示对应此义项");
    const renderItems = (items) => items.map((sense) => {
      const matching = learner && Number(groups[sense.groupIndex]?.entry) === Number(learner.entry_rank) && String(sense.number) === String(learner.sense_number);
      return `<li${matching ? ' class="learner-sense-match"' : ''}><span>${groups.length > 1 ? `${sense.groupIndex + 1}.${escapeHtml(sense.number)}` : escapeHtml(sense.number)}</span><div><p>${escapeHtml(sense.definition)}${matching ? `<small>${escapeHtml(matchTag)}</small>` : ''}</p>${usageForSense(node, groups[sense.groupIndex], sense)}${renderSenseExamples(sense)}<div data-context="${escapeHtml(groups[sense.groupIndex].entry)}:${escapeHtml(sense.number)}"></div></div></li>`;
    }).join("");
    const visible = flattened.slice(0, 5);
    const hidden = flattened.slice(5);
    const sourceUrl = groups[0]?.sourceUrl;
    const moreLabel = uiMsg?.panelSensesMore ? uiMsg.panelSensesMore(hidden.length) : `查看其余 ${hidden.length} 个义项`;
    return `<section class="panel-section sense-section">
      <h2>${escapeHtml(tr("panelSensesTitle", "法语义项"))} · ${flattened.length}</h2>
      <ol class="sense-list">${renderItems(visible)}</ol>
      ${hidden.length ? `<details class="sense-more"><summary>${escapeHtml(moreLabel)}</summary><ol class="sense-list continued">${renderItems(hidden)}</ol></details>` : ""}
      ${sourceUrl ? `<a class="sense-source" href="${escapeHtml(sourceUrl)}" target="_blank" rel="noopener noreferrer">${escapeHtml(tr("panelSenseSource", "Wiktionnaire 来源 ↗"))}</a>` : ""}
    </section>`;
  }

  function renderLearnerSense(node, options = {}) {
    const record = learnerSenseByLexeme.get(String(node.id));
    if (!record) return "";
    if (uiLang !== "zh") {
      if (!record.example_fr && !record.usage_note_fr) return "";
      const senseRef = `${record.entry_rank > 1 ? `${record.entry_rank}.` : ""}${escapeHtml(record.sense_number)}`;
      return `<section class="panel-section learner-sense-section" data-panel-block="learner">
        <h2>Note d’usage · sens ${senseRef}</h2>
        ${record.example_fr ? `<p class="learner-example"><span>Exemple en contexte</span><span lang="fr">${escapeHtml(record.example_fr)}<button class="word-action inline-speak" type="button" data-speak-text="${escapeHtml(record.example_fr)}" aria-label="${escapeHtml(speakLabelFor(record.example_fr))}">▷</button></span></p>` : ""}
        ${record.usage_note_fr ? `<p class="word-note">${escapeHtml(record.usage_note_fr)}</p>` : ""}
      </section>`;
    }
    return `<section class="panel-section learner-sense-section" data-panel-block="learner">
      <h2>学习提示 · 对应法语义项 ${record.entry_rank > 1 ? `${record.entry_rank}.` : ''}${escapeHtml(record.sense_number)}${record.content_status === 'reviewed' ? ' · 已审核' : ''}</h2>
      <p class="learner-gloss"><span>中文提示</span>${escapeHtml(record.gloss_zh_short)}</p>
      <p class="learner-example"><span>例句 · ${record.example_source_type === "ai_generated" ? "AI 辅助" : "学习示例"}</span><span lang="fr">${escapeHtml(record.example_fr)}<button class="word-action inline-speak" type="button" data-speak-text="${escapeHtml(record.example_fr)}" aria-label="${escapeHtml(speakLabelFor(record.example_fr))}">▷</button></span><small>${escapeHtml(record.example_zh)}</small></p>
      ${record.usage_note_zh ? `<p class="word-note">${escapeHtml(record.usage_note_zh)}</p>` : ""}
      ${options.omitBoundary ? "" : `<p class="learner-boundary">法语义项保留为来源事实；中文提示与例句是学习辅助。</p>`}
    </section>`;
  }

  let speechApi = null;
  let speechPromise = null;
  function getSpeaker() {
    if (speechApi) return Promise.resolve(speechApi);
    if (!speechPromise) {
      speechPromise = import("./learning/speech.mjs?v=learning-21").then(({ createFrenchSpeaker }) => {
        speechApi = createFrenchSpeaker({ getMessages: () => uiMsg });
        return speechApi;
      });
    }
    return speechPromise;
  }
  function clearPlayingState() {
    document.querySelectorAll(".is-playing").forEach((el) => el.classList.remove("is-playing"));
  }
  const activeSpeech = { stop: () => { clearPlayingState(); speechApi?.stop(); } };
  function speakText(text, button, feedback) {
    clearPlayingState();
    button?.classList.add("is-playing");
    getSpeaker().then((speaker) => speaker.speak(text, button, feedback)).then(() => {
      button?.classList.remove("is-playing");
    }).catch(() => {
      button?.classList.remove("is-playing");
      if (feedback) feedback.textContent = tr("speakLoadErr", "发音模块加载失败，请刷新页面重试。");
    });
  }

  function bindInlineSpeech(root) {
    const feedback = panelContent.querySelector("[data-speech-status]");
    root.querySelectorAll("[data-speak-text]").forEach((btn) => {
      if (btn.dataset.speechBound) return;
      btn.dataset.speechBound = "1";
      btn.addEventListener("click", (event) => {
        event.stopPropagation();
        speakText(btn.dataset.speakText, btn, feedback);
      });
    });
  }

  function bindPronunciation(node) {
    const button = panelContent.querySelector("[data-speak]");
    const feedback = panelContent.querySelector("[data-speech-status]");
    button?.addEventListener("click", () => speakText(node.word, button, feedback));
    bindInlineSpeech(panelContent);
  }

  function bindTargetAutocomplete(inputEl, listEl, onPick) {
    if (!inputEl || !listEl) return;
    const closeList = () => listEl.classList.add("hidden");
    inputEl.addEventListener("input", () => {
      const q = normalizeSearch(inputEl.value.trim());
      if (!q) { closeList(); return; }
      const rank = key => key === q ? 0 : key.startsWith(q) ? 1 : 2;
      const matches = searchIndex
        .filter(({ key }) => key.includes(q))
        .sort((a, b) => rank(a.key) - rank(b.key) || (b.node.freq || 0) - (a.node.freq || 0) || a.node.word.localeCompare(b.node.word, "fr"))
        .slice(0, 7);
      if (!matches.length) { closeList(); return; }
      listEl.innerHTML = matches.map(({ node }) => `<button class="search-result" type="button" data-pick-id="${escapeHtml(node.id)}" role="option"><strong>${escapeHtml(node.word)}</strong><em>${escapeHtml(posNames[node.pos] || node.pos)}</em><small>${escapeHtml(previewGloss(node) || node.level)}</small></button>`).join("");
      listEl.classList.remove("hidden");
    });
    listEl.addEventListener("click", (event) => {
      const btn = event.target.closest("button[data-pick-id]");
      if (!btn) return;
      const picked = nodeById.get(btn.dataset.pickId);
      if (!picked) return;
      inputEl.value = picked.word;
      closeList();
      onPick?.(picked);
    });
    inputEl.addEventListener("blur", () => setTimeout(closeList, 160));
  }

  let lastRenderedNodeId = null;
  let activeFormContext = null;
  let activePassageUsage = null;
  let activeComparisonWith = null;
  function renderComparisonCards(node, preferred) {
    const cards = comparisonCardsByNode.get(node.id);
    if (!cards?.length) return "";
    const copy = lexicalCopy(uiLang);
    const otherId = card => String(String(card.a) === node.id ? card.b : card.a);
    const ordered = [...cards].sort((a, b) =>
      Number(otherId(b) === preferred) - Number(otherId(a) === preferred)
      || (a.priority || 99) - (b.priority || 99)
      || Number(a.kind === "related") - Number(b.kind === "related")
      || Number(!["compare", "trap"].includes(a.relation)) - Number(!["compare", "trap"].includes(b.relation))
      || nodeById.get(otherId(a)).word.localeCompare(nodeById.get(otherId(b)).word, "fr"));
    const render = (card) => {
      const counterpart = nodeById.get(otherId(card));
      const sameWord = counterpart.word === node.word;
      const title = item => `${escapeHtml(item.word)}${sameWord ? ` (${escapeHtml(posNames[item.pos] || item.pos)})` : ""}`;
      const sources = (card.sources || []).filter(([, href]) => href.startsWith("https://"))
        .map(([label, href]) => `<a class="sense-source" href="${escapeHtml(href)}" target="_blank" rel="noopener noreferrer">${escapeHtml(label)} ↗</a>`).join(" · ");
      return `<article class="study-answer" data-comparison-with="${escapeHtml(counterpart.id)}">
        <h3><span lang="fr">${title(node)}</span> / <button class="word-action" type="button" data-compare-with="${escapeHtml(counterpart.id)}" lang="fr">${title(counterpart)}</button></h3>
        ${card.kind === "related" ? `<p class="candidate-note">${escapeHtml(copy.adjacent)}</p>` : ""}
        <p class="relation-explain">${escapeHtml(card[uiLang])}</p>
        <p class="candidate-note">${escapeHtml(copy.examples)}</p>
        <ol class="study-defs">${card.examples.map((example, idx) => `<li lang="fr">${escapeHtml(example)}${uiLang === "zh" && card.examplesZh?.[idx] ? ` <span lang="zh">（${escapeHtml(card.examplesZh[idx])}）</span>` : ""}</li>`).join("")}</ol>
        ${sources ? `<p>${sources}</p>` : ""}
      </article>`;
    };
    const more = uiLang === "zh" ? "查看其余用法" : "Voir les autres emplois";
    return `<section class="panel-section" data-comparisons data-panel-block="sourced"><h2>${escapeHtml(copy.review)} · ${ordered.length}</h2>
      ${render(ordered[0])}${ordered.length > 1 ? `<details class="forms-fold"><summary>${more} · ${ordered.length - 1}</summary>${ordered.slice(1).map(render).join("")}</details>` : ""}
    </section>`;
  }

  function renderCuratedPanelHtml(curated) {
    if (!curated) return "";
    const cLabels = uiMsg?.study?.curated || {};
    const dlLabels = uiMsg?.study?.dailyList || {};
    const isZh = uiLang === "zh";
    const speakAria = tr("speakExampleAria", "朗读例句");
    const sections = [];

    if (Array.isArray(curated.senses) && curated.senses.length) {
      sections.push(`
        <section class="panel-section curated-card">
          <h2>${escapeHtml(cLabels.senses || "常见含义与用法")}</h2>
          <div class="curated-sense-list">
            ${curated.senses.map((s) => `
              <div class="curated-sense-item">
                ${isZh && s.zh ? `<div class="curated-sense-zh">${escapeHtml(s.zh)}</div>` : ""}
                ${s.fr ? `<div class="curated-sense-ex"><span lang="fr">${escapeHtml(s.fr)}</span><button class="word-action inline-speak" type="button" data-speak-text="${escapeHtml(s.fr)}" aria-label="${escapeHtml(speakLabelFor(s.fr))}">▷</button></div>` : ""}
                ${isZh && s.exZh ? `<div class="curated-sense-exzh">${escapeHtml(s.exZh)}</div>` : ""}
              </div>
            `).join("")}
          </div>
        </section>
      `);
    }

    if (Array.isArray(curated.family) && curated.family.length) {
      sections.push(`
        <section class="panel-section curated-card">
          <h2>${escapeHtml(cLabels.family || "同族词及含义")}</h2>
          <div class="relation-list">
            ${curated.family.map((m) => {
              const targetNode = nodeById.get(String(m.id)) || (m.key ? allNodes.find((n) => lexemeKey(n) === m.key) : null);
              const wordLabel = targetNode?.word || (m.key ? m.key.split("|")[0] : "");
              const targetId = targetNode?.id ?? m.id;
              return `<button class="relation-item" type="button" data-curated-jump="${escapeHtml(targetId)}" style="--relation-color:#3477b8"><strong><span lang="fr">${escapeHtml(wordLabel)}</span></strong>${m.level ? `<em>${escapeHtml(m.level)}</em>` : ""}${isZh && m.zh ? `<small>${escapeHtml(m.zh)}</small>` : ""}${m.ex ? `<span class="relation-explain" lang="fr">${escapeHtml(m.ex)}</span>` : ""}</button>`;
            }).join("")}
          </div>
        </section>
      `);
    }

    if (Array.isArray(curated.collocations) && curated.collocations.length) {
      sections.push(`
        <section class="panel-section curated-card">
          <h2>${escapeHtml(cLabels.collocations || "高频固定搭配")}</h2>
          <div class="curated-colloc-list">
            ${curated.collocations.map((c) => `
              <div class="curated-colloc-item">
                <div class="curated-colloc-head">
                  <strong lang="fr">${escapeHtml(c.fr)}</strong>
                  ${isZh && c.zh ? `<span>${escapeHtml(c.zh)}</span>` : ""}
                </div>
                ${c.ex ? `<div class="curated-sense-ex"><span lang="fr">${escapeHtml(c.ex)}</span><button class="word-action inline-speak" type="button" data-speak-text="${escapeHtml(c.ex)}" aria-label="${escapeHtml(speakLabelFor(c.ex))}">▷</button></div>` : ""}
              </div>
            `).join("")}
          </div>
        </section>
      `);
    }

    if (curated.scenario?.dialogue) {
      sections.push(`
        <section class="panel-section curated-card curated-scenario">
          <h2>${escapeHtml(cLabels.scenario || "真实生活场景")}${isZh && curated.scenario.title ? ` · ${escapeHtml(curated.scenario.title)}` : ""}</h2>
          <p class="curated-dialogue" lang="fr">${escapeHtml(curated.scenario.dialogue)}<button class="word-action inline-speak" type="button" data-speak-text="${escapeHtml(curated.scenario.dialogue)}" aria-label="${escapeHtml(speakLabelFor(curated.scenario.dialogue))}">▷</button></p>
        </section>
      `);
    }

    if (curated.pitfall) {
      const wrongText = isZh ? curated.pitfall.wrong : curated.pitfall.wrong.replace(/（[^）]*[\u4e00-\u9fff][^）]*）/g, "").trim();
      const rightText = isZh ? curated.pitfall.right : curated.pitfall.right.replace(/（[^）]*[\u4e00-\u9fff][^）]*）/g, "").trim();
      sections.push(`
        <section class="panel-section curated-card curated-pitfall">
          <h2>${escapeHtml(cLabels.pitfall || "常见错误与正确表达")}</h2>
          ${wrongText ? `<p class="curated-pitfall-wrong" lang="fr">✕ ${escapeHtml(wrongText)}</p>` : ""}
          ${rightText ? `<p class="curated-pitfall-right" lang="fr">✓ ${escapeHtml(rightText)}</p>` : ""}
          ${isZh && curated.pitfall.tip ? `<p class="candidate-note">${escapeHtml(curated.pitfall.tip)}</p>` : ""}
        </section>
      `);
    }

    if (curated.pattern) {
      sections.push(`
        <section class="panel-section curated-card curated-pattern">
          <h2>${escapeHtml(cLabels.pattern || "可靠语言学规律")}</h2>
          ${curated.pattern.badge ? `<span class="curated-pattern-badge" lang="fr">${escapeHtml(curated.pattern.badge)}</span>` : ""}
          ${isZh && curated.pattern.zh ? `<p class="curated-pattern-zh">${escapeHtml(curated.pattern.zh)}</p>` : ""}
          ${isZh && curated.pattern.note ? `<p class="candidate-note">${escapeHtml(curated.pattern.note)}</p>` : ""}
        </section>
      `);
    }

    if (Array.isArray(curated.reencounters) && curated.reencounters.length) {
      const chips = curated.reencounters.map((reKey) => {
        const reItem = curatedByKey.get(reKey);
        const reNode = reItem ? nodeById.get(String(reItem.id)) : allNodes.find((n) => lexemeKey(n) === reKey);
        if (!reNode) return "";
        const isLit = Boolean(traceStore?.getTrace(reKey));
        return `<button class="word-action curated-reencounter-chip${isLit ? " is-lit" : ""}" type="button" data-reencounter-key="${escapeHtml(reKey)}" data-reencounter-id="${escapeHtml(reNode.id)}" lang="fr">${escapeHtml(reNode.word)}${isLit ? " ↺" : ""}</button>`;
      }).filter(Boolean).join("");
      if (chips) {
        sections.push(`
          <section class="panel-section curated-card curated-reencounters">
            <h2>${escapeHtml(cLabels.reencounters || "自然重逢 · 点击重温")}</h2>
            <div class="curated-chip-row">${chips}</div>
          </section>
        `);
      }
    }

    return sections.join("");
  }

  function renderDailyHarvestHtml(harvest) {
    const dl = uiMsg?.study?.dailyList || {};
    const isZh = uiLang === "zh";
    return `
      <section class="panel-section curated-harvest">
        <div class="curated-harvest-eyebrow">${escapeHtml(dl.title || "今日学习")}</div>
        <h1 class="word-title">${escapeHtml(dl.harvestTitle || "今日知识收获")}</h1>
        <div class="curated-harvest-stats">
          <div class="curated-harvest-stat is-core"><strong>${harvest.coreCount}</strong><span>${escapeHtml((dl.harvestCore ? dl.harvestCore(harvest.coreCount) : `点亮核心词 ${harvest.coreCount} 个`).replace(String(harvest.coreCount), "").trim())}</span></div>
          <div class="curated-harvest-stat is-disc"><strong>${harvest.discoveredCount}</strong><span>${escapeHtml((dl.harvestDiscovered ? dl.harvestDiscovered(harvest.discoveredCount) : `顺带发现关联词 ${harvest.discoveredCount} 个`).replace(String(harvest.discoveredCount), "").trim())}</span></div>
        </div>
        ${isZh && harvest.highlights?.length ? `
          <div class="curated-harvest-highlights">
            <h2>${escapeHtml(dl.harvestHighlights || "本组重点提炼")}</h2>
            <ul>${harvest.highlights.map((h) => `<li><strong lang="fr">${escapeHtml(h.word)}</strong>：${escapeHtml(h.text)}</li>`).join("")}</ul>
          </div>
        ` : ""}
        <div class="study-actions curated-harvest-actions">
          <button class="primary-button" type="button" data-harvest-view-map>${escapeHtml(dl.harvestViewMap || "在全图看我的点亮范围")}</button>
        </div>
      </section>
    `;
  }

  function renderPanel(node, options = {}) {
    activeSpeech?.stop();
    const isSameNode = lastRenderedNodeId === node.id;
    if (options.comparisonWith) activeComparisonWith = String(options.comparisonWith);
    else if (!isSameNode) activeComparisonWith = null;
    if (options.form && options.form !== node.word) {
      activeFormContext = { id: node.id, form: options.form, detail: options.detail || "" };
    } else if (!isSameNode) {
      activeFormContext = null;
    }
    if (Object.hasOwn(options, "passageUsage")) activePassageUsage = options.passageUsage;
    else if (!isSameNode || !options.preserveScroll) activePassageUsage = null;
    const passage = activePassageUsage?.key === lexemeKey(node) ? activePassageUsage : null;
    lastRenderedNodeId = node.id;
    if (node.status === "sample") {
      const sf = uiMsg?.sampleFamily;
      const [pos, rule, example, translation] = (sf?.words || familyWords)[node.word];
      const speakBtnHtml = `<button class="word-action" type="button" data-speak aria-label="${escapeHtml(tr("speakBtnAria", "听法语发音"))}">${escapeHtml(tr("speakBtn", "▷ 发音"))}</button>`;
      panelContent.innerHTML = `<h1 class="word-title" lang="fr">${escapeHtml(node.word)}</h1><div class="word-meta">${escapeHtml(pos)}${speakBtnHtml}</div><p class="candidate-note speech-status" data-speech-status role="status"></p><p class="word-gloss">${escapeHtml(rule)}</p><section class="panel-section"><h2>${escapeHtml(sf?.inSentence || "放进句子里")}</h2><p class="family-example" lang="fr">${escapeHtml(example)}</p>${translation ? `<p>${escapeHtml(translation)}</p>` : ""}</section><section class="panel-section"><h2>${escapeHtml(sf?.sameFamily || "同一个词族")}</h2><div class="relation-list">${familyNodes.filter(n => n.id !== node.id).map(n => `<button class="relation-item" data-family="${escapeHtml(n.word)}" style="--relation-color:#3477b8"><strong>${escapeHtml(n.word)}</strong><small>${escapeHtml((sf?.words || familyWords)[n.word][0])}</small></button>`).join("")}</div></section><details class="panel-section"><summary>${escapeHtml(sf?.patternTitle || "发现相同规律")}</summary><p lang="fr">heureux → heureuse → heureusement</p><p>${escapeHtml(sf?.patternDesc || "同样先取形容词阴性形式，再加 -ment。副词的意思还可能延伸为“幸好”。")}</p><p lang="fr">Heureusement, le bus est arrivé.${sf?.patternExTrans ? `<br>${escapeHtml(sf.patternExTrans)}` : ""}</p></details><details class="panel-section"><summary>${escapeHtml(sf?.sourceTitle || "说明与来源")}</summary><p>${escapeHtml(sf?.sourceDesc1 || "阴性变化是同一个词的不同形式；副词和名词是派生词。后缀有适用条件，不能任意套用。")}</p><p>${escapeHtml(sf?.sourceDesc2 || "本词族为教学样例。中文解释为改写，例句为本站编写。构词参照 Wiktionnaire（CC BY-SA）。")}</p>${["lent","lentement","lenteur","heureusement"].map(w=>`<a class="sense-source" target="_blank" rel="noopener noreferrer" href="https://fr.wiktionary.org/wiki/${w}">${w} ↗</a>`).join(" · ")}</details>`;
      bindPronunciation(node);
      panelContent.querySelectorAll("[data-family]").forEach(b=>b.addEventListener("click",()=>enterFocus(`family-${b.dataset.family}`)));
      panel.classList.remove("hidden");
      if (!isSameNode && !options.preserveScroll) panel.scrollTop = 0;
      return;
    }
    const official = (officialAdj.get(node.id) || [])
      .map((edge) => ({ edge: { ...edge, kind: "official" }, node: nodeById.get(edge.other) }))
      .filter((item) => item.node)
      .sort((a, b) => relationRank(a.edge) - relationRank(b.edge)
        || Number(isProjectReviewed(b.edge)) - Number(isProjectReviewed(a.edge))
        || a.node.word.localeCompare(b.node.word, "fr"));
    const sourced = official.filter((item) => !isProjectReviewed(item.edge) && !(item.edge.relation === "fam" && item.edge.dimension === "derivational_morphology"));
    const mine = personalFor(node.id).map((edge) => ({ edge, node: nodeById.get(edge.other) })).filter((item) => item.node);
    const officialIds = new Set(official.map((item) => item.node.id));
    const form = strongFormFor(node.id).filter((edge) => !officialIds.has(edge.other)).map((edge) => ({ edge, node: nodeById.get(edge.other) })).filter((item) => item.node).slice(0, 8);
    const formIds = new Set(form.map((item) => item.node.id));
    const structural = strongStructuralFor(node.id).filter((edge) => !officialIds.has(edge.other)).map((edge) => ({ edge, node: nodeById.get(edge.other) })).filter((item) => item.node).slice(0, 16);
    const nearby = (layoutAdj.get(node.id) || []).filter((edge) => !officialIds.has(edge.other) && !formIds.has(edge.other) && !(edge.mask & 2))
      .sort((a, b) => b.weight - a.weight).slice(0, 5).map((edge) => ({ edge, node: nodeById.get(edge.other) })).filter((item) => item.node);
    const badge = node.personal
      ? tr("badgePersonal", "我的词")
      : node.status === "eligible"
        ? (uiMsg?.badgeEligible ? uiMsg.badgeEligible(node.level) : `${node.level} 主词表`)
        : tr("badgeSupport", "官方关系支撑词");
    const personalNote = getNote(node);
    const formMeta = activeFormContext && activeFormContext.id === node.id ? activeFormContext : null;
    const formNote = formMeta
      ? `<p class="candidate-note">${escapeHtml(tr("panelFromForm", "来自词形检索："))}<strong lang="fr">${escapeHtml(formMeta.form)}</strong>${formMeta.detail ? (uiLang === "zh" ? `（${escapeHtml(describeForm(node, formMeta.detail))}）` : ` (${escapeHtml(describeForm(node, formMeta.detail))})`) : ""}</p>`
      : "";
    const meaning = lexicalPreview(node);
    const rawMeaning = lexicalPreview(node, true);
    const copy = lexicalCopy(uiLang);
    const alternatives = (officialBySpelling.get(node.word.toLocaleLowerCase("fr")) || []).filter(other => other.id !== node.id);
    const speakBtnHtml = `<button class="word-action" type="button" data-speak aria-label="${escapeHtml(tr("speakBtnAria", "听法语发音"))}">${escapeHtml(tr("speakBtn", "▷ 发音"))}</button>`;
    const passageHtml = passage ? `<p class="word-gloss" data-context-usage><span>${escapeHtml(copy.context)}</span>${escapeHtml(passage[uiLang])}</p>` : "";
    const sameSpellingHtml = alternatives.length ? `<div class="reader-candidates"><span>${escapeHtml(copy.also)}</span> ${alternatives.map(other => `<button class="word-action" type="button" data-node="${escapeHtml(other.id)}">${escapeHtml(posNames[other.pos] || other.pos)}</button>`).join("")}</div>` : "";
    const primaryGlossHtml = meaning
      ? `<p class="word-gloss" data-panel-block="gloss"><span>${escapeHtml(copy[meaning.kind === "sense" ? "learner" : meaning.kind] || tr("panelRawGloss", "Note"))}</span>${escapeHtml(meaning.text)}</p>`
      : uiLang === "zh" && !node.personal && !rawMeaning
        ? `<p class="word-gloss" data-panel-block="gloss"><span>${escapeHtml(tr("panelPendingGloss", "中文释义待复核"))}</span>—</p>` : "";
    const rawMeaningHtml = rawMeaning?.kind === "unaligned"
      ? `<details class="forms-fold" data-panel-block="gloss"><summary>${escapeHtml(copy.unaligned)}</summary><p class="candidate-note">${escapeHtml(rawMeaning.text)}</p></details>`
      : "";
    const mobileLegendTypes = [...new Set(focusConnections.map((e) => (e.kind === "personal" ? "personal" : e.relation)).filter((r) => RELATION_STYLE[r] && (r === "personal" || uiMsg?.relShort?.[r] || RELATION_NAMES[r])))];
    const mobileLegendHtml = mobileLegendTypes.length
      ? `<div class="mobile-focus-legend" aria-label="${escapeHtml(tr("focusLegendAria", "关系颜色图例"))}">${mobileLegendTypes.map((r) => {
        const label = r === "personal" ? tr("edgePersonalDefault", "我的关系") : (uiMsg?.relShort?.[r] || RELATION_NAMES[r] || r);
        return `<span><i style="--c:${RELATION_STYLE[r].color}"></i>${escapeHtml(label)}</span>`;
      }).join("")}</div>`
      : "";
    const linkTags = uiMsg?.panelLinkTags || [["近义联想", "近义"], ["反义对比", "反义"], ["易混提醒", "易混"], ["常见搭配", "搭配"]];
    const safeNodeNote = node.note && !node.personal && (uiLang === "zh" || !hasCjkText(node.note)) ? `<p class="word-note" data-panel-block="gloss">${escapeHtml(node.note)}</p>` : "";
    const hasPersonalTools = Boolean(personalNote || mine.length || node.personal);
    const notesAndLinksCount = (personalNote ? 1 : 0) + mine.length;
    const autoCluesCount = form.length + structural.length + nearby.length;
    const moreToolsSummary = uiMsg?.panelMoreToolsFold
      ? uiMsg.panelMoreToolsFold(notesAndLinksCount, autoCluesCount)
      : "记笔记、建连接与自动线索";

    const studyState = studyApi?.getSessionState?.();
    const dailyState = studyApi?.getDailySessionState?.();
    const isStudyPanel = Boolean(studyState?.active && (studyState.targetId === String(node.id) || studyState.roaming));
    const curatedItem = curatedByNodeId.get(String(node.id)) || null;
    const isDailyCuratedPanel = Boolean(dailyState?.active && curatedItem && !isStudyPanel);

    const dictSectionsHtml = `
      ${(isStudyPanel || isDailyCuratedPanel) ? "" : renderLearnerSense(node)}
      <div data-sense-slot data-panel-block="senses"></div>
      ${rawMeaningHtml}
      ${renderComparisonCards(node, activeComparisonWith)}
      ${renderFamily(node)}
      <details class="forms-fold hidden" data-forms-fold data-panel-block="forms">
        <summary data-forms-summary>${escapeHtml(uiMsg?.panelFormsToggle ? uiMsg.panelFormsToggle(0) : "查看常见词形变化")}</summary>
        <div class="forms-chip-row" data-forms-slot></div>
      </details>
      ${sourced.length ? `<section class="panel-section" data-panel-block="sourced"><h2>${escapeHtml(tr("panelSourcedRel", "来源确认关系"))} · ${sourced.length}</h2><p class="candidate-note">${uiLang === "zh" ? "词典关系只对应部分用法，不能套在词的每个中文释义上。" : "La relation de dictionnaire vaut pour certains emplois, pas pour tous les sens du mot."}</p><div class="relation-list">${sourced.map(({ edge, node: other }) => relationButton(other, edge)).join("")}</div></section>` : ""}
      <details class="panel-more-fold" data-panel-more data-panel-block="more"${hasPersonalTools ? " open" : ""}>
        <summary data-panel-more-summary>${escapeHtml(moreToolsSummary)}</summary>
        <section class="panel-section">
          <h2>${escapeHtml(tr("panelNotesTitle", "我的笔记"))}</h2>
          <div class="personal-note-box">
            <textarea id="panel-note-input" rows="2" placeholder="${escapeHtml(tr("panelNotesPlaceholder", "记录记忆法、易混提醒或课堂语境…"))}">${escapeHtml(personalNote)}</textarea>
            <div class="study-actions">
              <button class="word-action" type="button" data-save-note>${escapeHtml(tr("panelSaveNote", "保存笔记"))}</button>
              ${node.personal ? `<button class="word-action" type="button" data-delete-personal>${escapeHtml(tr("panelDeleteWord", "删除我的词"))}</button>` : ""}
              <span class="candidate-note" data-note-status role="status"></span>
            </div>
          </div>
        </section>
        <section class="panel-section">
          <h2>${escapeHtml(tr("panelMyRel", "我的关系"))} · ${mine.length}</h2>
          ${mine.length ? `<div class="relation-list">${mine.map(({ edge, node: other }) => `<div class="relation-row">${relationButton(other, edge)}<button class="relation-remove" type="button" data-remove-personal-edge="${escapeHtml(other.id)}" aria-label="${escapeHtml(uiMsg?.panelLinkRemoveAria ? uiMsg.panelLinkRemoveAria(other.word) : `移除连接 ${other.word}`)}">×</button></div>`).join("")}</div>` : `<p class="candidate-note">${escapeHtml(tr("panelMyRelEmpty", "暂无个人连接，可以把这个词连到另一个你学过的词。"))}</p>`}
          <button class="word-action" type="button" data-toggle-link>${escapeHtml(tr("panelLinkBtn", "+ 连接其他词"))}</button>
          <form class="personal-link-form hidden" data-link-form>
            <div class="target-picker">
              <input type="text" data-link-target autocomplete="off" spellcheck="false" placeholder="${escapeHtml(tr("panelLinkTargetPh", "输入要连接的词，例如 jour"))}">
              <div class="search-results hidden" data-link-results role="listbox"></div>
            </div>
            <div class="relation-tag-chips">
              ${linkTags.map(([val, label]) => `<button class="word-action" type="button" data-link-tag="${escapeHtml(val)}">${escapeHtml(label)}</button>`).join("")}
            </div>
            <input type="text" data-link-reason autocomplete="off" placeholder="${escapeHtml(tr("panelLinkReasonPh", "连接原因（可选，例如：常见搭配 / 易混）"))}">
            <p class="candidate-note" data-link-error></p>
            <div class="study-actions">
              <button class="primary-button" type="submit">${escapeHtml(tr("panelLinkAdd", "添加连接"))}</button>
              <button class="quiet-button" type="button" data-link-cancel>${escapeHtml(tr("addCancel", "取消"))}</button>
            </div>
          </form>
        </section>
        ${form.length ? `<section class="panel-section"><h2>${escapeHtml(tr("panelFormClues", "形音线索 · 自动候选"))}</h2><p class="candidate-note">${escapeHtml(tr("panelFormCluesNote", "只显示同时形似且音近的少量词，虚线不代表已确认的易混关系。"))}</p><div class="relation-list">${form.map(({ edge, node: other }) => relationButton(other, edge)).join("")}</div></section>` : ""}
        ${structural.length ? `<section class="panel-section"><h2>${escapeHtml(tr("panelStructClues", "构词线索 · 待核准"))}</h2><p class="candidate-note">${escapeHtml(tr("panelStructCluesNote", "来自 Lexique 形态结构，只在图中以蓝色虚线显示，不等同于审校后的教学关系。"))}</p><div class="relation-list">${structural.map(({ edge, node: other }) => relationButton(other, edge)).join("")}</div></section>` : ""}
        ${nearby.length ? `<details class="panel-section candidate-details"><summary>${escapeHtml(tr("panelAutoDetails", "查看自动候选"))}</summary><p class="candidate-note">${escapeHtml(tr("panelAutoDetailsNote", "这些词只保留为自动候选，不进入中心发散图，也不影响大词网位置。"))}</p><div class="relation-list">${nearby.map(({ edge, node: other }) => relationButton(other, { ...edge, kind: "structural", relation: "syn", label: signals(edge.mask) })).join("")}</div></details>` : ""}
      </details>
    `;

    if (dailyState?.harvestOpen) {
      const harvest = studyApi.getDailyHarvestData();
      panelContent.innerHTML = renderDailyHarvestHtml(harvest);
    } else if (isDailyCuratedPanel) {
      const dlLabels = uiMsg?.study?.dailyList || {};
      const cLabels = uiMsg?.study?.curated || {};
      const dictFoldLabel = cLabels.dictDeepDive || "词典深究 · 义项、词形、笔记与 FSRS";
      panelContent.innerHTML = `
        <h1 class="word-title" lang="fr">${escapeHtml(node.word)}</h1>
        <div class="word-meta"><span>${escapeHtml(posNames[node.pos] || node.pos)}</span>${node.level ? `<span>${escapeHtml(node.level)}</span>` : ""}<span data-meta-slot></span>${speakBtnHtml}<button class="word-action" type="button" data-context-jump hidden></button></div>
        <p class="candidate-note speech-status" data-speech-status role="status"></p>
        ${formNote}
        ${passageHtml}
        ${sameSpellingHtml}
        ${renderCuratedPanelHtml(curatedItem)}
        <div class="panel-study-actions" data-study-actions data-panel-block="study"></div>
        <details class="panel-dict-fold">
          <summary>${escapeHtml(dictFoldLabel)}</summary>
          ${primaryGlossHtml}
          ${safeNodeNote}
          ${dictSectionsHtml}
        </details>
      `;
    } else if (isStudyPanel) {
      const learner = learnerSenseByLexeme.get(String(node.id));
      const coreGlossText = uiLang === "zh"
        ? (learner?.gloss_zh_short || meaning?.text || "")
        : (meaning?.text || "");
      const studyGlossHtml = coreGlossText
        ? `<p class="word-gloss study-core-gloss" data-panel-block="gloss">${escapeHtml(coreGlossText)}</p>`
        : uiLang === "zh" && !node.personal && !rawMeaning
          ? `<p class="word-gloss study-core-gloss candidate-note" data-panel-block="gloss">${escapeHtml(tr("panelPendingGloss", "中文释义待复核"))}</p>`
          : "";
      const speakAria = tr("speakExampleAria", "朗读例句");
      const usageNote = uiLang === "zh" ? (learner?.usage_note_zh || "") : (learner?.usage_note_fr || "");
      const studyExampleHtml = learner?.example_fr
        ? `<div data-panel-block="learner"><p class="learner-example study-core-example"><span lang="fr">${escapeHtml(learner.example_fr)}<button class="word-action inline-speak" type="button" data-speak-text="${escapeHtml(learner.example_fr)}" aria-label="${escapeHtml(speakAria)}">▷</button></span>${uiLang === "zh" && learner.example_zh ? `<small>${escapeHtml(learner.example_zh)}</small>` : ""}</p>${usageNote ? `<p class="word-note">${escapeHtml(usageNote)}</p>` : ""}</div>`
        : `<div data-study-fallback-ex data-panel-block="learner"></div>`;

      const cues = getStudyCues(node).slice(0, 2);
      const stDict = uiMsg?.study || {};
      const cuesHtml = cues.length ? `<section class="panel-section study-cues-section" data-panel-block="learner"><h2>${escapeHtml(stDict.panelCuesTitle || "词网助记")}</h2><div class="relation-list">${cues.map((cue) => {
        const rec = studyApi?.getRecord?.(cue.other);
        const isLearned = Boolean(rec && (rec.mastery === "known" || rec.mastery === "learning"));
        const learnedBadge = isLearned ? `<span class="study-cue-learned">${escapeHtml(stDict.cueLearned || "✓ 已学过")}</span>` : "";
        let tagLabel = stDict.cueSemantic || "核心关联";
        if (cue.category === "compare") tagLabel = stDict.cueCompare || "易混对比";
        else if (cue.category === "collocation") tagLabel = stDict.cueColloc || "个人联想";
        else if (cue.category === "family") tagLabel = cue.note ? `${stDict.cueFamily || "词族迁移"} · ${cue.note}` : (stDict.cueFamily || "词族迁移");
        else if (cue.relation === "ant") tagLabel = stDict.cueAnt || "反义参照";
        else if (cue.relation === "syn") tagLabel = stDict.cueSyn || "近义关联";
        const color = RELATION_STYLE[cue.relation]?.color || "#3477b8";
        const explainText = cue.category !== "family" && cue.note ? `<span class="relation-explain">${escapeHtml(cue.note)}</span>` : "";
        return `<button class="relation-item" style="--relation-color:${color}" data-node="${escapeHtml(cue.other.id)}"><strong><span lang="fr">${escapeHtml(cue.other.word)}</span> ${learnedBadge}</strong><em>${escapeHtml(posNames[cue.other.pos] || cue.other.pos)}</em><small>${escapeHtml(tagLabel)}</small>${glossPreview(cue.other)}${explainText}</button>`;
      }).join("")}</div></section>` : "";

      const dictFoldLabel = stDict.panelDictFold || "词典深究 · 义项、词形与完整词族";
      panelContent.innerHTML = `
        <h1 class="word-title" lang="fr">${escapeHtml(node.word)}</h1>
        <div class="word-meta"><span>${escapeHtml(posNames[node.pos] || node.pos)}</span><span data-meta-slot></span>${speakBtnHtml}</div>
        <p class="candidate-note speech-status" data-speech-status role="status"></p>
        ${formNote}
        ${passageHtml}
        ${sameSpellingHtml}
        ${studyGlossHtml}
        ${studyExampleHtml}
        ${safeNodeNote}
        ${cuesHtml}
        <details class="panel-dict-fold">
          <summary>${escapeHtml(dictFoldLabel)}</summary>
          ${dictSectionsHtml}
        </details>
      `;
    } else {
      panelContent.innerHTML = `
        <h1 class="word-title" lang="fr">${escapeHtml(node.word)}</h1>
        <div class="word-meta"><span>${escapeHtml(posNames[node.pos] || node.pos)}</span><span>${escapeHtml(badge)}</span><span data-meta-slot></span>${speakBtnHtml}<button class="word-action" type="button" data-context-jump hidden></button></div>
        <p class="candidate-note speech-status" data-speech-status role="status"></p>
        ${formNote}
        ${passageHtml}
        ${sameSpellingHtml}
        ${primaryGlossHtml}
        ${safeNodeNote}
        <div class="panel-study-actions" data-study-actions data-panel-block="study"></div>
        ${mobileLegendHtml}
        ${dictSectionsHtml}
      `;
    }
    panel.classList.remove("hidden");
    if (!isSameNode && !options.preserveScroll) panel.scrollTop = 0;
    bindPronunciation(node);
    bindInlineSpeech(panelContent);
    panelContent.querySelectorAll("[data-curated-jump]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const targetId = btn.dataset.curatedJump;
        if (!targetId) return;
        enterFocus(targetId);
      });
    });
    panelContent.querySelectorAll("[data-reencounter-id]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const reKey = btn.dataset.reencounterKey;
        const targetId = btn.dataset.reencounterId;
        if (reKey) traceStore.markRevisit(reKey, "reencounter");
        if (targetId) enterFocus(targetId);
      });
    });
    panelContent.querySelector("[data-harvest-view-map]")?.addEventListener("click", () => {
      traceStore.updateSettings({ showTraces: true });
      fitHome();
      setMapFilter("traced", { force: true });
    });
    panelContent.querySelector("[data-study-family]")?.addEventListener("click", (event) => {
      const btn = event.currentTarget;
      const memberIds = familyGroups.get(node.id) || [];
      const members = [...new Set([node.id, ...memberIds])].map((id) => nodeById.get(id)).filter(Boolean);
      if (!members.length) return;
      getStudy().then((study) => {
        for (const m of members) study.setQuickFavorite?.(m, true);
        if (btn.isConnected) {
          btn.textContent = tr("familyStudyAllDone", "★ 本族已收");
          btn.classList.add("is-active");
          btn.setAttribute("aria-pressed", "true");
        }
        const stSlot = panelContent.querySelector("[data-study-actions]");
        if (stSlot && stSlot.isConnected && selected === node.id) study.panelActions(node, stSlot);
        const feedback = panelContent.querySelector("[data-speech-status]");
        if (feedback && feedback.isConnected) {
          feedback.textContent = uiMsg?.familyStudyBatchDone ? uiMsg.familyStudyBatchDone(members.length) : `已将本族 ${members.length} 个词加入学习`;
        }
      }).catch(() => {});
    });
    getSpeaker().then((speaker) => speaker.prefetch?.(node.word)).catch(() => {});
    loadSenses(node, panelContent.querySelector("[data-sense-slot]"));
    const fallbackExSlot = panelContent.querySelector("[data-study-fallback-ex]");
    if (fallbackExSlot) {
      fetchSensesFor(node).then((groups) => {
        if (!fallbackExSlot.isConnected) return;
        const flat = flattenAndSortSenses(node, groups);
        const ex = flat.flatMap((s) => s.examples || []).find((txt) => txt && txt.length <= 140);
        if (!ex) return;
        const speakAria = tr("speakExampleAria", "朗读例句");
        fallbackExSlot.innerHTML = `<p class="learner-example study-core-example"><span lang="fr">${escapeHtml(ex)}<button class="word-action inline-speak" type="button" data-speak-text="${escapeHtml(ex)}" aria-label="${escapeHtml(speakAria)}">▷</button></span></p>`;
        bindInlineSpeech(fallbackExSlot);
      }).catch(() => {});
    }
    loadMeta(node).then((meta) => {
      if (selected !== node.id) return;
      const slot = panelContent.querySelector("[data-meta-slot]");
      if (slot && slot.isConnected && meta) {
        slot.textContent = [meta.ipa ? `/${meta.ipa}/` : "", meta.genderLabel].filter(Boolean).join(" · ");
      }
      const formsFold = panelContent.querySelector("[data-forms-fold]");
      const formsSummary = panelContent.querySelector("[data-forms-summary]");
      const formsSlot = panelContent.querySelector("[data-forms-slot]");
      if (formsSlot && formsSlot.isConnected && meta?.forms?.length) {
        const clickTitle = tr("speakClickTitle", "点击听发音");
        if (formsSummary) {
          formsSummary.textContent = uiMsg?.panelFormsToggle ? uiMsg.panelFormsToggle(meta.forms.length) : `查看常见词形变化（${meta.forms.length}）`;
        }
        formsSlot.innerHTML = `<span class="candidate-note">${escapeHtml(tr("panelFormsPrefix", "常见词形："))}</span>${meta.forms.map(([f, t]) => {
          const localizedTag = formatFormTag(t);
          return `<button class="word-action" type="button" lang="fr" data-speak-text="${escapeHtml(f)}" title="${escapeHtml(clickTitle)}">${escapeHtml(f)}${localizedTag ? ` <small>${escapeHtml(localizedTag)}</small>` : ""}</button>`;
        }).join("")}`;
        formsFold?.classList.remove("hidden");
        bindInlineSpeech(formsSlot);
      }
    });
    const studySlot = panelContent.querySelector("[data-study-actions]");
    getStudy().then((study) => {
      if (studySlot && studySlot.isConnected && selected === node.id) study.panelActions(node, studySlot);
    }).catch(() => {});

    const noteInput = panelContent.querySelector("#panel-note-input");
    const noteStatus = panelContent.querySelector("[data-note-status]");
    panelContent.querySelector("[data-save-note]")?.addEventListener("click", () => {
      setNote(node, noteInput.value);
      noteStatus.textContent = noteInput.value.trim() ? tr("panelNoteSaved", "笔记已保存") : tr("panelNoteCleared", "笔记已清除");
    });
    let armedDelete = false;
    panelContent.querySelector("[data-delete-personal]")?.addEventListener("click", (event) => {
      if (!armedDelete) {
        armedDelete = true;
        event.currentTarget.textContent = tr("panelDeleteConfirm", "确认删除此词");
        noteStatus.textContent = tr("panelDeleteHint", "再次点击将删除该自建词及其连接");
        return;
      }
      if (deletePersonalNode(node.id)) fitHome();
    });
    panelContent.querySelectorAll("[data-remove-personal-edge]").forEach((btn) => {
      btn.addEventListener("click", () => {
        if (removePersonalEdge(node.id, btn.dataset.removePersonalEdge)) {
          enterFocus(node.id, { addTrail: false, preserveCenter: true });
        }
      });
    });

    const toggleLink = panelContent.querySelector("[data-toggle-link]");
    const linkForm = panelContent.querySelector("[data-link-form]");
    const linkTarget = panelContent.querySelector("[data-link-target]");
    const linkResults = panelContent.querySelector("[data-link-results]");
    const linkReason = panelContent.querySelector("[data-link-reason]");
    const linkError = panelContent.querySelector("[data-link-error]");
    let pickedTarget = null;
    bindTargetAutocomplete(linkTarget, linkResults, (picked) => { pickedTarget = picked; });
    panelContent.querySelectorAll("[data-link-tag]").forEach((btn) => {
      btn.addEventListener("click", () => {
        linkReason.value = btn.dataset.linkTag;
        linkReason.focus();
      });
    });
    toggleLink?.addEventListener("click", () => {
      linkForm.classList.toggle("hidden");
      if (!linkForm.classList.contains("hidden")) linkTarget.focus();
    });
    panelContent.querySelector("[data-link-cancel]")?.addEventListener("click", () => {
      linkForm.classList.add("hidden");
      linkError.textContent = "";
    });
    linkForm?.addEventListener("submit", (event) => {
      event.preventDefault();
      const rawTarget = linkTarget.value.trim().toLocaleLowerCase("fr");
      const target = (pickedTarget && pickedTarget.word.toLocaleLowerCase("fr") === rawTarget)
        ? pickedTarget
        : allNodes.find((item) => item.word.toLocaleLowerCase("fr") === rawTarget);
      if (!target) { linkError.textContent = tr("panelLinkErrMissing", "没有找到目标词，请从提示列表选择或输入完整词形。"); return; }
      if (target.id === node.id) { linkError.textContent = tr("panelLinkErrSelf", "不能连接到词条自身。"); return; }
      if (!addPersonalEdge(node, target, linkReason.value)) {
        linkError.textContent = tr("panelLinkErrDup", "这两个词之间已有你的个人连接。");
        return;
      }
      enterFocus(node.id, { addTrail: false, preserveCenter: true });
    });

    panelContent.querySelectorAll("[data-node]").forEach((button) => button.addEventListener("click", () => enterFocus(button.dataset.node)));
    panelContent.querySelectorAll("[data-compare-with]").forEach((button) => button.addEventListener("click",
      () => enterFocus(button.dataset.compareWith, { comparisonWith: node.id })));
  }

  function renderTrail() {
    trailEl.innerHTML = trail.map((id, index) => {
      const node = nodeById.get(id);
      return `${index ? '<span class="trail-sep">›</span>' : ""}<button class="trail-chip${id === selected ? " current" : ""}" data-id="${escapeHtml(id)}">${escapeHtml(node?.word || id)}</button>`;
    }).join("");
    trailEl.querySelectorAll("[data-id]").forEach((button) => button.addEventListener("click", () => {
      const index = trail.indexOf(button.dataset.id);
      if (index >= 0) trail = trail.slice(0, index + 1);
      enterFocus(button.dataset.id, { addTrail: false });
    }));
  }

  function updateStats() {
    if (!selected) {
      if (mapFilter !== "all") {
        const count = allNodes.filter((n) => n.status !== "sample" && ((mapFilter === "mine" || mapFilter === "traced") ? matchesMapFilter(n) : (n.status !== "support" && matchesMapFilter(n)))).length;
        if (mapFilter === "roots" && rootGalaxyState) {
          const gCount = rootGalaxyState.galaxies.length;
          $("#stats").textContent = uiMsg?.statsRoots
            ? uiMsg.statsRoots(gCount, count)
            : `Racines · ${gCount} nébuleuses · ${count} mots`;
          return;
        }
        if (mapFilter === "traced") {
          const ts = traceStore?.stats?.() || { total: count, core: 0, discovered: 0 };
          $("#stats").textContent = uiMsg?.statsTraced
            ? uiMsg.statsTraced(count, ts.core, ts.discovered)
            : `${count.toLocaleString("fr-CH")} éclairés · ${ts.core} clés · ${ts.discovered} associés`;
          return;
        }
        if (mapFilter === "mine") {
          $("#stats").textContent = uiMsg?.statsMine ? uiMsg.statsMine(count) : `Ma carte personnelle · ${count} mots`;
          return;
        }
        if (mapFilter.startsWith("pattern:") && activePatternRule) {
          $("#stats").textContent = uiMsg?.patterns?.statsFiltered
            ? uiMsg.patterns.statsFiltered(activePatternRule.label, count)
            : `Règle · ${activePatternRule.label} · ${count.toLocaleString("fr-CH")} mots`;
          return;
        }
        const label = uiMsg?.filterLabels?.[mapFilter] || mapFilter.replace(/^level:/, "");
        $("#stats").textContent = uiMsg?.statsFiltered ? uiMsg.statsFiltered(label, count) : `${label} · ${count.toLocaleString("fr-CH")} mots`;
        return;
      }
      const ts = traceStore?.stats?.() || { total: 0 };
      $("#stats").textContent = uiLang === "zh"
        ? `已点亮 ${ts.total.toLocaleString()} 词 · 共 ${GRAPH_META.eligible_count.toLocaleString()} 词`
        : `${ts.total.toLocaleString("fr-CH")} éclairés · ${GRAPH_META.eligible_count.toLocaleString("fr-CH")} mots`;
      return;
    }
    if (selected.startsWith("family-")) { $("#stats").textContent = tr("statsFamily", "Famille « lent » · Cliquez sur un mot pour suivre ses dérivations"); return; }
    const officialCount = focusConnections
      .filter((edge) => edge.kind === "official")
      .reduce((total, edge) => total + (edge.relations?.length || 1), 0);
    const structuralCount = focusConnections.filter((edge) => edge.kind === "structural").length;
    const formCount = focusConnections.filter((edge) => edge.kind === "form").length;
    if (uiMsg?.statsFocused) {
      const cur = nodeById.get(selected);
      $("#stats").textContent = uiMsg.statsFocused(cur?.word || "", focusConnections.length, officialCount, formCount + structuralCount);
    } else {
      $("#stats").textContent = `${focusConnections.length} mots liés · ${officialCount} relations formelles · ${formCount + structuralCount} pistes auto`;
    }
  }

  function showTooltip(node, event) {
    if (!node || (selected && node.focusRole === "center")) { tooltip.classList.add("hidden"); return; }
    const connection = selected && focusConnections.find(edge => edge.other === node.id);
    const label = connection ? visualFor(connection).label : "";
    const gloss = previewGloss(node);
    const description = selected
      ? [posNames[node.pos] || node.pos, gloss].filter(Boolean).join(" · ")
      : (gloss || posNames[node.pos] || node.pos);
    tooltip.innerHTML = `<strong>${escapeHtml(node.word)}</strong><span>${escapeHtml(description)}</span>${label ? `<span>${escapeHtml(label)}</span>` : ""}`;
    tooltip.style.left = `${Math.min(window.innerWidth - 230, event.clientX + 13)}px`;
    tooltip.style.top = `${Math.min(window.innerHeight - 70, event.clientY + 13)}px`;
    tooltip.classList.remove("hidden");
  }

  function clampScale(scale) {
    return Math.max(homeView.scale * .62, Math.min(7, scale));
  }

  function beginPinch() {
    const points = [...activePointers.values()].slice(0, 2);
    if (points.length < 2) return;
    const centerX = (points[0].x + points[1].x) / 2;
    const centerY = (points[0].y + points[1].y) / 2;
    pinchStart = {
      distance: Math.max(1, Math.hypot(points[1].x - points[0].x, points[1].y - points[0].y)),
      scale: view.scale,
      world: worldAt(centerX, centerY),
    };
    dragging = false;
    moved = true;
    viewTween = null;
  }

  canvas.addEventListener("pointerdown", (event) => {
    activePointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    canvas.setPointerCapture(event.pointerId);
    canvas.classList.add("dragging");
    if (activePointers.size >= 2) {
      beginPinch();
      return;
    }
    dragging = true;
    moved = false;
    dragStart = { clientX: event.clientX, clientY: event.clientY, x: view.x, y: view.y };
  });
  canvas.addEventListener("pointermove", (event) => {
    if (activePointers.has(event.pointerId)) activePointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (pinchStart && activePointers.size >= 2) {
      const points = [...activePointers.values()].slice(0, 2);
      const centerX = (points[0].x + points[1].x) / 2;
      const centerY = (points[0].y + points[1].y) / 2;
      const distance = Math.max(1, Math.hypot(points[1].x - points[0].x, points[1].y - points[0].y));
      const rect = canvas.getBoundingClientRect();
      view.scale = clampScale(pinchStart.scale * distance / pinchStart.distance);
      view.x = pinchStart.world.x - (centerX - rect.left - width / 2) / view.scale;
      view.y = pinchStart.world.y - (centerY - rect.top - height / 2) / view.scale;
      requestDraw();
      return;
    }
    if (dragging) {
      const dx = event.clientX - dragStart.clientX, dy = event.clientY - dragStart.clientY;
      if (Math.hypot(dx, dy) > 3) moved = true;
      view.x = dragStart.x - dx / view.scale; view.y = dragStart.y - dy / view.scale; viewTween = null; requestDraw();
      return;
    }
    const overviewRoots = mapFilter === "roots" && !selected && view.scale < 0.82;
    const hit = overviewRoots ? null : hitTest(event.clientX, event.clientY);
    const next = hit ? hit.id : null;
    let nextGalaxy = null;
    if (!hit && !selected && mapFilter === "roots" && galaxyHitBoxes.length) {
      const rect = canvas.getBoundingClientRect();
      const cx = event.clientX - rect.left;
      const cy = event.clientY - rect.top;
      const gHit = galaxyHitBoxes.find((b) =>
        (cx >= b.x && cx <= b.x + b.w && cy >= b.y && cy <= b.y + b.h) ||
        Math.hypot(cx - b.cx, cy - b.cy) <= b.sr
      );
      if (gHit) nextGalaxy = gHit.galaxy.id;
    }
    if (next !== hovered || nextGalaxy !== hoveredGalaxyId) {
      hovered = next;
      hoveredGalaxyId = nextGalaxy;
      requestDraw();
    }
    canvas.style.cursor = hit || nextGalaxy ? "pointer" : "grab";
    showTooltip(hit, event);
  });
  canvas.addEventListener("pointerup", (event) => {
    const wasPinching = Boolean(pinchStart) || activePointers.size > 1;
    activePointers.delete(event.pointerId);
    if (canvas.hasPointerCapture(event.pointerId)) canvas.releasePointerCapture(event.pointerId);
    if (wasPinching) {
      if (activePointers.size >= 2) {
        beginPinch();
      } else if (activePointers.size === 1) {
        pinchStart = null;
        const [rem] = activePointers.values();
        dragging = true;
        moved = true;
        dragStart = { clientX: rem.x, clientY: rem.y, x: view.x, y: view.y };
      } else {
        pinchStart = null;
        dragging = false;
        moved = true;
        canvas.classList.remove("dragging");
      }
      return;
    }
    if (!dragging) {
      if (!activePointers.size) canvas.classList.remove("dragging");
      return;
    }
    dragging = false; canvas.classList.remove("dragging");
    if (!moved) {
      const overviewRoots = mapFilter === "roots" && !selected && view.scale < 0.82;
      const hit = overviewRoots ? null : hitTest(event.clientX, event.clientY);
      if (!hit && !selected && mapFilter === "roots" && galaxyHitBoxes.length) {
        const rect = canvas.getBoundingClientRect();
        const cx = event.clientX - rect.left;
        const cy = event.clientY - rect.top;
        const gHit = galaxyHitBoxes.find((b) =>
          (cx >= b.x && cx <= b.x + b.w && cy >= b.y && cy <= b.y + b.h) ||
          Math.hypot(cx - b.cx, cy - b.cy) <= b.sr
        );
        if (gHit) {
          const g = gHit.galaxy;
          const targetScale = clampScale(Math.min(3.2, Math.max(1.35, Math.min(width, height) / (g.radius * 3.1))));
          animateView({ x: g.cx, y: g.cy, scale: targetScale }, 420);
          return;
        }
      }
      if (!hit && selected) {
        if (isMobileLayout()) {
          if (!panel.classList.contains("hidden") && sheetMode !== "peek") setSheetMode("peek");
        } else {
          fitHome();
        }
      } else if (hit?.focusRole === "background") enterFocus(hit.id, { resetTrail: true });
      else if (hit) enterFocus(hit.id);
    }
  });
  canvas.addEventListener("pointercancel", (event) => {
    activePointers.delete(event.pointerId);
    if (activePointers.size >= 2) {
      beginPinch();
    } else if (activePointers.size === 1) {
      pinchStart = null;
      const [rem] = activePointers.values();
      dragging = true;
      moved = true;
      dragStart = { clientX: rem.x, clientY: rem.y, x: view.x, y: view.y };
    } else {
      pinchStart = null;
      dragging = false;
      moved = true;
      canvas.classList.remove("dragging");
    }
  });
  canvas.addEventListener("pointerleave", () => { if (!dragging) { hovered = null; hoveredGalaxyId = null; tooltip.classList.add("hidden"); requestDraw(); } });
  canvas.addEventListener("wheel", (event) => {
    event.preventDefault();
    const before = worldAt(event.clientX, event.clientY);
    view.scale = clampScale(view.scale * Math.exp(-event.deltaY * .00125));
    const after = worldAt(event.clientX, event.clientY);
    view.x += before.x - after.x; view.y += before.y - after.y; viewTween = null;
    requestDraw();
  }, { passive: false });

  function openFamily(word = "lent") { enterFocus(`family-${word}`, { resetTrail: true }); }
  $("#family-start").addEventListener("click", () => openFamily());
  document.querySelectorAll("[data-curated-id]").forEach((btn) => {
    btn.addEventListener("click", () => enterFocus(btn.dataset.curatedId, { resetTrail: true, comparisonWith: btn.dataset.comparisonWith }));
  });

  const formBuckets = createLruCache(20);
  let searchRevision = 0;
  let searchPending = false;

  function lookupForms(key) {
    let bucket = 0;
    for (const char of key) bucket = (bucket * 31 + char.codePointAt(0)) % 64;
    if (!formBuckets.has(bucket)) {
      formBuckets.set(bucket, fetch(`learning/forms/${bucket}.json?v=1`).then(response => {
        if (!response.ok) throw new Error("form index unavailable");
        return response.json();
      }).catch(error => {
        formBuckets.delete(bucket);
        throw error;
      }));
    }
    return formBuckets.get(bucket).then(entries => Object.hasOwn(entries,key) ? entries[key] : []);
  }

  function describeForm(node, detail) {
    const fd = uiMsg?.formDesc || { verb: "动词变位", f: "阴性", m: "阳性", p: "复数", s: "单数", fallback: "语法词形" };
    if (node.pos === "VER") return fd.verb;
    return [detail.startsWith("f") ? fd.f : detail.startsWith("m") ? fd.m : "",
      detail.endsWith("p") ? fd.p : detail.endsWith("s") ? fd.s : ""].filter(Boolean).join(" · ") || fd.fallback;
  }

  function doSearch() {
    const revision = ++searchRevision;
    const query = search.value.trim().toLocaleLowerCase("fr");
    const q = normalizeSearch(query);
    searchPending = false;
    searchResults.setAttribute("aria-busy", "false");
    const isCjkQuery = uiLang === "zh" && hasCjkText(query);
    if (!q && !isCjkQuery) { setSearchResultsOpen(false); return; }
    const family = Object.hasOwn(familyWords, query);
    const rank = (key, word) => {
      if (key === q) return word.toLocaleLowerCase("fr") === query ? 0 : 1;
      return key.startsWith(q) ? 2 : 3;
    };
    let direct = [];
    if (isCjkQuery) {
      const zhHits = [];
      for (const node of allNodes) {
        if (node.status === "sample") continue;
        const gloss = lexicalPreview(node, true);
        const g = gloss?.text;
        if (!g || !g.includes(query)) continue;
        const parts = g.split(/[；，;,（）()]/).map((s) => s.trim()).filter(Boolean);
        const zhScore = parts.includes(query) ? 0 : parts.some((p) => p.startsWith(query)) ? 1 : 2;
        zhHits.push({ node, zhScore: zhScore + (gloss.kind === "unaligned" ? 3 : 0) });
      }
      zhHits.sort((a, b) => a.zhScore - b.zhScore || (b.node.freq || 0) - (a.node.freq || 0) || Number(familyGroups.has(b.node.id)) - Number(familyGroups.has(a.node.id)));
      direct = zhHits.slice(0, 12).map(({ node }) => ({ node, key: query }));
    } else {
      direct = searchIndex.filter(({ key }) => key.includes(q))
        .sort((a, b) => rank(a.key, a.node.word) - rank(b.key, b.node.word) || (b.node.freq || 0) - (a.node.freq || 0) || Number(familyGroups.has(b.node.id)) - Number(familyGroups.has(a.node.id)) || a.node.word.localeCompare(b.node.word, "fr"))
        .slice(0, 12);
    }
    const exact = isCjkQuery ? direct : direct.filter(({key}) => key === q);
    function render(forms = [], status = "") {
      const candidates = new Map();
      for (const {node} of exact) candidates.set(node.id, {node});
      const orderedForms = [...forms].sort((a,b) => Number(b[1] === query)-Number(a[1] === query)
        || (nodeById.get(String(b[0]))?.freq || 0) - (nodeById.get(String(a[0]))?.freq || 0));
      for (const [id, form, detail] of orderedForms) {
        const node = nodeById.get(String(id));
        if (node && !candidates.has(node.id)) candidates.set(node.id, {node,form,detail});
      }
      const formOnlyMatch = !isCjkQuery && !exact.length && orderedForms.length > 0 && !direct.length;
      const possible = (candidates.size || direct.length) + Number(family);
      for (const {node} of direct) if (!candidates.has(node.id)) candidates.set(node.id, {node});
      const results = [...candidates.values()].slice(0,12);
      searchResults.dataset.ambiguous = String(possible > 1 || formOnlyMatch);
      searchResults.setAttribute("aria-busy", String(searchPending));
      searchResults.innerHTML = family
        ? `<button class="search-result" data-family-result="${escapeHtml(query)}" role="option"><strong>${escapeHtml(query)}</strong><small>${escapeHtml(tr("searchFamilyHint", "学习 lent 词族 · 词形、例句与构词规律"))}</small></button>`
        : "";
      searchResults.insertAdjacentHTML("beforeend", results.map(({node, form, detail}) => {
        const resultGloss = lexicalPreview(node, isCjkQuery);
        const sub = [
          form ? `${describeForm(node, detail)} · Lexique 4` : "",
          resultGloss?.kind === "unaligned" ? lexicalCopy(uiLang).unaligned : resultGloss?.text || (node.personal ? tr("badgePersonal", "我的词") : (uiMsg?.badgeEligible && node.status === "eligible" ? uiMsg.badgeEligible(node.level) : node.level)),
        ].filter(Boolean).join(" · ");
        return `<button class="search-result" data-node="${escapeHtml(node.id)}" data-form="${escapeHtml(form || "")}" data-detail="${escapeHtml(detail || "")}" role="option"><strong>${escapeHtml(form ? form + " → " + node.word : node.word)}</strong><em>${escapeHtml(posNames[node.pos] || node.pos)}</em><small>${escapeHtml(sub)}</small></button>`;
      }).join(""));
      const formOnlyHint = uiLang === "fr"
        ? "Forme fléchie uniquement (mot-outil ou absent du graphe) ; cliquez sur + en haut pour l’ajouter."
        : "仅匹配到词形/动词变位（未收录为独立词条）；可点击顶部 + 添加";
      if (!status && !results.length && !family && !formOnlyMatch) {
        const addBtnLabel = uiLang === "fr" ? `+ Ajouter « ${query} » à mon réseau` : `+ 添加「${query}」到我的词网`;
        const notFoundSub = tr("searchNotFound", "没有找到；点击添加到我的词网");
        searchResults.insertAdjacentHTML("beforeend", `<button class="search-result search-result-add" type="button" data-add-word="${escapeHtml(query)}" role="option"><strong>${escapeHtml(addBtnLabel)}</strong><small>${escapeHtml(notFoundSub)}</small></button>`);
      } else if (status || (!results.length && !family) || possible > 1 || formOnlyMatch) {
        searchResults.insertAdjacentHTML("beforeend", `<div class="search-result" role="status"><small>${escapeHtml(status || (possible > 1 ? tr("searchAmbiguous", "有多个原形或词性。请选择一项。") : formOnlyMatch ? formOnlyHint : tr("searchNotFound", "没有找到；点击添加到我的词网")))}</small></div>`);
      }
      setSearchResultsOpen(true);
    }
    const eligible = !isCjkQuery && (q === "a" || [...q].length >= 2) && !/\s/.test(q);
    searchPending = eligible;
    render([], eligible && !direct.length ? tr("searchLookingForms", "正在查找词形…") : "");
    if (eligible) lookupForms(q).then(forms => {
      if (revision !== searchRevision) return;
      searchPending = false;
      render(forms);
    }).catch(() => {
      if (revision !== searchRevision) return;
      searchPending = false;
      render([], tr("searchFormsUnavailable", "词形索引暂不可用；可继续搜索原形。"));
    });
  }

  searchResults.addEventListener("click", event => {
    const button = event.target.closest("button");
    if (!button) return;
    searchRevision++;
    searchPending = false;
    setSearchResultsOpen(false);
    if (button.dataset.addWord) {
      const prefillWord = button.dataset.addWord;
      $("#add-dialog")?.classList.remove("hidden");
      const addWordInput = $("#add-word");
      if (addWordInput) addWordInput.value = prefillWord;
      ($("#add-gloss") || addWordInput)?.focus();
    } else if (button.dataset.familyResult) openFamily(button.dataset.familyResult);
    else if (button.dataset.node) {
      const searchedNode = nodeById.get(String(button.dataset.node));
      if (searchedNode) {
        const k = lexemeKey(searchedNode);
        if (k) traceStore.markDiscovered(k, "lookup");
      }
      enterFocus(button.dataset.node, { resetTrail: true, source: "lookup", form: button.dataset.form, detail: button.dataset.detail });
    }
  });
  searchResults.addEventListener("keydown", event => {
    const buttons = [...searchResults.querySelectorAll("button")];
    const index = buttons.indexOf(event.target);
    if (event.key === "Escape") {
      searchRevision++;
      searchPending = false;
      setSearchResultsOpen(false);
      search.focus();
    } else if (index >= 0 && ["ArrowDown","ArrowUp"].includes(event.key)) {
      event.preventDefault();
      if (index === 0 && event.key === "ArrowUp") search.focus();
      else buttons[index + (event.key === "ArrowDown" ? 1 : -1)]?.focus();
    }
  });
  search.addEventListener("input", doSearch);
  search.addEventListener("focus", () => {
    if (search.value.trim() && searchResults.classList.contains("hidden")) doSearch();
  });
  search.addEventListener("keydown", event => {
    if (event.isComposing || searchResults.classList.contains("hidden")) return;
    if (event.key === "Escape") {
      searchRevision++;
      searchPending = false;
      setSearchResultsOpen(false);
    } else if (event.key === "ArrowDown" || (event.key === "Enter" && !searchPending)) {
      event.preventDefault();
      const first = searchResults.querySelector("button");
      if (event.key === "ArrowDown" || searchResults.dataset.ambiguous === "true") first?.focus();
      else first?.click();
    }
  });
  document.addEventListener("pointerdown", (event) => {
    if (!event.target.closest(".searchbox") && !searchResults.classList.contains("hidden")) {
      setSearchResultsOpen(false);
    }
    if (panelDisplayPopover && !panelDisplayPopover.classList.contains("hidden") && !event.target.closest("#panel-display-popover, #panel-display-toggle")) {
      closePanelDisplayPopover();
    }
  });

  function updateStudyBadge(dueCount) {
    const badge = $("#study-badge");
    if (!badge) return;
    if (dueCount > 0) {
      badge.textContent = String(dueCount);
      badge.classList.remove("hidden");
    } else {
      badge.textContent = "";
      badge.classList.add("hidden");
    }
    syncViewportTop();
  }

  function syncStudyBadgeFromStorage() {
    try {
      const raw = JSON.parse(localStorage.getItem("wordcloud.study.v1") || "{}");
      const records = raw.records && typeof raw.records === "object" ? raw.records : {};
      const now = Date.now();
      let dueCount = 0;
      for (const entry of Object.values(records)) {
        if (!entry || (!entry.favorite && entry.mastery !== "learning" && !entry.card)) continue;
        if (!entry.card || new Date(entry.card.due).getTime() <= now) dueCount += 1;
      }
      updateStudyBadge(dueCount);
    } catch (_) {
      updateStudyBadge(0);
    }
  }
  syncStudyBadgeFromStorage();

  function syncDailyListBadgeFromStorage() {
    const badge = $("#daily-list-badge");
    if (!badge) return;
    try {
      const today = new Date().toISOString().slice(0, 10);
      const prefs = JSON.parse(localStorage.getItem("wordcloud.decks.proto.v1") || "{}");
      const limit = [5, 10, 15, 20].includes(Number(prefs.dailyNewLimit)) ? Number(prefs.dailyNewLimit) : (prefs.onboarded ? 10 : 15);
      const batch = JSON.parse(localStorage.getItem("wordcloud.dailyList.v1") || "{}");
      if (batch?.date === today && Array.isArray(batch.keys) && batch.keys.length) {
        const studyRaw = JSON.parse(localStorage.getItem("wordcloud.study.v1") || "{}");
        const records = studyRaw.records && typeof studyRaw.records === "object" ? studyRaw.records : {};
        const done = batch.keys.filter((k) => {
          if (traceStore?.getTrace?.(k)?.state === "core") return true;
          const m = records[k]?.mastery;
          return m === "known" || m === "ignored";
        }).length;
        badge.textContent = `${done}/${batch.keys.length}`;
      } else {
        badge.textContent = `0/${limit}`;
      }
    } catch (_) {
      badge.textContent = "0/15";
    }
  }
  syncDailyListBadgeFromStorage();

  function getStudyCues(node) {
    if (!node) return [];
    const id = String(node.id);
    const cues = [];
    const seen = new Set();
    const cards = comparisonCardsByNode.get(id) || [];
    for (const card of cards) {
      const otherId = String(card.a) === id ? String(card.b) : String(card.a);
      const other = nodeById.get(otherId);
      if (!other || seen.has(otherId)) continue;
      seen.add(otherId);
      const note = uiLang === "fr"
        ? (card.distinction_fr || card.explanation_fr || "")
        : (card.distinction || card.explanation || "");
      cues.push({ category: "compare", relation: card.relation || "compare", other, note });
      if (cues.length >= 2) return cues;
    }
    const official = officialAdj.get(id) || [];
    for (const edge of official) {
      const otherId = String(edge.other);
      const other = nodeById.get(otherId);
      if (!other || seen.has(otherId)) continue;
      if (edge.relation === "compare" || edge.relation === "trap") {
        seen.add(otherId);
        const note = uiLang === "fr" ? (edge.explanation_fr || edge.label_fr || "") : (edge.explanation || edge.label || "");
        cues.push({ category: "compare", relation: edge.relation, other, note });
        if (cues.length >= 2) return cues;
      }
    }
    const mine = personalFor(id);
    for (const edge of mine) {
      const otherId = String(edge.other);
      const other = nodeById.get(otherId);
      if (!other || seen.has(otherId)) continue;
      seen.add(otherId);
      cues.push({ category: "collocation", relation: "personal", other, note: edge.reason || "" });
      if (cues.length >= 2) return cues;
    }
    for (const edge of official) {
      const otherId = String(edge.other);
      const other = nodeById.get(otherId);
      if (!other || seen.has(otherId)) continue;
      if (edge.relation === "fam") {
        const insight = familyInsightsByPair.get(pairKey(String(edge.a), String(edge.b)));
        if (insight && insight.alignment === "opaque") continue;
        seen.add(otherId);
        const note = formatMorph(edge.label, edge.subtype, other.pos);
        cues.push({ category: "family", relation: "fam", other, note });
        if (cues.length >= 2) return cues;
      }
    }
    for (const edge of official) {
      const otherId = String(edge.other);
      const other = nodeById.get(otherId);
      if (!other || seen.has(otherId)) continue;
      if (edge.relation === "ant" || edge.relation === "syn") {
        seen.add(otherId);
        const note = uiLang === "fr" ? (edge.explanation_fr || edge.label_fr || "") : (edge.explanation || edge.label || "");
        cues.push({ category: "semantic", relation: edge.relation, other, note });
        if (cues.length >= 2) return cues;
      }
    }
    return cues;
  }

  function getStudy() {
    if (studyApi) return Promise.resolve(studyApi);
    if (!studyPromise) {
      studyPromise = import("./learning/study.mjs?v=fr-default-1").then(({ setupStudy }) => {
        studyApi = setupStudy({
          nodes: allNodes,
          neighbors: (id) => connectionsFor(String(id), 16).map((edge) => edge.other),
          selected: () => (selected ? nodeById.get(selected) : null),
          go: (id, opts) => { search.value = ""; setSearchResultsOpen(false); enterFocus(id, { resetTrail: true, source: "lookup", ...opts }); },
          setStudyPanelOpen: (open) => {
            if (!selected || !nodeById.has(selected)) return;
            const node = nodeById.get(selected);
            if (open) {
              renderPanel(node, { preserveScroll: true });
              viewport.classList.add("panel-open");
              if (focusCenter) animateView(focusViewTarget(focusCenter, focusScaleFor(focusConnections.length), true), 320);
            } else {
              panel.classList.add("hidden");
              viewport.classList.remove("panel-open");
              activeSpeech?.stop();
              if (focusCenter) animateView(focusViewTarget(focusCenter, focusScaleFor(focusConnections.length), false), 320);
            }
          },
          getStudyCues,
          home: () => fitHome(),
          redraw: () => requestDraw(),
          gloss: (node) => previewGloss(node),
          getUi: () => uiMsg,
          answer: async (node) => {
            const [groups, meta] = await Promise.all([
              fetchSensesFor(node).catch(() => []),
              loadMeta(node).catch(() => null),
            ]);
            const learner = learnerSenseByLexeme.get(String(node.id));
            const definitions = listSourceSenses(groups, learner && { entry: learner.entry_rank, sense: learner.sense_number },
              sense => senseDisplayRank(sense, { entry: sense.entry }, learner));
            const exampleSense = definitions.find(sense => (sense.examples || []).some(ex => ex && ex.length <= 140));
            const fallbackExample = exampleSense?.examples.find(ex => ex && ex.length <= 140) || "";
            // Keep a sourced example beside its specific definition, not the first unrelated definition.
            const aligned = !learner?.example_fr && exampleSense ? [exampleSense, ...definitions.filter(s => s !== exampleSense)] : definitions;
            return {
              gloss: !learner?.example_fr && fallbackExample ? "" : previewGloss(node),
              glossLabel: lexicalCopy(uiLang).learner,
              ipa: meta?.ipa || "",
              gender: meta?.genre || "",
              genderLabel: meta?.genderLabel || "",
              definitions: aligned.map(s => s.definition),
              exampleFr: learner?.example_fr || fallbackExample,
              exampleZh: uiLang === "zh" ? (learner?.example_zh || "") : "",
              exampleSourceKey: learner?.example_fr ? "learner" : fallbackExample ? "wikt" : "",
              note: getNote(node),
            };
          },
          restorePersonal: () => {
            personal = loadPersonal();
            rebuildPersonal();
            studyApi?.syncNodes(allNodes);
            syncMapFilterControl();
            if (selected && nodeById.has(selected)) enterFocus(selected, { addTrail: false, preserveCenter: true });
            else fitHome(false);
          },
          speak: (text, btn, feedbackEl) => speakText(text, btn, feedbackEl),
          getNote,
          getPersonalSummary: () => ({
            nodes: personalNodes,
            notes: Object.entries(personal.notes || {}).map(([key, note]) => {
              const node = allNodes.find((item) => personalKeyFor(item) === key);
              return node ? { node, note } : null;
            }).filter(Boolean),
          }),
          traceStore,
          onDailyNavChange: () => {
            if (selected && nodeById.has(selected)) renderPanel(nodeById.get(selected), { preserveScroll: true });
          },
          onChange: (st) => { updateStudyBadge(st.due); syncMapFilterControl(st.saved); },
        });
        return studyApi;
      }).catch((err) => {
        studyPromise = undefined;
        throw err;
      });
    }
    return studyPromise;
  }

  function syncMapFilterControl(savedCount) {
    const btn = $("#map-filter");
    if (!btn) return;
    const hasPersonalOrStudy = personalNodes.length > 0 || (typeof savedCount === "number" ? savedCount > 0 : Boolean(studyApi?.stats().saved));
    if (hasPersonalOrStudy) {
      btn.classList.remove("hidden");
    } else {
      mapFilter = "all";
      btn.setAttribute("aria-pressed", "false");
      btn.classList.add("hidden");
    }
  }
  syncMapFilterControl(0);

  $("#map-filter")?.addEventListener("click", () => {
    setMapFilter("mine");
  });
  document.querySelectorAll("[data-map-filter]").forEach((btn) => {
    btn.addEventListener("click", () => {
      setMapFilter(btn.dataset.mapFilter);
    });
  });

  function hideLegendPopover() {
    $("#legend-body")?.classList.add("hidden");
    $("#legend-toggle")?.setAttribute("aria-expanded", "false");
  }
  $("#daily-list-open")?.addEventListener("click", () => {
    hideLegendPopover();
    getStudy().then((study) => study.toggleDailyList?.()).catch(() => {});
  });
  $("#study-open").addEventListener("click", () => {
    hideLegendPopover();
    studyApi?.clearReturnContext?.();
    getStudy().then((study) => study.open()).catch(() => {});
  });

  function zoomBy(factor) {
    animateView({ x: view.x, y: view.y, scale: clampScale(view.scale * factor) }, 220);
  }
  $("#zoom-in")?.addEventListener("click", () => zoomBy(1.38));
  $("#zoom-out")?.addEventListener("click", () => zoomBy(1 / 1.38));

  let sheetDrag = null;
  let suppressSheetToggleClick = false;
  const sheetBar = panel.querySelector(".panel-sheet-bar");
  sheetBar?.addEventListener("pointerdown", (event) => {
    if (!isMobileLayout() || event.target.closest("#panel-sheet-peek, #panel-close, #panel-display-toggle")) return;
    sheetDrag = {
      pointerId: event.pointerId,
      startY: event.clientY,
      startHeight: panel.getBoundingClientRect().height,
      moved: false,
    };
  });
  window.addEventListener("pointermove", (event) => {
    if (!sheetDrag || event.pointerId !== sheetDrag.pointerId) return;
    const dy = event.clientY - sheetDrag.startY;
    if (!sheetDrag.moved) {
      if (Math.abs(dy) < 8) return;
      sheetDrag.moved = true;
    }
    panel.style.transition = "none";
    const maxH = Math.max(240, Math.round(window.innerHeight * 0.88));
    const nextH = Math.max(64, Math.min(maxH, Math.round(sheetDrag.startHeight - dy)));
    panel.style.height = `${nextH}px`;
  });
  function finishSheetDrag(event) {
    if (!sheetDrag || event.pointerId !== sheetDrag.pointerId) return;
    const drag = sheetDrag;
    sheetDrag = null;
    panel.style.transition = "";
    const curH = panel.getBoundingClientRect().height;
    panel.style.height = "";
    if (!drag.moved) return;
    suppressSheetToggleClick = true;
    setTimeout(() => { suppressSheetToggleClick = false; }, 120);
    const dy = event.clientY - drag.startY;
    const ratio = curH / Math.max(1, window.innerHeight);
    let nextMode = sheetMode;
    if (ratio >= 0.60) {
      nextMode = "expanded";
    } else if (ratio <= 0.22) {
      nextMode = "peek";
    } else if (dy > 42) {
      nextMode = sheetMode === "expanded" && ratio > 0.34 ? "half" : "peek";
    } else if (dy < -42) {
      nextMode = sheetMode === "peek" && ratio < 0.56 ? "half" : "expanded";
    } else {
      nextMode = "half";
    }
    setSheetMode(nextMode);
  }
  window.addEventListener("pointerup", finishSheetDrag);
  window.addEventListener("pointercancel", finishSheetDrag);

  $("#panel-sheet-toggle")?.addEventListener("click", () => {
    if (suppressSheetToggleClick) { suppressSheetToggleClick = false; return; }
    setSheetMode(sheetMode === "expanded" ? "half" : "expanded");
  });
  $("#panel-sheet-peek")?.addEventListener("click", () => {
    setSheetMode(sheetMode === "peek" ? "half" : "peek");
  });
  $("#panel-close").addEventListener("click", () => {
    closePanelDisplayPopover();
    panel.classList.add("hidden");
    viewport.classList.remove("panel-open");
    activeSpeech?.stop();
    if (selected && focusCenter) animateView(focusViewTarget(focusCenter, focusScaleFor(focusConnections.length), false), 320);
  });
  $("#reset").addEventListener("click", () => { setMapFilter("all", { force: true, draw: false }); fitHome(); });
  $("#brand").addEventListener("click", (event) => { event.preventDefault(); setMapFilter("all", { force: true, draw: false }); fitHome(); });
  $("#focus-back").addEventListener("click", () => fitHome());
  $("#legend-toggle").addEventListener("click", (event) => {
    const body = $("#legend-body"); body.classList.toggle("hidden"); event.currentTarget.setAttribute("aria-expanded", String(!body.classList.contains("hidden")));
  });
  const noticeDialog = $("#notice-dialog");
  $("#notice-open")?.addEventListener("click", () => {
    $("#legend-body").classList.add("hidden");
    $("#legend-toggle").setAttribute("aria-expanded", "false");
    studyApi?.clearReturnContext?.();
    noticeDialog?.showModal();
  });
  $("[data-notice-close]")?.addEventListener("click", () => noticeDialog?.close());
  noticeDialog?.addEventListener("click", (event) => { if (event.target === noticeDialog) noticeDialog.close(); });

  let pickedAddTarget = null;
  bindTargetAutocomplete($("#add-target"), $("#add-target-results"), (picked) => { pickedAddTarget = picked; });

  function closeDialog() {
    const wasOpen = !$("#add-dialog").classList.contains("hidden");
    $("#add-dialog").classList.add("hidden");
    $("#add-error").textContent = "";
    $("#add-target-results")?.classList.add("hidden");
    if (wasOpen) $("#add-open")?.focus();
  }
  $("#add-open").addEventListener("click", () => { hideLegendPopover(); studyApi?.clearReturnContext?.(); pickedAddTarget = null; $("#add-dialog").classList.remove("hidden"); $("#add-word").focus(); });
  $("#add-cancel").addEventListener("click", closeDialog);
  $("#add-close")?.addEventListener("click", closeDialog);
  $("#add-mask").addEventListener("click", closeDialog);
  $("#add-form").addEventListener("submit", (event) => {
    event.preventDefault();
    const word = $("#add-word").value.trim();
    const gloss = $("#add-gloss").value.trim();
    const targetWord = $("#add-target").value.trim().toLocaleLowerCase("fr");
    const relation = $("#add-relation").value.trim();
    const duplicate = allNodes.find((node) => node.word.toLocaleLowerCase("fr") === word.toLocaleLowerCase("fr"));
    if (duplicate) { $("#add-error").textContent = tr("addErrDuplicate", "这个词已经在图里了；你可以直接搜索并打开它。"); return; }
    const target = targetWord
      ? ((pickedAddTarget && pickedAddTarget.word.toLocaleLowerCase("fr") === targetWord)
        ? pickedAddTarget
        : allNodes.find((node) => node.word.toLocaleLowerCase("fr") === targetWord))
      : null;
    if (targetWord && !target) { $("#add-error").textContent = tr("addErrTarget", "没有找到要连接的词，请输入完整词形。"); return; }
    const center = target || { x: view.x, y: view.y };
    const angle = (personal.nodes.length * 2.399963 + .6) % (Math.PI * 2);
    const id = `mine-${Date.now()}`;
    const newNode = { id, word, pos: tr("badgePersonal", "我的词"), gloss, note: relation, x: center.x + Math.cos(angle) * 34, y: center.y + Math.sin(angle) * 34, size: 3.4 };
    personal.nodes.push(newNode);
    if (target) personal.edges.push({ a: id, b: target.id, label: relation || tr("edgePersonalDefault", "我的联想") });
    savePersonal(); rebuildPersonal(); studyApi?.syncNodes(allNodes); syncMapFilterControl(); closeDialog(); event.currentTarget.reset(); enterFocus(id);
  });

  document.addEventListener("keydown", (event) => {
    const tag = document.activeElement?.tagName;
    const typing = tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT";
    if (event.key === "/" && !typing && !document.querySelector("dialog[open]") && $("#add-dialog").classList.contains("hidden")) {
      event.preventDefault();
      search.focus();
      search.select();
    } else if (event.key === "Escape") {
      if (!$("#add-dialog").classList.contains("hidden")) { closeDialog(); return; }
      if (document.querySelector("dialog[open]")) return;
      if (panelDisplayPopover && !panelDisplayPopover.classList.contains("hidden")) { closePanelDisplayPopover(); return; }
      if (!searchResults.classList.contains("hidden")) { setSearchResultsOpen(false); return; }
      if (selected) fitHome();
    }
  });

  function syncVisualViewport() {
    const vv = window.visualViewport;
    const vvHeight = vv ? Math.round(vv.height) : window.innerHeight;
    const bottomInset = vv ? Math.max(0, Math.round(window.innerHeight - (vv.height + vv.offsetTop))) : 0;
    document.documentElement.style.setProperty("--vv-height", `${vvHeight}px`);
    document.documentElement.style.setProperty("--vv-bottom-inset", `${bottomInset}px`);
    const keyboardOpen = Boolean(vv && (window.innerHeight - vv.height > 120));
    document.documentElement.classList.toggle("keyboard-open", keyboardOpen);
    if (keyboardOpen) {
      const active = document.activeElement;
      if (active && /^(INPUT|TEXTAREA)$/.test(active.tagName)) {
        if (isMobileLayout() && panel.contains(active) && sheetMode !== "expanded") {
          setSheetMode("expanded", { animate: false });
        }
        requestAnimationFrame(() => active.scrollIntoView({ block: "nearest" }));
      }
    }
  }
  document.addEventListener("focusin", (event) => {
    const target = event.target;
    if (!target || !/^(INPUT|TEXTAREA)$/.test(target.tagName)) return;
    if (isMobileLayout() && panel.contains(target) && sheetMode !== "expanded") {
      setSheetMode("expanded", { animate: false });
    }
    if (document.documentElement.classList.contains("keyboard-open")) {
      requestAnimationFrame(() => target.scrollIntoView({ block: "nearest" }));
    }
  });
  window.visualViewport?.addEventListener("resize", syncVisualViewport);
  window.visualViewport?.addEventListener("scroll", syncVisualViewport);
  window.addEventListener("resize", () => { resize(); syncVisualViewport(); });
  resize();
  syncVisualViewport();

  let deferredDataPromise = null;
  function ensureDeferredData() {
    if (!deferredDataPromise) {
      deferredDataPromise = Promise.allSettled([
        loadGraphDetails().then(loadCoreRelations),
        loadGlossOverrides(),
        loadCuratedPrototype(),
        loadLearnerSenseContent(),
      ]);
    }
    return deferredDataPromise;
  }
  const scheduleDeferredData = () => {
    if (typeof window.requestIdleCallback === "function") {
      window.requestIdleCallback(() => { void ensureDeferredData(); }, {timeout: 1200});
    } else {
      window.setTimeout(() => { void ensureDeferredData(); }, 0);
    }
  };
  window.requestAnimationFrame(scheduleDeferredData);
  window.addEventListener("pointerdown", () => { void ensureDeferredData(); }, {capture: true, once: true});
  window.addEventListener("keydown", () => { void ensureDeferredData(); }, {capture: true, once: true});

  if ("serviceWorker" in navigator && (location.protocol === "https:" || location.hostname === "localhost" || location.hostname === "127.0.0.1")) {
    const registerSw = () => {
      navigator.serviceWorker.register("./sw.js").catch(() => {});
    };
    if (document.readyState === "complete") registerSw();
    else window.addEventListener("load", registerSw);
  }
  })();
})();
