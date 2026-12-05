/* "Texte à trous" page of a set: word bank + blanks, typed answers, correction with the fix. Texts come from set.exercises.texts. */
EMF.views.cloze = function (root, params) {
  const { store, ui, exercise: ex } = EMF, h = ui.h, id = params.id || params.setId;
  const set = store.set(id);
  const texts = set && set.exercises && Array.isArray(set.exercises.texts)
    ? set.exercises.texts.filter(t => t && typeof t.text === "string" && /\[[^\]]+\]/.test(t.text)) : [];
  const setHref = "#/jeu/" + encodeURIComponent(id);

  if (!texts.length) {
    document.title = "Texte à trous - EMFstudy";
    root.append(h("div", { class: "page page--narrow" },
      h("a", { class: "back-link", href: set ? setHref : "#/" }, ui.icon("back"), set ? "Retour au jeu" : "Retour à la bibliothèque"),
      ui.emptyState({
        icon: "cards", title: "Pas encore de texte à trous",
        text: set ? "Ce jeu n'a pas encore de texte à trous. Retourne au jeu pour continuer à le réviser." : "Ce jeu n'existe pas (ou plus).",
        action: h("a", { class: "btn btn--primary", href: set ? setHref : "#/" }, ui.icon("back"), set ? "Retour au jeu" : "Bibliothèque"),
      })));
    return () => {};
  }

  document.title = "Texte à trous - " + set.title + " - EMFstudy";
  const answers = texts.flatMap(t => [...t.text.matchAll(/\[([^\]]+)\]/g)].map(m => m[1]));
  const lang = (typeof set.exercises.lang === "string" && set.exercises.lang.trim()) || null;
  const smooth = () => (matchMedia("(prefers-reduced-motion: no-preference)").matches ? "smooth" : "auto");
  // Answers of each text, kept while switching texts (nothing is saved in the store).
  const state = texts.map(() => ({ values: null, checked: false }));
  let idx = 0, items = [];

  const head = ui.studyHead({ mode: "Texte à trous", title: set.title, back: setHref, exitLabel: "Quitter et revenir au jeu" });
  const picks = texts.map((_, i) => h("button", { type: "button", class: "chip", "aria-pressed": "false", onclick: () => { if (i !== idx) { save(); load(i); } } }, "Texte " + (i + 1)));
  const title = h("h2", { class: "cloze-title" });
  const bank = h("div", { class: "bank", role: "group", "aria-label": "Mots à placer", lang });
  const body = h("p", { class: "cloze", lang });
  const bar = h("div");
  const live = h("div", { class: "sr-only", role: "status", "aria-live": "polite" });
  const scoreTitle = h("h2", { class: "cloze-score-title" }), scoreLine = h("p", { class: "cloze-score-line" });
  const score = h("section", { class: "panel cloze-score", "aria-label": "Résultat", hidden: true },
    h("span", { class: "cloze-score-icon" }, ui.icon("check")), h("div", { class: "cloze-score-text" }, scoreTitle, scoreLine));
  const checkBtn = h("button", { type: "button", class: "btn btn--primary", onclick: () => check() }, ui.icon("check"), "Corriger");
  const againBtn = h("button", { type: "button", class: "btn btn--ghost", onclick: () => reset() }, ui.icon("reset"), "Recommencer");

  const count = () => head.set(items.filter(it => it.inp.value.trim()).length, items.length);
  body.addEventListener("input", count);
  const save = () => { if (items.length) state[idx].values = items.map(it => it.inp.value); };

  function load(i) {
    idx = i;
    picks.forEach((b, k) => b.setAttribute("aria-pressed", String(k === i)));
    title.textContent = texts[i].title || "Texte " + (i + 1);
    items = ex.makeCloze(body, texts[i].text, "t" + i);
    const st = state[i];
    if (st.values) items.forEach((it, k) => { it.inp.value = st.values[k] || ""; it.inp.dispatchEvent(new Event("input")); });
    ex.makeBank(bank, items, { scroll: true }); // the bank is docked here, so it stays on screen
    count();
    if (st.checked) return showScore(false);
    score.hidden = true; checkBtn.hidden = false; againBtn.className = "btn btn--ghost";
  }
  function showScore(fresh) {
    const ok = ex.gradeItems(items), n = items.length, all = ok === n;
    scoreTitle.textContent = ok + " sur " + n;
    scoreLine.textContent = all ? "Sans faute, bravo\u00a0!" : "La bonne réponse est écrite sous chaque case fausse.";
    score.classList.toggle("cloze-score--perfect", all);
    score.hidden = false; checkBtn.hidden = true; againBtn.className = "btn btn--primary";
    if (!fresh) return;
    live.textContent = "";
    requestAnimationFrame(() => { live.textContent = "Résultat\u00a0: " + scoreTitle.textContent + ". " + scoreLine.textContent; });
    againBtn.focus({ preventScroll: true }); // "Corriger" is gone: the focus must not fall to the page
    score.scrollIntoView({ block: "start", behavior: smooth() });
  }
  async function check() {
    const empty = items.filter(it => !it.inp.value.trim()), n = empty.length;
    if (n && !(await ui.confirm({
      title: n > 1 ? "Il reste " + n + " trous vides" : "Il reste 1 trou vide",
      message: (n > 1 ? "Ils compteront" : "Il comptera") + " comme faux. Tu veux corriger quand même\u00a0?",
      confirmLabel: "Corriger",
    }))) { empty[0].inp.focus(); return; }
    state[idx].checked = true;
    showScore(true);
  }
  // Starts the text again; what was written can be brought back from the message.
  function reset() {
    const i = idx, before = { values: items.map(it => it.inp.value), checked: state[i].checked };
    state[i] = { values: null, checked: false };
    load(i);
    if (before.checked || before.values.some(v => v.trim())) {
      ui.toast("Texte remis à zéro.", { action: { label: "Annuler", onclick: () => { state[i] = before; if (idx === i) load(i); } } });
    }
  }

  // iPhone with the keyboard open: the page pans inside the layout viewport and the sticky word bank would slide off the top.
  // --vv-top tells it where the visible top is (as for the exam timer), read on every frame since iOS sends its scroll events late,
  // but only while a field has the focus (keyboard open) and one second after, the time for the keyboard to close.
  const vv = window.visualViewport, rootEl = document.documentElement;
  let raf = 0, vvTop = 0, until = 0;
  function follow() {
    const t = Math.max(0, Math.round(vv.offsetTop));
    if (t !== vvTop) rootEl.style.setProperty("--vv-top", (vvTop = t) + "px");
    raf = document.activeElement instanceof HTMLInputElement || performance.now() < until ? requestAnimationFrame(follow) : 0;
  }
  const wake = () => { until = performance.now() + 1000; if (vv && !raf) raf = requestAnimationFrame(follow); };

  ex.charBar(bar, ex.specialChars([...answers, ...set.cards.map(c => c.term)]));
  root.append(h("div", { class: "page page--study cloze-page", onfocusin: wake, onfocusout: wake },
    head.el,
    texts.length > 1 && h("div", { class: "chips", role: "group", "aria-label": "Choisir un texte" }, picks),
    score,
    h("section", { class: "panel cloze-panel", dataset: { charscope: "" } },
      title,
      h("p", { class: "muted", text: "Touche un mot pour remplir la case entourée de pointillés, ou écris-le toi-même." }),
      h("div", { class: "cloze-dock" }, bank), body, bar),
    h("div", { class: "cloze-foot" }, checkBtn, againBtn),
    live));
  load(0);
  return () => { cancelAnimationFrame(raf); rootEl.style.removeProperty("--vv-top"); };
};
