/* "Le bon mot" page of a set: one multiple-choice sentence at a time (set.exercises.quiz), instant feedback, score. Nothing is recorded in the store. */
EMF.views.quiz = function (root, params) {
  const { store, ui } = EMF, h = ui.h, id = params.id || params.setId;
  const set = store.set(id), m = set && EMF.views.exam.logic.material(set), quiz = m && m.C;
  const setHref = "#/jeu/" + encodeURIComponent(id);
  const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

  if (!quiz) {
    document.title = "Le bon mot - EMFstudy";
    root.append(h("div", { class: "page page--narrow" },
      h("a", { class: "back-link", href: set ? setHref : "#/" }, ui.icon("back"), set ? "Retour au jeu" : "Retour à la bibliothèque"),
      ui.emptyState({
        icon: "exam", title: "Pas encore de questions",
        text: set ? "Ce jeu n'a pas encore de questions « le bon mot ». Sur la page du jeu, touche « Compléter l'examen avec l'IA » pour en créer." : "Ce jeu n'existe pas (ou plus).",
        action: h("a", { class: "btn btn--primary", href: set ? setHref : "#/" }, ui.icon("back"), set ? "Retour au jeu" : "Bibliothèque"),
      })));
    return () => {};
  }

  document.title = "Le bon mot - " + set.title + " - EMFstudy";
  const lang = m.lang || null;
  let order = [], pos = 0, ok = 0, answered = false, opts = [];

  const count = h("span", { class: "quiz-count" }), score = h("span", { class: "quiz-score" });
  const question = h("p", { class: "exam-q quiz-q", lang });
  const list = h("div", { class: "quiz-opts" });
  const feedback = h("p", { class: "result quiz-feedback", role: "status", "aria-live": "polite" });
  const next = h("button", { type: "button", class: "btn btn--primary quiz-next", hidden: true, onclick: step }, "Question suivante", ui.icon("arrow-right"));

  function show() {
    const q = quiz[order[pos]];
    answered = false; next.hidden = true;
    feedback.textContent = ""; feedback.className = "result quiz-feedback";
    count.textContent = "Question " + (pos + 1) + " / " + quiz.length;
    score.textContent = ok + " / " + pos;
    question.textContent = q.q;
    opts = shuffle(q.options.map((o, i) => i)).map((i, k) => h("button", {
      type: "button", class: "exam-opt quiz-opt", lang, dataset: { i }, onclick: () => pick(i),
    }, h("span", { class: "quiz-key", "aria-hidden": "true", text: k + 1 }), String(q.options[i])));
    list.replaceChildren(...opts);
  }
  function step() {
    if (++pos >= quiz.length) { order = shuffle(quiz.map((_, i) => i)); pos = 0; ok = 0; }
    show();
    list.querySelector("button").focus();
  }
  function pick(i) {
    if (answered) return;
    answered = true;
    const q = quiz[order[pos]], a = +q.answer, right = i === a; // AI data may give the index as a string
    opts.forEach(b => {
      b.disabled = true;
      const j = +b.dataset.i;
      if (j === a) b.dataset.state = "right"; else if (j === i) b.dataset.state = "wrong";
    });
    if (right) ok++;
    feedback.replaceChildren(...(right ? ["Juste\u00a0!"] : ["Non, c'est ", h("b", { lang, text: String(q.options[a]) }), "."]));
    feedback.className = "result quiz-feedback" + (right ? " result--good" : "");
    score.textContent = ok + " / " + (pos + 1);
    next.hidden = false; next.focus();
  }
  function onKey(e) {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (!answered && /^[1-9]$/.test(e.key) && opts[+e.key - 1]) { e.preventDefault(); opts[+e.key - 1].click(); }
    else if (answered && e.key === "Enter" && !(e.target instanceof HTMLButtonElement || e.target instanceof HTMLAnchorElement)) { e.preventDefault(); step(); }
  }
  document.addEventListener("keydown", onKey);

  order = shuffle(quiz.map((_, i) => i));
  root.append(h("div", { class: "page page--study quiz-page" },
    h("a", { class: "back-link", href: setHref }, ui.icon("back"), "Retour au jeu"),
    h("header", { class: "page-head" }, h("div", { class: "page-head-text" },
      h("p", { class: "cloze-kicker", text: "Le bon mot" }),
      h("h1", { class: "page-title", text: set.title }))),
    h("section", { class: "panel quiz-panel" },
      h("div", { class: "quiz-top muted" }, count, score),
      question, list, feedback, next)));
  show();
  return () => { document.removeEventListener("keydown", onKey); };
};
