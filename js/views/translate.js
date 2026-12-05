/* "Traduction" page of a set: the definition is shown, the term is typed. One shuffled turn through the deck then a result screen, 1 pt right, 0.5 pt missing article, nothing recorded in the store. */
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
  const ICON = { right: "check", half: "alert", wrong: "cross", hint: "alert" };
  const arts = (m.B ? m.B.arts : []).map(a => a.toLowerCase());
  const str = v => (typeof v === "string" ? v.trim() : "");
  const fmt = n => String(n).replace(".", ",");
  const lang = m.lang || null, total = m.cards.length;
  let deck = [], card = null, answered = false, ended = false, points = 0, count = 0, locked = "";

  const head = ui.studyHead({ mode: "Traduction", title: set.title, back: setHref, exitLabel: "Quitter et revenir au jeu" });
  const live = h("div", { class: "sr-only", role: "status", "aria-live": "polite" });
  const def = h("p", { class: "tr-def" });
  const kind = h("p", { class: "tags tr-kind" });
  const inp = h("input", { class: "input tr-in", type: "text", placeholder: "Écris ta réponse…", autocomplete: "off", autocapitalize: "none", autocorrect: "off", spellcheck: "false", enterkeyhint: "go", lang, "aria-label": "Ta réponse" });
  const bar = h("div");
  // Buttons never take the focus from the field, so the phone keyboard stays open from one card to the next.
  const keep = e => e.preventDefault();
  const main = h("button", { type: "button", class: "btn btn--primary btn--lg", onmousedown: keep, onclick: e => { act(); back(e); } }, "Vérifier");
  const skip = h("button", { type: "button", class: "btn btn--ghost", onmousedown: keep, onclick: e => { if (!answered) { finish(0, "La bonne réponse\u00a0: "); back(e); } } }, "Je ne sais pas");
  const fb = h("div", { class: "tr-fb" }); // seen only: the sr-only "live" region announces it once
  const scoreVal = h("span", { class: "tr-score-val" });
  const play = h("div", { class: "tr-play" },
    h("section", { class: "panel tr-panel", "aria-label": "Carte", dataset: { charscope: "" } },
      h("p", { class: "tr-score" }, h("span", { class: "tr-score-label", text: "Score" }), scoreVal),
      def, kind, inp, bar, fb,
      h("div", { class: "tr-actions" }, main, skip)));

  const again = h("button", { type: "button", class: "btn btn--primary btn--lg", onclick: () => restart() }, ui.icon("reset"), "Rejouer");
  const endTitle = h("h2", { class: "tr-end-title", tabindex: "-1" }), endLine = h("p", { class: "muted tr-end-line" });
  const end = h("section", { class: "panel panel--pop tr-end", hidden: true },
    h("img", { class: "tr-end-img", src: "assets/emfstudy-icone.svg", alt: "", width: 96, height: 96 }),
    endTitle, endLine,
    h("div", { class: "tr-end-actions" }, again, h("a", { class: "btn btn--lg", href: setHref }, "Retour au jeu")));

  // After a tap, gives the field back if the browser still moved the focus (e.detail is 0 for the keyboard).
  function back(e) { if (e.detail && !ended && document.activeElement !== inp) inp.focus({ preventScroll: true }); }
  // The reserved box under the field: icon + words (never the colour alone), then the term to know.
  function say(state, lead, term) {
    fb.dataset.state = state;
    fb.replaceChildren(h("span", { class: "tr-fb-icon" }, ui.icon(ICON[state])),
      h("span", { class: "tr-fb-text" }, h("span", { class: "tr-fb-lead", text: lead }), term && h("b", { class: "tr-fb-term", lang, text: term })));
  }
  function showScore() { scoreVal.textContent = fmt(points) + " sur " + count; head.set(count, total); }

  function next() {
    card = deck.pop();
    answered = false;
    const info = card.info || {}, k = KIND[str(info.kind).toLowerCase()];
    def.textContent = card.def;
    kind.replaceChildren(...[k, str(info.article) && "avec l'article"].filter(Boolean).map(t => h("span", { class: "badge", text: t })));
    kind.hidden = !kind.children.length;
    inp.value = ""; delete inp.dataset.state; inp.removeAttribute("aria-readonly");
    fb.replaceChildren(); delete fb.dataset.state;
    main.replaceChildren("Vérifier"); skip.hidden = false;
    inp.focus({ preventScroll: true });
  }
  // Locks the card, shows the term and counts the points.
  function finish(pts, lead) {
    answered = true; points += pts; count++; locked = inp.value;
    inp.setAttribute("aria-readonly", "true");
    const state = pts === 1 ? "right" : pts ? "half" : "wrong";
    inp.dataset.state = state;
    say(state, lead, card.term);
    live.textContent = lead.replace(/\u00a0/g, " ") + card.term;
    showScore();
    if (document.activeElement === skip) main.focus({ preventScroll: true }); // "Je ne sais pas" by keyboard: move the focus before hiding it
    main.replaceChildren(...(count >= total ? ["Voir le bilan", ui.icon("check")] : ["Suivant", ui.icon("arrow-right")])); skip.hidden = true;
    fb.scrollIntoView({ block: "nearest" });
  }
  function check() {
    const v = inp.value.trim(), info = card.info || {};
    if (!v) { say("hint", live.textContent = "Écris une réponse ou touche « Je ne sais pas »."); inp.focus({ preventScroll: true }); return; }
    const r = X.grade(v, [card.term].concat(info.alt || []));
    if (r === 2) return finish(1, "Juste\u00a0! ");
    if (r === 1) return finish(1, "Accepté, mais écris exactement\u00a0: ");
    const bare = logic.bare(card), art = str(info.article).toLowerCase();
    if (art && X.grade(v, [bare]) > 0) return finish(0.5, "Presque, il manque l'article\u00a0: ");
    const w = v.split(/\s+/);
    if (arts.includes(w[0].toLowerCase()) && w[0].toLowerCase() !== art && X.grade(w.slice(1).join(" "), [bare]) > 0) return finish(0, "Mauvais article, écris\u00a0: ");
    finish(0, "Faux, la bonne réponse\u00a0: ");
  }
  function act() { if (!answered) check(); else if (count >= total) finishTurn(); else next(); }
  function finishTurn() {
    ended = true;
    play.hidden = true; end.hidden = false;
    const r = points / total;
    endTitle.textContent = fmt(points) + " sur " + total;
    endLine.textContent = r === 1 ? "Sans faute, bravo\u00a0!" : r >= 0.8 ? "Très bien, presque parfait\u00a0!" : r >= 0.5 ? "C'est bien parti, encore un tour et ce sera mieux." : "Pas grave, ça vient en s'entraînant. Réessaie\u00a0!";
    live.textContent = "Tour terminé. " + endTitle.textContent + ". " + endLine.textContent;
    endTitle.focus({ preventScroll: true });
    end.scrollIntoView({ block: "nearest" });
  }
  function restart(first) {
    deck = m.cards.slice().sort(() => Math.random() - 0.5);
    points = 0; count = 0; ended = false;
    end.hidden = true; play.hidden = false;
    showScore(); next();
    if (first !== true) window.scrollTo(0, 0);
  }

  inp.addEventListener("keydown", e => { if (e.key === "Enter" && !e.isComposing) { e.preventDefault(); e.stopPropagation(); act(); } });
  // Once the card is answered the field is locked without losing the focus (a read-only field would close the phone keyboard).
  inp.addEventListener("beforeinput", e => { if (answered) e.preventDefault(); });
  inp.addEventListener("input", () => { if (answered && inp.value !== locked) inp.value = locked; });
  const onKey = e => {
    if (ended && e.key === "Enter" && !e.ctrlKey && !e.metaKey && !e.altKey && !(e.target instanceof HTMLButtonElement || e.target instanceof HTMLAnchorElement)) { e.preventDefault(); restart(); }
  };
  document.addEventListener("keydown", onKey);

  X.charBar(bar, X.specialChars(m.cards.flatMap(c => [c.term].concat((c.info && c.info.alt) || []))));
  root.append(h("div", { class: "page page--study translate-page" }, head.el, play, end, live));
  restart(true);
  return () => { document.removeEventListener("keydown", onKey); };
};
