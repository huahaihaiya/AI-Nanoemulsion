"use strict";

let catalog = null;
let latestSearch = null;

const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];

async function api(path, options = {}) {
  const response = await fetch(path, {
    headers: { "Content-Type": "application/json" },
    cache: "no-store",
    ...options,
  });
  let data;
  try { data = await response.json(); }
  catch { throw new Error(`The server returned an unreadable response (${response.status}).`); }
  if (!response.ok) throw new Error(data.error || `Request failed (${response.status}).`);
  return data;
}

function showView(name) {
  if (!["forward", "inverse", "assistant"].includes(name)) name = "forward";
  $$(".screen").forEach((screen) => {
    const active = screen.id === name;
    screen.hidden = !active;
    screen.classList.toggle("active", active);
  });
  $$(".nav-tab").forEach((tab) => {
    const active = tab.dataset.view === name;
    tab.classList.toggle("active", active);
    tab.setAttribute("aria-selected", String(active));
    tab.tabIndex = active ? 0 : -1;
  });
  if (location.hash !== `#${name}`) history.replaceState(null, "", `#${name}`);
  window.scrollTo(0, 0);
}

function fillSelect(select, values, any = false) {
  select.replaceChildren();
  if (any) select.add(new Option("Any", ""));
  values.forEach((value) => select.add(new Option(String(value), String(value))));
}

function populateForms(data) {
  for (const form of [$("#forward-form"), $("#inverse-form")]) {
    for (const [role, names] of Object.entries(data.materials)) {
      fillSelect(form.elements[role], names, form.id === "inverse-form");
    }
    for (const [factor, levels] of Object.entries(data.levels)) {
      fillSelect(form.elements[factor], levels, form.id === "inverse-form");
    }
  }
}

function setError(selector, message) {
  const element = $(selector);
  element.textContent = message || "";
  element.hidden = !message;
}

function loading(button, busy, label) {
  if (!button.dataset.normalLabel) button.dataset.normalLabel = button.textContent;
  button.disabled = busy;
  button.textContent = busy ? label : button.dataset.normalLabel;
}

function format(value, digits = 2) {
  return Number(value).toFixed(digits);
}

function appendText(parent, tag, text, className = "") {
  const element = document.createElement(tag);
  if (className) element.className = className;
  element.textContent = text;
  parent.append(element);
  return element;
}

function readoutCard(label, value, unit, range, color, background, symbol, description, digits) {
  const card = document.createElement("article");
  card.className = "readout-card";
  card.style.setProperty("--tone", color);
  card.style.setProperty("--tone-bg", background);
  const [low, high] = range;
  const fraction = Math.max(0, Math.min(1, (value - low) / Math.max(high - low, 1e-9)));
  card.style.setProperty("--fill", `${(fraction * 100).toFixed(1)}%`);
  card.innerHTML = '<div class="readout-top"><span class="readout-label"></span><span class="readout-icon"></span></div><div class="readout-value"></div><p class="readout-desc"></p><div class="readout-track"><span></span></div><div class="readout-range"><span class="range-low"></span><span class="range-high"></span></div>';
  $(".readout-label", card).textContent = label;
  $(".readout-icon", card).textContent = symbol;
  const valueBox = $(".readout-value", card);
  valueBox.textContent = format(value, digits);
  appendText(valueBox, "small", unit);
  $(".readout-desc", card).textContent = description;
  $(".range-low", card).textContent = `${format(low, digits)} display min`;
  $(".range-high", card).textContent = `${format(high, digits)} display max`;
  return card;
}

const FEATURE_LABELS = {
  Oil_Phase: "Oil phase", Surfactant: "Surfactant", Cosurfactant: "Cosurfactant",
  Km: "Km", Smix: "Smix", Time_min: "Resonance time",
};
const FEATURE_SHORT = { ...FEATURE_LABELS, Cosurfactant: "Cosurf.", Time_min: "Time" };

function svgPart(parent, tag, attributes, label = "") {
  const element = document.createElementNS("http://www.w3.org/2000/svg", tag);
  for (const [key, value] of Object.entries(attributes)) element.setAttribute(key, String(value));
  if (label) element.textContent = label;
  parent.append(element);
  return element;
}

function renderForcePlot(explanation) {
  const plot = $("#force-plot");
  plot.replaceChildren();
  const values = explanation.features.filter((item) => Math.abs(item.contribution_log) >= 0.0001);
  const positive = values.filter((item) => item.contribution_log > 0).sort((a, b) => b.contribution_log - a.contribution_log);
  const negative = values.filter((item) => item.contribution_log < 0).sort((a, b) => a.contribution_log - b.contribution_log);
  const totalPositive = positive.reduce((sum, item) => sum + item.contribution_log, 0);
  const totalNegative = negative.reduce((sum, item) => sum - item.contribution_log, 0);
  const span = Math.max(totalPositive + totalNegative, 0.01);
  const scale = 710 / span;
  const baseX = 145 + totalNegative * scale;
  const predictionX = baseX + (explanation.predicted_log - explanation.baseline_log) * scale;
  svgPart(plot, "line", {x1:110,y1:176,x2:900,y2:176,stroke:"#dce7e3","stroke-width":1});
  const annotations = [];
  const drawSegments = (items, direction, color) => {
    let current = baseX;
    for (const item of items) {
      const width = Math.abs(item.contribution_log) * scale;
      const start = direction > 0 ? current : current - width;
      if (width > 0.5) {
        const points = direction > 0
          ? `${start},74 ${start + Math.max(0,width - 7)},74 ${start + width},90 ${start + Math.max(0,width - 7)},106 ${start},106 ${start + Math.min(7,width)},90`
          : `${start + width},74 ${start + Math.min(7,width)},74 ${start},90 ${start + Math.min(7,width)},106 ${start + width},106 ${start + Math.max(0,width - 7)},90`;
        const segment = svgPart(plot, "polygon", {points,fill:color,stroke:"#fff","stroke-width":1.5});
        svgPart(segment, "title", {}, `${FEATURE_LABELS[item.name] || item.name}: ${item.contribution_log > 0 ? "+" : ""}${format(item.contribution_log, 3)} log units`);
        if (Math.abs(item.contribution_log) >= 0.01) annotations.push({item, x:start + width / 2, color});
      }
      current += direction * width;
    }
  };
  drawSegments(negative, -1, "#56a6e8");
  drawSegments(positive, 1, "#e86c8d");
  svgPart(plot, "line", {x1:baseX,y1:52,x2:baseX,y2:125,stroke:"#668679","stroke-width":2});
  svgPart(plot, "line", {x1:predictionX,y1:48,x2:predictionX,y2:128,stroke:"#173c3a","stroke-width":2.5});
  svgPart(plot, "text", {x:baseX,y:24,"text-anchor":"middle",fill:"#648378","font-size":12,"font-weight":700}, `Base ${format(explanation.baseline_nm, 1)} nm`);
  svgPart(plot, "text", {x:predictionX,y:45,"text-anchor":"middle",fill:"#173c3a","font-size":13,"font-weight":800}, `Predicted ${format(explanation.predicted_nm, 1)} nm`);
  annotations.sort((a, b) => a.x - b.x);
  let previous = 85;
  for (const annotation of annotations) {
    annotation.labelX = Math.max(annotation.x, previous + 84);
    previous = annotation.labelX;
  }
  const overflow = Math.max(0, previous - 900);
  for (const {item, x, labelX, color} of annotations) {
    const position = labelX - overflow;
    svgPart(plot, "line", {x1:x,y1:108,x2:position,y2:126,stroke:color,"stroke-width":1,opacity:.6});
    const label = `${FEATURE_SHORT[item.name] || item.name}=${item.value}`;
    svgPart(plot, "text", {x:position,y:141,"text-anchor":"middle",fill:color,"font-size":12}, label);
    svgPart(plot, "text", {x:position,y:158,"text-anchor":"middle",fill:color,"font-size":13,"font-weight":800}, `${item.contribution_log > 0 ? "+" : ""}${format(item.contribution_log, 3)}`);
  }
  svgPart(plot, "text", {x:110,y:199,fill:"#8ca39a","font-size":12}, "Decreases size");
  svgPart(plot, "text", {x:900,y:199,"text-anchor":"end",fill:"#8ca39a","font-size":12}, "Increases size");
  const ranking = [...values].sort((a, b) => Math.abs(b.contribution_log) - Math.abs(a.contribution_log));
  const list = $("#force-feature-list");
  list.replaceChildren();
  for (const item of explanation.features) {
    const cell = appendText(list, "div", "", `force-feature ${item.contribution_log < 0 ? "negative" : "positive"}`);
    appendText(cell, "span", `${FEATURE_LABELS[item.name] || item.name} = ${item.value}`);
    appendText(cell, "strong", `${item.contribution_log >= 0 ? "+" : ""}${format(item.contribution_log, 3)}`);
  }
  $("#explain-method").textContent = `Contributions are in log1p(size) units; the largest effects here are ${ranking.slice(0, 3).map((item) => FEATURE_LABELS[item.name] || item.name).join(", ")}.`;
}

function renderForward(data, scroll = true) {
  if (data.excluded) {
    $("#forward-results").hidden = true;
    setError("#forward-error", data.message);
    return;
  }
  setError("#forward-error", "");
  const values = data.predictions;
  const ranges = catalog.display_ranges;
  $("#forward-readouts").replaceChildren(
    readoutCard("Droplet size", values.Droplet_Size_nm, "nm", ranges.Droplet_Size_nm,
      "#0a8177", "#e0f3eb", "◉", "Estimated mean droplet diameter", 2),
    readoutCard("Polydispersity", values.PDI, "PDI", ranges.PDI,
      "#c48750", "#f8ecdf", "≋", "Estimated distribution width", 3),
    readoutCard("Zeta potential", values.Zeta_mV, "mV", ranges.Zeta_mV,
      "#a06e87", "#f4e8ef", "±", "Signed electrokinetic potential", 2),
  );
  renderForcePlot(data.size_explanation);
  $("#forward-results").hidden = false;
  if (scroll) $("#forward-results").scrollIntoView({ behavior: "smooth", block: "start" });
}

function formNumber(form, name) {
  const raw = form.elements[name].value.trim();
  return raw === "" ? null : Number(raw);
}

function inverseRequest() {
  const form = $("#inverse-form");
  const targets = {};
  for (const name of ["size_max_nm", "pdi_max", "zeta_max_mv"]) {
    const value = formNumber(form, name);
    if (value !== null) targets[name] = value;
  }
  const fixed = {};
  for (const name of ["Oil_Phase", "Surfactant", "Cosurfactant", "Km", "Smix", "Time_min"]) {
    const value = form.elements[name].value;
    if (value !== "") fixed[name] = ["Km", "Smix", "Time_min"].includes(name) ? Number(value) : value;
  }
  return { targets, fixed, limit: 8 };
}

function renderBest(item) {
  const box = $("#inverse-best");
  box.replaceChildren();
  appendText(box, "span", "TOP SUPPORTED CANDIDATE", "best-kicker");
  const f = item.formulation;
  const details = appendText(box, "div", "", "best-details");
  for (const [label, value] of [
    ["Oil phase", f.Oil_Phase], ["Surfactant", f.Surfactant],
    ["Cosurfactant", f.Cosurfactant], ["Km", String(f.Km)],
    ["Smix", String(f.Smix)], ["Acoustic resonance", `${f.Time_min} min`],
  ]) {
    const cell = appendText(details, "div", "", "best-detail");
    appendText(cell, "span", label);
    appendText(cell, "strong", value);
  }
  appendText(box, "p", `Ranking index ${format(item.ranking_index, 3)} · ${item.meets_targets ? "Meets all selected limits" : "Closest available tradeoff"}. The index is not a probability.`, "best-recipe");
  const metrics = appendText(box, "div", "", "best-metrics");
  for (const [label, value] of [
    ["Size", `${format(item.predictions.Droplet_Size_nm, 1)} nm`],
    ["PDI", format(item.predictions.PDI, 3)],
    ["Zeta", `${format(item.predictions.Zeta_mV, 1)} mV`],
  ]) {
    const cell = appendText(metrics, "div", "");
    appendText(cell, "span", label);
    appendText(cell, "strong", value);
  }
}

function tableCell(row, main, sub = "") {
  const td = document.createElement("td");
  appendText(td, "strong", main);
  if (sub) appendText(td, "span", sub, "table-sub");
  row.append(td);
  return td;
}

function renderInverse(data, scroll = true) {
  latestSearch = data;
  setError("#inverse-error", "");
  const result = $("#inverse-results");
  result.hidden = false;
  $("#recommendation-title").textContent = data.candidates.length && !data.feasible_count
    ? "Closest Available Formulation" : "Recommended Formulation";
  const summary = $("#inverse-summary");
  summary.replaceChildren();
  for (const [number, label] of [
    [data.searched_count, "designs checked"],
    [data.eligible_count, "eligible estimates"],
    [data.feasible_count, Object.values(data.targets).some((v) => v !== null) ? "meet all limits" : "with no limits applied"],
  ]) {
    const chip = appendText(summary, "span", "", "summary-chip");
    appendText(chip, "strong", String(number));
    chip.append(document.createTextNode(label));
  }
  const body = $("#inverse-table-body");
  body.replaceChildren();
  $(".candidate-layout").classList.toggle("no-results", !data.candidates.length);
  $("#inverse-best").hidden = !data.candidates.length;
  if (!data.candidates.length) {
    $("#inverse-best").replaceChildren();
    const row = document.createElement("tr");
    const cell = document.createElement("td");
    cell.colSpan = 6;
    cell.textContent = data.message || "No matching candidates.";
    row.append(cell);
    body.append(row);
  } else {
    renderBest(data.candidates[0]);
    data.candidates.forEach((item, index) => {
      const row = document.createElement("tr");
      const rank = document.createElement("td");
      appendText(rank, "span", String(index + 1), `rank-badge${index === 0 ? " top" : ""}`);
      row.append(rank);
      const f = item.formulation;
      tableCell(row, `${f.Oil_Phase} / ${f.Surfactant}`, f.Cosurfactant);
      tableCell(row, `Km ${f.Km} · Smix ${f.Smix}`, `${f.Time_min} min resonance`);
      tableCell(row, `${format(item.predictions.Droplet_Size_nm, 1)} nm`);
      tableCell(row, format(item.predictions.PDI, 3));
      tableCell(row, `${format(item.predictions.Zeta_mV, 1)} mV`, `|ζ| ${format(Math.abs(item.predictions.Zeta_mV), 1)}`);
      body.append(row);
    });
  }
  $("#inverse-footnote").textContent = `${data.data_scope || ""} ${data.ranking || ""}`;
  if (scroll) result.scrollIntoView({ behavior: "smooth", block: "start" });
}

function appendMessage(role, text, search = null) {
  const list = $("#chat-messages");
  const message = appendText(list, "div", "", `message ${role === "user" ? "user-message" : "assistant-message"}`);
  appendText(message, "span", role === "user" ? "You" : "AI", "message-avatar");
  const content = appendText(message, "div", "", "message-content");
  appendText(content, "p", text);
  if (search && search.candidates && search.candidates.length) {
    const best = search.candidates[0];
    const card = appendText(content, "div", "", "chat-result");
    appendText(card, "strong", best.meets_targets ? "Recommended Formulation Parameters" : "Closest Available Formulation", "chat-card-title");
    const table = appendText(card, "table", "", "chat-recipe-table");
    const head = appendText(table, "thead", "");
    const headerRow = appendText(head, "tr", "");
    for (const label of ["Parameter", "Recommended value", "Unit"]) appendText(headerRow, "th", label);
    const rows = appendText(table, "tbody", "");
    const f = best.formulation;
    for (const [label, value, unit] of [
      ["Oil phase", f.Oil_Phase, "—"], ["Surfactant", f.Surfactant, "—"],
      ["Cosurfactant", f.Cosurfactant, "—"], ["Km", String(f.Km), "ratio"],
      ["Smix", String(f.Smix), "ratio"], ["Acoustic resonance time", String(f.Time_min), "min"],
    ]) {
      const row = appendText(rows, "tr", "");
      for (const valueText of [label, value, unit]) appendText(row, "td", valueText);
    }
    appendText(card, "strong", "Predicted Performance", "chat-card-title");
    const values = appendText(card, "div", "", "chat-performance");
    for (const [label, value] of [
      ["Droplet size", `${format(best.predictions.Droplet_Size_nm, 1)} nm`],
      ["PDI", format(best.predictions.PDI, 3)],
      ["Signed zeta", `${format(best.predictions.Zeta_mV, 1)} mV`],
    ]) {
      const metric = appendText(values, "div", "");
      appendText(metric, "span", label);
      appendText(metric, "strong", value);
    }
    const button = appendText(card, "button", "Open in Inverse Formulation Design ↗");
    button.type = "button";
    button.addEventListener("click", () => {
      const form = $("#inverse-form");
      const targets = search.targets || {};
      form.elements.size_max_nm.value = targets.size_max_nm ?? "";
      form.elements.pdi_max.value = targets.pdi_max ?? "";
      form.elements.zeta_max_mv.value = targets.zeta_max_mv ??
        (targets.zeta_abs_min_mv == null ? "" : -targets.zeta_abs_min_mv);
      for (const name of ["Oil_Phase", "Surfactant", "Cosurfactant", "Km", "Smix", "Time_min"]) {
        form.elements[name].value = search.fixed?.[name] ?? "";
      }
      showView("inverse");
      form.requestSubmit();
    });
  }
  list.scrollTop = list.scrollHeight;
}

async function init() {
  $$(".nav-tab").forEach((tab) => tab.addEventListener("click", () => showView(tab.dataset.view)));
  window.addEventListener("hashchange", () => showView(location.hash.slice(1)));
  showView(location.hash.slice(1) || "forward");
  try {
    const [catalogData, health] = await Promise.all([api("/api/catalog"), api("/api/health")]);
    catalog = catalogData;
    populateForms(catalog);
    $("#glm-status").textContent = health.glm_configured ? `GLM configured · ${health.glm_model}` : "GLM not configured · local numerical search available";
  } catch (error) {
    setError("#forward-error", `Could not load the platform: ${error.message}`);
    $("#glm-status").textContent = "Server unavailable";
    return;
  }

  $("#forward-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    const button = $("button[type=submit]", form);
    const payload = Object.fromEntries(new FormData(form));
    for (const name of ["Km", "Smix", "Time_min"]) payload[name] = Number(payload[name]);
    loading(button, true, "Predicting…");
    setError("#forward-error", "");
    try { renderForward(await api("/api/predict", { method: "POST", body: JSON.stringify(payload) })); }
    catch (error) { $("#forward-results").hidden = true; setError("#forward-error", error.message); }
    finally { loading(button, false); }
  });
  $("#forward-form").addEventListener("reset", () => {
    $("#forward-results").hidden = true;
    setError("#forward-error", "");
  });

  $("#inverse-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    const button = $("button[type=submit]", form);
    loading(button, true, "Screening…");
    setError("#inverse-error", "");
    try { renderInverse(await api("/api/optimize", { method: "POST", body: JSON.stringify(inverseRequest()) })); }
    catch (error) { $("#inverse-results").hidden = true; setError("#inverse-error", error.message); }
    finally { loading(button, false); }
  });
  $("#inverse-form").addEventListener("reset", () => {
    latestSearch = null;
    $("#inverse-results").hidden = true;
    setError("#inverse-error", "");
  });

  $("#download-results").addEventListener("click", () => {
    if (!latestSearch) return;
    const blob = new Blob([JSON.stringify(latestSearch, null, 2)], { type: "application/json" });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = "AI-Nanoemulsion-screening-results.json";
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  });

  $("#chat-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    const input = $("#chat-input");
    const message = input.value.trim();
    if (!message) return;
    const button = $("button[type=submit]", event.currentTarget);
    input.value = "";
    appendMessage("user", message);
    loading(button, true, "…");
    setError("#assistant-error", "");
    try {
      const response = await api("/api/assistant", { method: "POST", body: JSON.stringify({ message }) });
      appendMessage("assistant", response.reply, response.search);
    } catch (error) {
      appendMessage("assistant", `I could not complete that request: ${error.message}`);
    } finally { loading(button, false); input.focus(); }
  });
  $$(".prompt-chip").forEach((chip) => chip.addEventListener("click", () => {
    $("#chat-input").value = chip.dataset.prompt;
    $("#chat-form").requestSubmit();
  }));
  const defaultForward = Object.fromEntries(new FormData($("#forward-form")));
  for (const name of ["Km", "Smix", "Time_min"]) defaultForward[name] = Number(defaultForward[name]);
  await Promise.allSettled([
    api("/api/predict", { method: "POST", body: JSON.stringify(defaultForward) })
      .then((data) => renderForward(data, false)),
    api("/api/optimize", { method: "POST", body: JSON.stringify(inverseRequest()) })
      .then((data) => renderInverse(data, false)),
  ]);
}

document.addEventListener("DOMContentLoaded", init);
