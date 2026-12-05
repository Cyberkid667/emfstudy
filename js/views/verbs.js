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
  let items = [];

  const list = h("div", { class: "verbs-list" });
  const bar = h("div");
  const result = h("p", { class: "result", role: "status", "aria-live": "polite" });

  // Fresh shuffled order; each sentence's ___ becomes a blank.
  function build() {
    result.textContent = ""; result.className = "result";
    const order = verbs.slice().sort(() => Math.random() - 0.5);
    items = [];
    list.replaceChildren(...order.map((v, i) => {
      const p = h("p", { class: "cloze", lang });
      items.push(...X.makeCloze(p, v.sentence.replace("___", "[" + v.answer + "]"), "vb" + i));
      return h("div", { class: "exam-row" }, h("span", { class: "exam-hint", text: [ui.commas(str(v.hint)), str(v.infinitive)].filter(Boolean).join(", ") }), p);
    }));
  }
  function check() {
    const ok = X.gradeItems(items), all = ok === items.length;
    result.textContent = all ? items.length + " / " + items.length + ", parfait\u00a0!" : ok + " / " + items.length + " juste";
    result.className = "result" + (all ? " result--good" : "");
  }

  X.charBar(bar, X.specialChars(verbs.map(v => v.answer)));
  root.append(h("div", { class: "page page--study verbs-page" },
    h("a", { class: "back-link", href: setHref }, ui.icon("back"), "Retour au jeu"),
    h("header", { class: "page-head" }, h("div", { class: "page-head-text" },
      h("p", { class: "cloze-kicker", text: "Conjugaison" }),
      h("h1", { class: "page-title", text: set.title }))),
    h("section", { class: "panel cloze-panel", dataset: { charscope: "" } },
      h("p", { class: "muted", text: "Mets le verbe à la bonne forme. Le temps est indiqué au-dessus de chaque phrase." }),
      list, bar,
      h("div", { class: "row cloze-actions" },
        h("button", { type: "button", class: "btn btn--primary", onclick: check }, ui.icon("check"), "Corriger"),
        h("button", { type: "button", class: "btn btn--ghost", onclick: build }, ui.icon("reset"), "Recommencer")),
      result)));
  build();
  return () => {};
};
