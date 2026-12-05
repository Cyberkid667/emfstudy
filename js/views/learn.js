/* Learn mode: multiple-choice rounds of up to 7 cards that are not mastered yet.
   A missed card comes back later in the same round until it is answered right once.
   Pure round logic is exposed as EMF.views.learn.logic for tests. */
(function () {
  const { store, ui } = EMF, h = ui.h;
  const ROUND = 7, AUTO_NEXT = 900;
  const PRAISE = ["Bravo\u00a0!", "Exact\u00a0!", "Bien joué\u00a0!", "Parfait\u00a0!", "Excellent\u00a0!", "Yes\u00a0!"];

  const usable = cards => cards.filter(c => c.term && c.def);
  // With 2 different definitions among the usable cards, every card gets at least one distinct distractor.
  const playable = cards => { const u = usable(cards); return u.length >= 2 && new Set(u.map(c => c.def)).size >= 2; };

  function shuffle(list, rand = Math.random) {
    const a = list.slice();
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  }

  // "En cours" first (oldest lastSeen first), then "nouvelles" in set order. Mastered cards are left out.
  function buildRound(cards, size = ROUND) {
    const u = usable(cards);
    const learning = u.filter(c => c.stats.level === 1).sort((a, b) => (a.stats.lastSeen || 0) - (b.stats.lastSeen || 0));
    return learning.concat(u.filter(c => !c.stats.level)).slice(0, size).map(c => c.id);
  }

  // Right answer + up to 3 distractors from other cards, all with distinct texts, shuffled.
  // Definitions of cards with the same term are never distractors: they would be right too.
  function buildChoices(card, cards, rand = Math.random) {
    const seen = new Set([card.def].concat(usable(cards).filter(c => c.term === card.term).map(c => c.def))), wrong = [];
    for (const c of shuffle(usable(cards), rand)) if (!seen.has(c.def)) { seen.add(c.def); wrong.push(c.def); }
    const list = [{ text: card.def, correct: true }].concat(wrong.slice(0, 3).map(text => ({ text, correct: false })));
    return shuffle(list, rand);
  }

  // The missed card comes back after 2 other questions when the queue allows it.
  function requeue(queue, id) { const q = queue.slice(); q.splice(Math.min(2, q.length), 0, id); return q; }

  const plural = (n, word) => n + " " + word + (n > 1 ? "s" : "");
  const kbd = text => h("span", { class: "kbd", text });

  EMF.views.learn = function (root, { setId }) {
    const set = store.set(setId), back = "#/jeu/" + encodeURIComponent(setId);
    document.title = "Apprendre - " + set.title + " - EMFstudy";

    let alive = true, timer = null, round = 0, queue = [], roundIds = [], results = new Map(), q = null;
    const live = h("p", { class: "sr-only", "aria-live": "polite" });
    const bar = h("div", { class: "learn-bar" });
    const roundBadge = h("span", { class: "badge badge--primary learn-round", hidden: true });
    const stage = h("div", { class: "learn-stage" });

    root.append(h("div", { class: "page page--study learn" },
      h("div", { class: "learn-top" },
        h("a", { class: "btn btn--icon learn-close", href: back, "aria-label": "Quitter et revenir au jeu", title: "Quitter" }, ui.icon("close")),
        h("div", { class: "learn-top-text" },
          h("p", { class: "learn-kicker" }, ui.icon("learn"), "Apprendre"),
          h("h1", { class: "learn-title truncate", text: set.title, title: set.title })),
        roundBadge),
      bar, stage, live));

    function refreshBar() {
      const p = store.progress(setId);
      bar.replaceChildren(
        ui.progressBar(p),
        h("div", { class: "legend" },
          h("span", { class: "legend-item" }, h("span", { class: "dot dot--2" }), plural(p.mastered, "maîtrisée")),
          h("span", { class: "legend-item" }, h("span", { class: "dot dot--1" }), p.learning + " en cours"),
          h("span", { class: "legend-item" }, h("span", { class: "dot dot--0" }), plural(p.fresh, "nouvelle"))));
      bar.firstChild.classList.add("progress--lg");
    }

    function show(el, focusEl) {
      clearTimeout(timer);
      stage.replaceChildren(el);
      window.scrollTo(0, 0);
      if (focusEl) focusEl.focus({ preventScroll: true });
    }

    function start() {
      const cards = store.set(setId).cards;
      if (!playable(cards)) return showEmpty(cards);
      queue = buildRound(cards);
      if (!queue.length) return showDone();
      round++;
      roundIds = queue.slice();
      results = new Map(); // cardId -> true when right at the first try in this round
      roundBadge.textContent = "Manche " + round;
      roundBadge.hidden = false;
      next();
    }

    function next() {
      q = null;
      const id = queue.shift();
      if (id === undefined) return showSummary();
      const cards = store.set(setId).cards;
      ask(cards.find(c => c.id === id), cards);
    }

    function ask(card, cards) {
      const cur = { card, choices: buildChoices(card, cards), answered: false };
      cur.btns = cur.choices.map((c, i) => h("button", { type: "button", class: "learn-choice", onclick: () => answer(cur, i) },
        h("span", { class: "learn-key", "aria-hidden": "true", text: i + 1 }),
        h("span", { class: "learn-choice-text", text: c.text })));
      cur.feedback = h("div", { class: "learn-feedback", hidden: true });
      q = cur;

      const done = roundIds.length - new Set(queue.concat(card.id)).size;
      const card$ = h("div", { class: "panel panel--pop learn-card", tabindex: "-1", "aria-labelledby": "learn-term" },
        h("div", { class: "learn-card-meta" },
          h("span", { class: "learn-label", text: "Terme" }),
          results.has(card.id) && h("span", { class: "badge badge--accent" }, ui.icon("reset"), "On réessaie"),
          h("span", { class: "learn-count" }, ui.icon("check"), done + " / " + roundIds.length,
            h("span", { class: "sr-only", text: " réussies dans cette manche" }))),
        h("p", { class: "learn-term", id: "learn-term", text: card.term }));

      show(h("section", { class: "learn-q", "aria-label": "Question" },
        card$,
        h("p", { class: "learn-ask", text: "Choisis la bonne définition" }),
        h("div", { class: "learn-choices", role: "group", "aria-label": "Définitions proposées" }, cur.btns),
        h("p", { class: "learn-hint" }, "Astuce : ", kbd("1"), "–", kbd(String(cur.choices.length)), " pour répondre, ", kbd("Entrée"), " pour continuer."),
        cur.feedback), card$);
    }

    function answer(cur, i) {
      if (cur !== q || cur.answered) return;
      cur.answered = true;
      const ok = cur.choices[i].correct, id = cur.card.id;
      store.recordAnswer(setId, id, ok);
      if (!results.has(id)) results.set(id, ok);
      if (!ok) queue = requeue(queue, id);

      cur.btns.forEach((b, j) => {
        const state = j === i ? (ok ? "right" : "wrong") : cur.choices[j].correct ? "answer" : "dim";
        b.dataset.state = state;
        b.setAttribute("aria-disabled", "true");
        if (state === "wrong") b.append(h("span", { class: "learn-tag" }, ui.icon("cross"), "Ta réponse"));
        else if (state !== "dim") b.append(h("span", { class: "learn-tag" }, ui.icon("check"), "Bonne réponse"));
      });

      const word = ok ? PRAISE[Math.floor(Math.random() * PRAISE.length)] : "Pas tout à fait…";
      const cont = h("button", { type: "button", class: "btn btn--primary btn--lg learn-next", onclick: () => { if (cur === q) next(); } },
        "Continuer", ui.icon("arrow-right"));
      cur.feedback.dataset.kind = ok ? "right" : "wrong";
      cur.feedback.replaceChildren(
        h("span", { class: "learn-feedback-icon" }, ui.icon(ok ? "check" : "cross")),
        h("div", { class: "learn-feedback-text" },
          h("strong", { text: word }),
          h("span", { text: ok ? "Bonne réponse, on enchaîne." : "La bonne réponse est en vert. Cette carte va revenir." })),
        cont);
      cur.feedback.hidden = false;
      live.textContent = ok ? word + " Bonne réponse." : "Faux. La bonne réponse était : " + cur.card.def;
      refreshBar();
      cont.focus({ preventScroll: true });
      // Keep the right answer visible above the sticky feedback bar.
      cur.btns[cur.choices.findIndex(c => c.correct)].scrollIntoView({ block: "nearest", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
      if (ok) timer = setTimeout(() => { if (cur === q) next(); }, AUTO_NEXT);
    }

    function showSummary() {
      const cards = store.set(setId).cards;
      if (!buildRound(cards).length) return showDone();
      const term = id => cards.find(c => c.id === id).term;
      const first = roundIds.filter(id => results.get(id)), retried = roundIds.filter(id => !results.get(id));
      const p = store.progress(setId);
      const col = (iconName, title, ids, empty) => h("div", { class: "learn-sum-col" },
        h("h3", { class: "learn-sum-title" }, ui.icon(iconName), title + " (" + ids.length + ")"),
        ids.length ? h("ul", { class: "learn-sum-list" }, ids.map(id => h("li", { text: term(id) }))) : h("p", { class: "muted", text: empty }));
      const cont = h("button", { type: "button", class: "btn btn--accent btn--lg", onclick: start }, "Continuer", ui.icon("arrow-right"));
      const title = h("h2", { class: "learn-sum-head", tabindex: "-1", text: "Manche " + round + " terminée\u00a0!" });
      show(h("section", { class: "panel panel--pop learn-sum" },
        title,
        h("p", { class: "muted", text: first.length + " sur " + roundIds.length + " du premier coup." }),
        h("div", { class: "learn-sum-cols" },
          col("check", "Du premier coup", first, "Aucune cette fois, ça viendra\u00a0!"),
          col("reset", "Avec un deuxième essai", retried, "Aucune, sans faute\u00a0!")),
        h("div", { class: "learn-sum-progress" },
          h("p", { class: "learn-sum-percent" }, h("strong", { text: p.percent + " %" }), " du jeu maîtrisé"),
          ui.progressBar(p),
          ui.tags([plural(p.mastered, "maîtrisée"), p.learning + " en cours", plural(p.fresh, "nouvelle")])),
        h("div", { class: "learn-actions" },
          h("a", { class: "btn btn--lg", href: back }, "Terminer"),
          cont)), cont);
      live.textContent = "Manche " + round + " terminée. " + first.length + " sur " + roundIds.length + " du premier coup.";
    }

    function showDone() {
      roundBadge.hidden = true;
      const n = usable(store.set(setId).cards).length;
      const title = h("h2", { class: "learn-done-title", tabindex: "-1", text: "Tu maîtrises tout ce jeu\u00a0!" });
      const restart = () => ui.confirm({
        title: "Tout recommencer\u00a0?",
        message: "La progression de ce jeu repart à zéro. Tes étoiles sont gardées.",
        confirmLabel: "Recommencer", danger: true,
      }).then(ok => {
        if (!ok || !alive) return;
        store.resetProgress(setId);
        round = 0;
        refreshBar();
        start();
      });
      show(h("section", { class: "panel panel--pop learn-done" },
        h("div", { class: "learn-mascot-wrap" },
          [1, 2, 3, 4].map(i => h("span", { class: "learn-spark learn-spark--" + i }, ui.icon("star-fill"))),
          h("img", { class: "learn-mascot", src: "assets/emfstudy-icone.svg", alt: "", width: "132", height: "132" })),
        title,
        h("p", { class: "muted", text: (n > 1 ? "Les " + n + " cartes sont maîtrisées." : "La carte est maîtrisée.") + " Chapeau\u00a0!" }),
        h("div", { class: "learn-actions" },
          h("button", { type: "button", class: "btn btn--lg", onclick: restart }, ui.icon("reset"), "Tout recommencer"),
          h("a", { class: "btn btn--primary btn--lg", href: back }, "Retour au jeu"))), title);
      live.textContent = "Tu maîtrises tout ce jeu\u00a0!";
    }

    function showEmpty(cards) {
      roundBadge.hidden = true;
      show(h("div", { class: "panel learn-empty" }, ui.emptyState({
        icon: "learn",
        title: "Pas encore de quoi apprendre",
        text: usable(cards).length < 2
          ? "Pour te poser des questions à choix, il faut au moins 2 cartes avec un terme et une définition."
          : "Toutes tes cartes ont la même définition : impossible de proposer des choix différents. Ajoute ou modifie des cartes.",
        action: h("a", { class: "btn btn--primary", href: back + "/modifier" }, ui.icon("plus"), "Ajouter des cartes"),
      })));
    }

    function onKey(e) {
      if (!q || e.ctrlKey || e.metaKey || e.altKey || document.querySelector("dialog[open]")) return;
      if (!q.answered && /^[1-4]$/.test(e.key) && +e.key <= q.choices.length) {
        e.preventDefault();
        answer(q, +e.key - 1);
      } else if (q.answered && e.key === "Enter" && !e.repeat && !e.target.closest("button, a")) {
        // On a focused button, Enter already clicks it.
        e.preventDefault();
        next();
      }
    }

    document.addEventListener("keydown", onKey);
    refreshBar();
    start();
    return () => { alive = false; clearTimeout(timer); document.removeEventListener("keydown", onKey); };
  };

  EMF.views.learn.logic = { usable, playable, buildRound, buildChoices, requeue };
})();
