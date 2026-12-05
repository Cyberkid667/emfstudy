/* "Conjugaison" page of a set: every verb sentence of set.exercises.verbs with its blank, one correction for all. Material from EMF.views.exam.logic.material(set).D. */
EMF.views.verbs = function (root, params) {
  const { store, ui, exercise: X } = EMF, h = ui.h, id = params.id || params.setId;
  const set = store.set(id);
  const setHref = "#/jeu/" + encodeURIComponent(id);
  const m = set ? EMF.views.exam.logic.material(set) : null, verbs = m && m.D;

  if (!verbs) {
    document.title = "Conjugaison - EMFstudy";
    root.append(h("div", { class: "page page--narrow" },
      h("a", { class: "back-link", href: set ? setHref : "#/" }, ui.icon("back"), set ? "Retour au jeu" : "Retour à la bibliothèque"),
      ui.emptyState({
        icon: "cards", title: "Pas encore d'exercice de verbes",
        text: set ? "Ce jeu n'a pas encore d'exercice de verbes. Sur la page du jeu, touche « Compléter l'examen avec l'IA » pour en créer." : "Ce jeu n'existe pas (ou plus).",
        action: h("a", { class: "btn btn--primary", href: set ? setHref : "#/" }, ui.icon("back"), set ? "Retour au jeu" : "Bibliothèque"),
      })));
    return () => {};
  }

  document.title = "Conjugaison - " + set.title + " - EMFstudy";
  const lang = m.lang || null;
  const str = v => (typeof v === "string" ? v.trim() : "");
  const smooth = () => (matchMedia("(prefers-reduced-motion: no-preference)").matches ? "smooth" : "auto");
  let items = [], order = [], checked = false;

  const head = ui.studyHead({ mode: "Conjugaison", title: set.title, back: setHref, exitLabel: "Quitter et revenir au jeu" });
  const list = h("div", { class: "verbs-list" });
  const bar = h("div");
  const live = h("div", { class: "sr-only", role: "status", "aria-live": "polite" });
  const scoreTitle = h("h2", { class: "cloze-score-title" }), scoreLine = h("p", { class: "cloze-score-line" });
  const score = h("section", { class: "panel cloze-score", "aria-label": "Résultat", hidden: true },
    h("span", { class: "cloze-score-icon" }, ui.icon("check")), h("div", { class: "cloze-score-text" }, scoreTitle, scoreLine));
  const checkBtn = h("button", { type: "button", class: "btn btn--primary", onclick: () => check() }, ui.icon("check"), "Corriger");
  const againBtn = h("button", { type: "button", class: "btn btn--ghost", onclick: () => reset() }, ui.icon("reset"), "Recommencer");

  const count = () => head.set(items.filter(it => it.inp.value.trim()).length, items.length);
  list.addEventListener("input", count);
  const shuffled = () => verbs.slice().sort(() => Math.random() - 0.5);

  // Each sentence ___ becomes a blank, with its tense / person / infinitive as a label just above.
  function paint(ord, values, done) {
    order = ord; items = [];
    list.replaceChildren(...order.map((v, i) => {
      const p = h("p", { class: "cloze", lang });
      const made = X.makeCloze(p, v.sentence.replace("___", "[" + v.answer + "]"), "vb" + i);
      const tense = ui.commas(str(v.hint)), inf = str(v.infinitive), hid = "vb" + i + "-hint";
      made.forEach(it => { if (tense || inf) { it.hid = hid; it.inp.setAttribute("aria-describedby", hid); } });
      items.push(...made);
      return h("div", { class: "verbs-row" },
        h("div", { class: "verbs-head" },
          h("span", { class: "verbs-num", "aria-hidden": "true", text: i + 1 }),
          (tense || inf) && h("span", { class: "verbs-hint", id: hid },
            tense && h("span", { class: "verbs-tense", lang, text: tense }),
            inf && h("span", { class: "verbs-inf" }, "Infinitif\u00a0: ", h("b", { lang, text: inf })))),
        p);
    }));
    if (values) items.forEach((it, k) => { it.inp.value = values[k] || ""; it.inp.dispatchEvent(new Event("input")); });
    checked = !!done;
    if (done) showScore(false);
    else { score.hidden = true; checkBtn.hidden = false; againBtn.className = "btn btn--ghost"; }
    count();
  }
  function showScore(fresh) {
    const ok = X.gradeItems(items), n = items.length, all = ok === n;
    // gradeItems replaces aria-describedby (mark and fix): the tense label is added back in front.
    items.forEach(it => { if (it.hid) it.inp.setAttribute("aria-describedby", it.hid + " " + it.inp.getAttribute("aria-describedby")); });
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
    checked = true;
    showScore(true);
  }
  // New shuffle; what was written can be brought back from the message.
  function reset() {
    const before = { order, values: items.map(it => it.inp.value), done: checked };
    paint(shuffled());
    if (before.done) head.el.scrollIntoView({ block: "start", behavior: smooth() });
    if (before.done || before.values.some(v => v.trim())) {
      ui.toast("Conjugaison remise à zéro.", { action: { label: "Annuler", onclick: () => paint(before.order, before.values, before.done) } });
    }
  }

  X.charBar(bar, X.specialChars(verbs.map(v => v.answer)));
  root.append(h("div", { class: "page page--study cloze-page verbs-page" },
    head.el,
    score,
    h("section", { class: "panel cloze-panel", dataset: { charscope: "" } },
      h("p", { class: "muted", text: "Mets le verbe à la bonne forme. Le temps et le verbe sont indiqués au-dessus de chaque phrase." }),
      list, bar),
    h("div", { class: "cloze-foot" }, checkBtn, againBtn),
    live));
  paint(shuffled());
  return () => {};
};
