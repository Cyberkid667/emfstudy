/* "Quel article\u00a0?" page of a set: endless one-noun-at-a-time drill, pick the right article. Material: exam.logic.material(set).B. */
EMF.views.articles = function (root, params) {
  const { store, ui } = EMF, h = ui.h, id = params.id || params.setId;
  const set = store.set(id), setHref = "#/jeu/" + encodeURIComponent(id);
  const m = set && EMF.views.exam.logic.material(set), B = m && m.B;

  if (!B) {
    document.title = "Quel article ? - EMFstudy";
    root.append(h("div", { class: "page page--narrow" },
      h("a", { class: "back-link", href: set ? setHref : "#/" }, ui.icon("back"), set ? "Retour au jeu" : "Retour à la bibliothèque"),
      ui.emptyState({
        icon: "cards", title: "Pas encore assez de noms",
        text: set ? "Il faut au moins 4 noms avec leur article." : "Ce jeu n'existe pas (ou plus).",
        action: h("a", { class: "btn btn--primary", href: set ? setHref : "#/" }, ui.icon("back"), set ? "Retour au jeu" : "Bibliothèque"),
      })));
    return () => {};
  }

  document.title = "Quel article ? - " + set.title + " - EMFstudy";
  const bare = EMF.views.exam.logic.bare, art = c => c.info.article.trim();
  let queue = [], card = null, locked = true, ok = 0, n = 0, streak = 0, timer = null;

  const word = h("p", { class: "art-word", lang: m.lang || false });
  const def = h("p", { class: "muted art-def" });
  const btns = B.arts.map((a, i) => h("button", {
    type: "button", class: "art-btn", dataset: { art: a.toLowerCase() }, onclick: () => pick(i),
  }, h("span", { class: "kbd", "aria-hidden": "true", text: i + 1 }), a));
  const fb = h("p", { class: "result art-fb", role: "status", "aria-live": "polite" });
  const score = h("span", { class: "art-ok" }), run = h("span", { class: "art-run" });

  function shuffle() {
    queue = B.cards.slice();
    for (let i = queue.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [queue[i], queue[j]] = [queue[j], queue[i]]; }
    if (queue[queue.length - 1] === card) queue.unshift(queue.pop()); // do not repeat the same noun back to back
  }
  function next() {
    if (!queue.length) shuffle();
    card = queue.pop();
    word.textContent = bare(card); def.textContent = card.def.trim();
    fb.textContent = ""; fb.className = "result art-fb";
    btns.forEach(b => { b.removeAttribute("aria-disabled"); delete b.dataset.state; });
    locked = false;
  }
  function pick(i) {
    if (locked) return;
    locked = true;
    const right = B.arts.indexOf(art(card)), good = i === right;
    n++; good ? (ok++, streak++) : (streak = 0);
    score.textContent = ok + " / " + n; run.textContent = "Série : " + streak;
    btns.forEach(b => b.setAttribute("aria-disabled", "true")); // not disabled: keeps keyboard focus
    btns[right].dataset.state = "right";
    if (!good) btns[i].dataset.state = "wrong";
    fb.textContent = (good ? "Juste ! " : "C'est ") + art(card) + " " + bare(card);
    fb.className = "result art-fb" + (good ? " result--good" : "");
    timer = setTimeout(next, good ? 750 : 1500);
  }
  const onKey = e => {
    const i = +e.key - 1;
    if (!e.ctrlKey && !e.metaKey && !e.altKey && Number.isInteger(i) && i >= 0 && i < btns.length) pick(i);
  };
  document.addEventListener("keydown", onKey);

  score.textContent = "0 / 0"; run.textContent = "Série : 0";
  root.append(h("div", { class: "page page--study articles-page" },
    h("a", { class: "back-link", href: setHref }, ui.icon("back"), "Retour au jeu"),
    h("header", { class: "page-head" }, h("div", { class: "page-head-text" },
      h("p", { class: "cloze-kicker", text: "Quel article\u00a0?" }),
      h("h1", { class: "page-title", text: set.title }))),
    h("section", { class: "panel art-panel" },
      h("div", { class: "art-score" }, score, run),
      word, def,
      h("div", { class: "art-btns", role: "group", "aria-label": "Choisis l'article", lang: m.lang || false }, btns),
      fb)));
  next();
  return () => { clearTimeout(timer); document.removeEventListener("keydown", onKey); };
};
