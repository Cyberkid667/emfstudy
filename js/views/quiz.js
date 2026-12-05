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
  const lang = m.lang || null, total = quiz.length;
  let order = [], pos = 0, ok = 0, answered = false, ended = false, opts = [];

  const head = ui.studyHead({ mode: "Le bon mot", title: set.title, back: setHref, exitLabel: "Quitter et revenir au jeu" });
  const live = h("div", { class: "sr-only", role: "status", "aria-live": "polite" });
  const question = h("p", { class: "quiz-q", lang });
  const list = h("div", { class: "quiz-opts", role: "group", "aria-label": "Réponses proposées" });
  const kbd = t => h("span", { class: "kbd", text: t });
  const keys = h("p", { class: "quiz-keys" });
  const mark = h("span", { class: "quiz-fb-icon" }), fbText = h("p", { class: "quiz-fb-text", "aria-hidden": "true" });
  const next = h("button", { type: "button", class: "btn btn--primary btn--lg quiz-next", onclick: step });
  const foot = h("div", { class: "quiz-foot", hidden: true }, mark, fbText, next);
  const play = h("div", { class: "quiz-play" },
    h("section", { class: "panel quiz-card", "aria-label": "Question" }, question), list, keys, foot);

  const again = h("button", { type: "button", class: "btn btn--primary btn--lg", onclick: () => restart() }, ui.icon("reset"), "Rejouer");
  const endTitle = h("h2", { class: "quiz-end-title", tabindex: "-1" }), endLine = h("p", { class: "muted quiz-end-line" });
  const stars = h("div", { class: "quiz-stars", "aria-hidden": "true" }, [1, 2, 3].map(() => h("span", { class: "quiz-star" }, ui.icon("star-fill"))));
  const end = h("section", { class: "panel panel--pop quiz-end", hidden: true },
    stars, h("img", { class: "quiz-end-img", src: "assets/emfstudy-icone.svg", alt: "", width: 96, height: 96 }),
    endTitle, endLine,
    h("div", { class: "quiz-end-actions" }, again, h("a", { class: "btn btn--lg", href: setHref }, "Retour au jeu")));

  function show() {
    const q = quiz[order[pos]];
    answered = false; foot.hidden = true;
    head.set(pos, total);
    question.textContent = q.q;
    opts = shuffle(q.options.map((o, i) => i)).map((i, k) => {
      const b = ui.choice({ key: k + 1, text: String(q.options[i]), lang, onclick: () => pick(i, b) });
      b.dataset.i = i;
      return b;
    });
    list.replaceChildren(...opts);
    keys.replaceChildren("Touches ", kbd("1"), " à ", kbd(String(opts.length)), ", ", kbd("Entrée"), " pour continuer");
    live.textContent = "";
  }
  function step() {
    if (++pos >= total) return finish();
    show();
    opts[0].focus({ preventScroll: true });
    question.parentNode.scrollIntoView({ block: "nearest" });
  }
  function pick(i, btn) {
    if (answered) return;
    answered = true;
    const q = quiz[order[pos]], a = +q.answer, right = i === a; // AI data may give the index as a string
    opts.forEach(b => ui.choiceState(b, b === btn ? (right ? "right" : "wrong") : (!right && +b.dataset.i === a) ? "answer" : "dim"));
    if (right) ok++;
    head.set(pos + 1, total);
    fbText.replaceChildren(...(right ? ["Juste\u00a0!"] : ["Non, c'est ", h("b", { lang, text: String(q.options[a]) }), "."]));
    foot.dataset.kind = right ? "right" : "wrong";
    mark.replaceChildren(ui.icon(right ? "check" : "cross"));
    next.replaceChildren(...(pos + 1 >= total ? ["Voir le résultat", ui.icon("check")] : ["Question suivante", ui.icon("arrow-right")]));
    live.textContent = right ? "Juste\u00a0!" : "Non, c'est " + q.options[a] + ".";
    foot.hidden = false;
    next.focus({ preventScroll: true });
    // Keep the right answer (or the tapped one, if lower) visible above the sticky bar.
    const goal = opts.find(b => +b.dataset.i === a);
    (goal && opts.indexOf(goal) > opts.indexOf(btn) ? goal : btn).scrollIntoView({ block: "nearest", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  }
  function finish() {
    ended = true;
    play.hidden = true; end.hidden = false;
    head.set(total, total);
    const all = ok === total, r = ok / total;
    end.classList.toggle("quiz-end--perfect", all);
    endTitle.textContent = ok + " sur " + total;
    endLine.textContent = all ? "Sans faute, bravo\u00a0!" : r >= 0.8 ? "Très bien, presque parfait\u00a0!" : r >= 0.5 ? "C'est bien parti, encore une série et ce sera mieux." : "Pas grave, ça vient en s'entraînant. Réessaie\u00a0!";
    live.textContent = "Série terminée. " + endTitle.textContent + ". " + endLine.textContent;
    endTitle.focus({ preventScroll: true });
    end.scrollIntoView({ block: "nearest" });
  }
  function restart(first) {
    order = shuffle(quiz.map((_, i) => i)); pos = 0; ok = 0; ended = false;
    end.hidden = true; play.hidden = false;
    show();
    if (first === true) return;
    opts[0].focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }
  function onKey(e) {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (!ended && !answered && /^[1-9]$/.test(e.key) && opts[+e.key - 1]) { e.preventDefault(); opts[+e.key - 1].click(); }
    else if (e.key === "Enter" && (ended || answered) && !(e.target instanceof HTMLButtonElement || e.target instanceof HTMLAnchorElement)) { e.preventDefault(); ended ? restart() : step(); }
  }
  document.addEventListener("keydown", onKey);

  root.append(h("div", { class: "page page--study quiz-page" }, head.el, play, end, live));
  restart(true);
  return () => { document.removeEventListener("keydown", onKey); };
};
