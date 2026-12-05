/* "Quel article\u00a0?" page of a set: endless one-noun-at-a-time drill, pick the right article. Material: exam.logic.material(set).B. */
EMF.views.articles = function (root, params) {
  const { store, ui } = EMF, h = ui.h, id = params.id || params.setId;
  const set = store.set(id), setHref = "#/jeu/" + encodeURIComponent(id);
  const m = set && EMF.views.exam.logic.material(set), B = m && m.B;

  if (!B) {
    document.title = "Quel article\u00a0? - EMFstudy";
    root.append(h("div", { class: "page page--narrow" },
      h("a", { class: "back-link", href: set ? setHref : "#/" }, ui.icon("back"), set ? "Retour au jeu" : "Retour à la bibliothèque"),
      ui.emptyState({
        icon: "cards", title: "Pas encore assez de noms",
        text: set ? "Il faut au moins 4 noms avec leur article." : "Ce jeu n'existe pas (ou plus).",
        action: h("a", { class: "btn btn--primary", href: set ? setHref : "#/" }, ui.icon("back"), set ? "Retour au jeu" : "Bibliothèque"),
      })));
    return () => {};
  }

  document.title = "Quel article\u00a0? - " + set.title + " - EMFstudy";
  const bare = EMF.views.exam.logic.bare, art = c => c.info.article.trim();
  let queue = [], card = null, locked = true, waiting = false, ok = 0, n = 0, streak = 0, timer = null;

  const word = h("p", { class: "art-word", id: "art-word", lang: m.lang || false });
  const def = h("p", { class: "muted art-def" });
  const btns = B.arts.map((a, i) => {
    const b = ui.choice({ key: i + 1, text: a, lang: m.lang || undefined, onclick: () => pick(i) });
    b.classList.add("art-btn"); b.dataset.art = a.toLowerCase(); b.setAttribute("aria-describedby", "art-word");
    return b;
  });
  const head = ui.studyHead({ mode: "Quel article\u00a0?", title: set.title, back: setHref, exitLabel: "Quitter et revenir au jeu" });
  const fb = h("p", { class: "art-fb", role: "status", "aria-live": "polite" });
  // Always in the layout (visibility, not display), so the page never jumps; only shown after a wrong answer.
  const nextBtn = h("button", { type: "button", class: "btn btn--primary btn--lg art-next", onclick: () => { if (waiting) next(); } }, "Suivant", ui.icon("arrow-right"));
  const score = h("span", { class: "art-ok" }), run = h("span", { class: "art-run" });

  function shuffle() {
    queue = B.cards.slice();
    for (let i = queue.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [queue[i], queue[j]] = [queue[j], queue[i]]; }
    if (queue[queue.length - 1] === card) queue.unshift(queue.pop()); // do not repeat the same noun back to back
  }
  function next() {
    if (!queue.length) shuffle();
    card = queue.pop();
    word.textContent = bare(card); word.style.setProperty("--n", Math.max(...bare(card).split(" ").map(w => w.length))); def.textContent = card.def.trim();
    fb.replaceChildren(); delete fb.dataset.kind;
    btns.forEach(b => ui.choiceState(b, null));
    // "Suivant" is about to hide: move the focus to the first article (it reads the new noun, see aria-describedby).
    if (document.activeElement === nextBtn) btns[0].focus({ preventScroll: true });
    nextBtn.classList.remove("is-on");
    locked = false; waiting = false;
  }
  function pick(i) {
    if (locked) return;
    locked = true;
    const right = B.arts.indexOf(art(card)), good = i === right;
    n++; good ? (ok++, streak++) : (streak = 0);
    score.textContent = ok + " / " + n; run.textContent = "Série\u00a0: " + streak;
    btns.forEach((b, j) => ui.choiceState(b, j === right ? (good ? "right" : "answer") : j === i ? "wrong" : "dim"));
    fb.dataset.kind = good ? "right" : "wrong";
    fb.replaceChildren(ui.icon(good ? "check" : "cross"), good ? "Juste\u00a0!" : "C'est " + art(card) + " " + bare(card));
    if (good) timer = setTimeout(next, 750);
    else { waiting = true; nextBtn.classList.add("is-on"); nextBtn.focus({ preventScroll: true }); }
  }
  const onKey = e => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const i = +e.key - 1;
    if (Number.isInteger(i) && i >= 0 && i < btns.length) pick(i);
    // Enter or Space continue even when the button has lost focus (a focused button or link does it by itself)
    else if (waiting && !e.repeat && (e.key === "Enter" || e.key === " ") && !e.target.closest("button, a, input, textarea, select")) { e.preventDefault(); next(); }
  };
  document.addEventListener("keydown", onKey);

  score.textContent = "0 / 0"; run.textContent = "Série\u00a0: 0";
  root.append(h("div", { class: "page page--study articles-page" },
    head.el,
    h("section", { class: "panel art-panel" },
      h("div", { class: "art-score" }, score, run),
      word, def,
      h("div", { class: "art-btns", role: "group", "aria-label": "Choisis l'article" }, btns),
      h("div", { class: "art-zone" }, fb, nextBtn))));
  next();
  return () => { clearTimeout(timer); document.removeEventListener("keydown", onKey); };
};
