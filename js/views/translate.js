/* "Traduction" page of a set: the definition is shown, the term is typed. Endless shuffled deck, 1 pt right, 0.5 pt missing article, nothing recorded in the store. */
EMF.views.translate = function (root, params) {
  const { store, ui, exercise: X } = EMF, h = ui.h, id = params.id || params.setId;
  const set = store.set(id);
  const setHref = "#/jeu/" + encodeURIComponent(id);
  const logic = EMF.views.exam.logic;
  const m = set ? logic.material(set) : null;

  if (!m || m.cards.length < 2) {
    document.title = "Traduction - EMFstudy";
    root.append(h("div", { class: "page page--narrow" },
      h("a", { class: "back-link", href: set ? setHref : "#/" }, ui.icon("back"), set ? "Retour au jeu" : "Retour à la bibliothèque"),
      ui.emptyState({
        icon: "cards", title: "Pas assez de cartes",
        text: set ? "Il faut au moins 2 cartes avec un terme et une définition pour s'entraîner à traduire." : "Ce jeu n'existe pas (ou plus).",
        action: h("a", { class: "btn btn--primary", href: set ? setHref : "#/" }, ui.icon("back"), set ? "Retour au jeu" : "Bibliothèque"),
      })));
    return () => {};
  }

  document.title = "Traduction - " + set.title + " - EMFstudy";
  const KIND = { nom: "Nom", verbe: "Verbe", adjectif: "Adjectif", expression: "Expression" };
  const arts = (m.B ? m.B.arts : []).map(a => a.toLowerCase());
  const str = v => (typeof v === "string" ? v.trim() : "");
  const fmt = n => String(n).replace(".", ",");
  let deck = [], card = null, answered = false, points = 0, count = 0;

  const def = h("p", { class: "tr-def" });
  const kind = h("p", { class: "tags tr-kind" });
  const inp = h("input", { class: "input tr-in", type: "text", placeholder: "Écris ta réponse…", autocomplete: "off", autocapitalize: "off", autocorrect: "off", spellcheck: "false", lang: m.lang || null, "aria-label": "Ta réponse" });
  const bar = h("div");
  const main = h("button", { type: "button", class: "btn btn--primary", onclick: act }, "Vérifier");
  const skip = h("button", { type: "button", class: "btn btn--ghost", onclick: () => finish(0, "Réponse : ") }, "Je ne sais pas");
  const fb = h("p", { class: "tr-fb", role: "status", "aria-live": "polite" });
  const score = h("p", { class: "result tr-score", "aria-label": "Score" }, "0 / 0");

  function next() {
    if (!deck.length) {
      deck = m.cards.slice().sort(() => Math.random() - 0.5);
      if (deck[deck.length - 1] === card) deck.unshift(deck.pop()); // no same card twice in a row
    }
    card = deck.pop();
    answered = false;
    const info = card.info || {}, k = KIND[str(info.kind).toLowerCase()];
    def.textContent = card.def;
    kind.replaceChildren(...[k, str(info.article) && "avec l'article"].filter(Boolean).map(t => h("span", { class: "badge", text: t })));
    kind.hidden = !kind.children.length;
    inp.value = ""; inp.readOnly = false; inp.className = "input tr-in";
    fb.replaceChildren(); delete fb.dataset.state;
    main.replaceChildren("Vérifier"); skip.hidden = false;
    inp.focus({ preventScroll: true });
  }
  // Locks the card, shows the term in <b> and counts the points.
  function finish(pts, text) {
    answered = true; points += pts; count++;
    inp.readOnly = true;
    inp.classList.add(pts === 1 ? "ok" : pts ? "half" : "bad");
    fb.dataset.state = pts === 1 ? "right" : pts ? "half" : "wrong";
    fb.replaceChildren(text, h("b", { text: card.term }));
    score.textContent = fmt(points) + " / " + count;
    main.replaceChildren("Suivant", ui.icon("arrow-right")); skip.hidden = true;
    main.focus({ preventScroll: true });
  }
  function check() {
    const v = inp.value.trim(), info = card.info || {};
    if (!v) { fb.dataset.state = "wrong"; fb.textContent = "Écris une réponse ou touche « Je ne sais pas »."; return; }
    const r = X.grade(v, [card.term].concat(info.alt || []));
    if (r === 2) return finish(1, "Juste ! ");
    if (r === 1) return finish(1, "Accepté, mais écris exactement : ");
    const bare = logic.bare(card), art = str(info.article).toLowerCase();
    if (art && X.grade(v, [bare]) > 0) return finish(0.5, "Presque, il manque l'article : ");
    const w = v.split(/\s+/);
    if (arts.includes(w[0].toLowerCase()) && w[0].toLowerCase() !== art && X.grade(w.slice(1).join(" "), [bare]) > 0) return finish(0, "Mauvais article : ");
    finish(0, "Réponse : ");
  }
  function act() { if (answered) { next(); } else check(); }

  inp.addEventListener("keydown", e => { if (e.key === "Enter") { e.preventDefault(); act(); } });
  X.charBar(bar, X.specialChars(m.cards.flatMap(c => [c.term].concat((c.info && c.info.alt) || []))));
  root.append(h("div", { class: "page page--study translate-page" },
    h("a", { class: "back-link", href: setHref }, ui.icon("back"), "Retour au jeu"),
    h("header", { class: "page-head" }, h("div", { class: "page-head-text" },
      h("p", { class: "cloze-kicker", text: "Traduction" }),
      h("h1", { class: "page-title", text: set.title }))),
    h("section", { class: "panel tr-panel", dataset: { charscope: "" } },
      def, kind, inp, bar,
      h("div", { class: "row tr-actions" }, main, skip),
      fb, score)));
  next();
  return () => {};
};
