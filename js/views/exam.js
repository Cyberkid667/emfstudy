/* Examen blanc: a timed test (15 min) drawn at random from the set, graded out of 6 with a full correction.
   Sections: A written translations, B articles, C "le bon mot" (exercises.quiz), D verbs (exercises.verbs), E one cloze text.
   A section only appears when the set has its material. Nothing is recorded in the store. */
(function () {
  const { store, ui } = EMF, h = ui.h;
  const NAMES = { A: "Traduction", B: "Articles", C: "Le bon mot", D: "Verbes", E: "Texte à trous" };

  function shuffle(list) {
    const a = list.slice();
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  }
  const str = v => (typeof v === "string" ? v.trim() : "");
  const half = n => String(Math.round(n * 2) / 2).replace(".", ",");
  // "die Freiheit" -> "Freiheit" when the card's article starts the term.
  function bare(card) {
    const a = str(card.info && card.info.article), t = card.term.trim();
    return a && t.toLowerCase().startsWith(a.toLowerCase() + " ") ? t.slice(a.length + 1).trim() : t;
  }

  // Material of each section, or null when the set does not have it.
  function material(set) {
    const cards = set.cards.filter(c => str(c.term) && str(c.def));
    const ex = set.exercises || {};
    const art = cards.filter(c => str(c.info && c.info.article));
    const arts = [...new Set(art.map(c => str(c.info.article)))];
    const quiz = (Array.isArray(ex.quiz) ? ex.quiz : []).filter(q => q && str(q.q) && Array.isArray(q.options) && q.options.length >= 2 && q.options[q.answer] != null);
    const verbs = (Array.isArray(ex.verbs) ? ex.verbs : []).filter(v => v && str(v.sentence).includes("___") && str(v.answer));
    const texts = (Array.isArray(ex.texts) ? ex.texts : []).filter(t => t && /\[[^\]]+\]/.test(str(t.text)));
    return {
      cards, lang: str(ex.lang),
      A: cards,
      B: art.length >= 4 && arts.length >= 2 ? { cards: art, arts } : null,
      C: quiz.length ? quiz : null,
      D: verbs.length ? verbs : null,
      E: texts.length ? texts : null,
    };
  }

  EMF.views.exam = function (root, params) {
    const X = EMF.exercise;
    const setId = params.id || params.setId, set = store.set(setId), back = "#/jeu/" + encodeURIComponent(setId);
    document.title = "Examen blanc - " + set.title + " - EMFstudy";
    const m = material(set);
    // Test hook: window.EMF_EXAM_SECONDS (number > 0) shortens the timer; the real test is always 15 minutes.
    const total = () => (+window.EMF_EXAM_SECONDS > 0 ? Math.round(+window.EMF_EXAM_SECONDS) : 15 * 60);

    const stage = h("div", { class: "exam-stage" });
    root.append(h("div", { class: "page page--study exam" },
      h("div", { class: "learn-top" },
        h("a", { class: "btn btn--icon learn-close", href: back, "aria-label": "Quitter et revenir au jeu", title: "Quitter" }, ui.icon("close")),
        h("div", { class: "learn-top-text" },
          h("p", { class: "learn-kicker" }, ui.icon("check"), "Examen blanc"),
          h("h1", { class: "learn-title truncate", text: set.title, title: set.title }))),
      stage));

    if (m.cards.length < 4) {
      stage.append(h("div", { class: "panel" }, ui.emptyState({
        icon: "check",
        title: "Pas encore assez de cartes",
        text: "Pour un examen blanc, il faut au moins 4 cartes avec un terme et une définition.",
        action: h("a", { class: "btn btn--primary", href: back }, ui.icon("back"), "Retour au jeu"),
      })));
      return () => {};
    }

    const n = { A: Math.min(10, m.A.length), B: m.B ? Math.min(6, m.B.cards.length) : 0, C: m.C ? Math.min(5, m.C.length) : 0, D: m.D ? Math.min(5, m.D.length) : 0, E: m.E ? 1 : 0 };
    const chars = X.specialChars(m.cards.flatMap(c => [c.term].concat((c.info && c.info.alt) || [])));
    let timer = null, end = 0, graders = [], submitted = false, box = null, clock = null;

    function intro() {
      const items = [
        "A. " + n.A + " traductions à écrire",
        n.B && "B. " + n.B + " articles (" + m.B.arts.join(" / ") + ")",
        n.C && "C. " + n.C + " phrases « le bon mot »",
        n.D && "D. " + n.D + " verbes à conjuguer",
        n.E && "E. 1 texte à trous",
      ].filter(Boolean);
      const start = h("button", { type: "button", class: "btn btn--primary btn--lg", onclick: startTest }, "Commencer le test", ui.icon("arrow-right"));
      stage.replaceChildren(h("section", { class: "panel panel--pop exam-intro" },
        h("h2", { class: "exam-h", text: "Test blanc (" + Math.round(total() / 60) + " minutes)" }),
        h("p", { text: "Un test comme à l'évaluation, avec un chrono. Les questions changent à chaque fois." }),
        h("ul", { class: "exam-list" }, items.map(t => h("li", { text: t }))),
        h("p", { class: "muted", text: "À la fin, tu as ta note indicative sur 6 et la correction." }),
        h("div", { class: "exam-actions" }, start)));
      start.focus({ preventScroll: true });
    }

    function section(key, pts) {
      const small = h("small", { text: pts ? pts + " pts" : "" });
      const el = h("section", { class: "panel exam-sec" }, h("h2", { class: "exam-h" }, key + ". " + NAMES[key], small));
      box.append(el);
      el.pts = small;
      return el;
    }
    const num = i => h("span", { class: "exam-num", text: i + "." });
    const charBar = host => { if (chars.length) { const b = h("div"); host.append(b); X.charBar(b, chars); } };
    const textInput = label => h("input", { class: "input exam-in", type: "text", autocomplete: "off", autocapitalize: "off", autocorrect: "off", spellcheck: "false", lang: m.lang || null, "aria-label": label });

    // Buttons where one choice is picked; at hand-in the right one turns green and a wrong pick red.
    function choices(row, labels, rightIndex, sec) {
      let sel = -1;
      const bs = labels.map((t, i) => h("button", { type: "button", class: "exam-opt", "aria-pressed": "false", text: t, onclick: () => {
        if (submitted) return;
        sel = i;
        bs.forEach((b, j) => b.setAttribute("aria-pressed", String(j === i)));
      } }));
      row.append(h("div", { class: "exam-opts", role: "group" }, bs));
      graders.push({ sec, max: 1, g: () => {
        bs.forEach((b, j) => { b.disabled = true; b.dataset.state = j === rightIndex ? "right" : j === sel ? "wrong" : ""; });
        return sel === rightIndex ? 1 : 0;
      } });
    }

    function build() {
      graders = []; submitted = false;
      clock = h("span", { class: "exam-clock", role: "timer", "aria-label": "Temps restant" });
      box = h("div", { class: "exam-box", "data-charscope": "" }, h("div", { class: "exam-bar" }, ui.icon("reset"), clock));

      // A: written translations: the definition is shown, the term is written.
      const A = section("A", n.A);
      shuffle(m.A).slice(0, n.A).forEach((c, i) => {
        const inp = textInput("Traduction " + (i + 1)), mark = h("p", { class: "exam-mark", "aria-live": "polite" });
        A.append(h("div", { class: "exam-row" },
          h("p", { class: "exam-q" }, num(i + 1), c.def, str(c.info && c.info.article) && h("span", { class: "exam-tip", text: " (avec article)" })),
          inp, mark));
        graders.push({ sec: "A", max: 1, g: () => {
          const r = inp.value.trim() ? X.grade(inp.value, [c.term].concat((c.info && c.info.alt) || [])) : 0;
          inp.readOnly = true;
          inp.classList.add(r ? "ok" : "bad");
          mark.dataset.state = r === 2 ? "right" : r === 1 ? "half" : "wrong";
          mark.replaceChildren(r === 2 ? "Juste ! " : r === 1 ? "Accepté, mais écris exactement : " : "Réponse : ", h("b", { text: c.term }));
          return r ? 1 : 0;
        } });
      });
      charBar(A);

      // B: which article?
      if (n.B) {
        const B = section("B", n.B);
        shuffle(m.B.cards).slice(0, n.B).forEach((c, i) => {
          const row = h("div", { class: "exam-row" },
            h("p", { class: "exam-q" }, num(i + 1), "___ " + bare(c), h("span", { class: "exam-tip", text: " (" + c.def + ")" })));
          B.append(row);
          choices(row, m.B.arts, m.B.arts.indexOf(str(c.info.article)), "B");
        });
      }

      // C: le bon mot
      if (n.C) {
        const C = section("C", n.C);
        shuffle(m.C).slice(0, n.C).forEach((q, i) => {
          const order = shuffle(q.options.map((o, j) => j));
          const row = h("div", { class: "exam-row" }, h("p", { class: "exam-q" }, num(i + 1), q.q));
          C.append(row);
          choices(row, order.map(j => String(q.options[j])), order.indexOf(q.answer), "C");
        });
      }

      // D: verbs: the ___ of the sentence becomes a blank.
      if (n.D) {
        const D = section("D", 0);
        const items = [];
        shuffle(m.D).slice(0, n.D).forEach((v, i) => {
          const p = h("p", { class: "cloze" });
          D.append(h("div", { class: "exam-row" }, h("span", { class: "exam-hint", text: [ui.commas(str(v.hint)), str(v.infinitive)].filter(Boolean).join(", ") }), p));
          items.push(...X.makeCloze(p, v.sentence.replace("___", "[" + v.answer + "]"), "exd" + i));
        });
        D.pts.textContent = items.length + " pts";
        charBar(D);
        graders.push({ sec: "D", max: items.length, g: () => X.gradeItems(items) });
      }

      // E: one cloze text, with its word bank as in the reference test.
      if (n.E) {
        const t = m.E[Math.floor(Math.random() * m.E.length)];
        const E = section("E", 0), bank = h("div", { class: "bank" }), body = h("p", { class: "cloze" });
        E.append(str(t.title) && h("p", { class: "exam-title", text: t.title }), bank, body);
        const items = X.makeCloze(body, t.text, "exe");
        X.makeBank(bank, items);
        E.pts.textContent = items.length + " pts";
        charBar(E);
        graders.push({ sec: "E", max: items.length, g: () => X.gradeItems(items) });
      }

      box.append(h("div", { class: "exam-actions exam-submit" },
        h("button", { type: "button", class: "btn btn--primary btn--lg", onclick: () => submit(false) }, ui.icon("check"), "Rendre le test")));
      stage.replaceChildren(box);
    }

    function tick() {
      const left = Math.max(0, Math.round((end - Date.now()) / 1000));
      clock.textContent = String(Math.floor(left / 60)).padStart(2, "0") + ":" + String(left % 60).padStart(2, "0");
      clock.classList.toggle("low", left <= 120);
      if (left <= 0) submit(true);
    }

    function submit(timeUp) {
      if (submitted) return;
      submitted = true;
      clearInterval(timer);
      const per = {};
      let pts = 0, max = 0;
      graders.forEach(g => { const p = g.g(); pts += p; max += g.max; per[g.sec] = per[g.sec] || [0, 0]; per[g.sec][0] += p; per[g.sec][1] += g.max; });
      const note = max ? Math.round((pts / max * 5 + 1) * 2) / 2 : 1;
      const used = Math.min(total(), total() - Math.max(0, Math.round((end - Date.now()) / 1000)));
      const again = h("button", { type: "button", class: "btn btn--primary btn--lg", onclick: startTest }, ui.icon("reset"), "Refaire un test");
      const head = h("p", { class: "exam-grade-kicker", tabindex: "-1", text: (timeUp ? "Temps écoulé" : "Test rendu") + " (" + Math.floor(used / 60) + " min " + (used % 60) + " s)" });
      box.querySelector(".exam-bar").remove();
      box.querySelector(".exam-submit").remove();
      box.prepend(h("section", { class: "exam-grade", "aria-label": "Résultat" },
        head,
        h("span", { class: "exam-grade-note", text: note.toFixed(1).replace(".", ",") }),
        h("p", null, h("b", { text: half(pts) + " / " + max + " points" }), " (note indicative sur 6)"),
        h("div", { class: "exam-grade-rows" }, Object.keys(per).map(k => h("span", { text: NAMES[k] + " : " + half(per[k][0]) + " / " + per[k][1] }))),
        h("div", { class: "exam-actions" }, again, h("a", { class: "btn btn--lg", href: back }, "Retour au jeu"))));
      window.scrollTo(0, 0);
      head.focus({ preventScroll: true });
    }

    function startTest() {
      build();
      end = Date.now() + total() * 1000;
      clearInterval(timer);
      timer = setInterval(tick, 1000);
      tick();
      window.scrollTo(0, 0);
      const first = box.querySelector("input");
      if (first) first.focus({ preventScroll: true });
    }

    // iPhone with the keyboard open: the page pans inside the layout viewport and sticky bars slide off the top.
    // --vv-top tells the timer where the visible top is (see .exam-bar). Read on every frame: the viewport's own
    // scroll events come late or not at all on iOS, and a stale value left the timer in the middle of the screen.
    const vv = window.visualViewport, rootEl = document.documentElement;
    let raf = 0, vvTop = 0;
    function follow() {
      raf = requestAnimationFrame(follow);
      const t = Math.max(0, Math.round(vv.offsetTop));
      if (t !== vvTop) rootEl.style.setProperty("--vv-top", (vvTop = t) + "px");
    }
    if (vv) follow();

    intro();
    return () => { clearInterval(timer); submitted = true; cancelAnimationFrame(raf); rootEl.style.removeProperty("--vv-top"); };
  };

  EMF.views.exam.logic = { material, bare };
})();
