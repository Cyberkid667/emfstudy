/* Examen blanc: a timed test (15 min) drawn at random from the set, graded out of 6 with a full correction.
   Sections: A written translations, B articles, C "le bon mot" (exercises.quiz), D verbs (exercises.verbs), E one cloze text.
   A section only appears when the set has its material. Nothing is recorded in the store.
   Header = ui.studyHead (answered questions / total), sticky bar = timer + links to the sections, result block on top after hand-in. */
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

  // Correction line under a question: icon + words (never the colour alone), then the right answer.
  const LEAD = { right: "Juste\u00a0!", half: "Presque (point compté), écris exactement\u00a0:", wrong: "Faux, la bonne réponse\u00a0:", empty: "Sans réponse, la bonne réponse\u00a0:" };
  const MARK = { right: "check", half: "alert", wrong: "cross", empty: "cross" };

  EMF.views.exam = function (root, params) {
    const X = EMF.exercise;
    const setId = params.id || params.setId, set = store.set(setId), back = "#/jeu/" + encodeURIComponent(setId);
    document.title = "Examen blanc - " + set.title + " - EMFstudy";
    const m = material(set), lang = m.lang || null;
    // Test hook: window.EMF_EXAM_SECONDS (number > 0) shortens the timer; the real test is always 15 minutes.
    const total = () => (+window.EMF_EXAM_SECONDS > 0 ? Math.round(+window.EMF_EXAM_SECONDS) : 15 * 60);
    const smooth = () => (matchMedia("(prefers-reduced-motion: no-preference)").matches ? "smooth" : "auto");

    const head = ui.studyHead({ mode: "Examen blanc", title: set.title, back, exitLabel: "Quitter et revenir au jeu" });
    const stage = h("div", { class: "exam-stage" });
    root.append(h("div", { class: "page page--study exam" }, head.el, stage));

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
    // qs: one entry per question (field, choice group or blank) for the counter and the hand-in check.
    let timer = null, end = 0, graders = [], qs = [], secs = [], submitted = false, warned = false, box = null, bar = null, clock = null, dlg = null;
    const running = () => !!timer && !submitted;
    const count = () => head.set(qs.filter(q => q.done()).length, qs.length);

    // ui.confirm, remembering its dialog so the end of the time can close it.
    function ask(opts) {
      const p = ui.confirm(opts);
      dlg = [...document.querySelectorAll("dialog[open]")].pop() || null;
      return p.then(ok => { dlg = null; return ok; });
    }
    function closeAsk() { if (dlg && dlg.open) dlg.close("cancel"); dlg = null; }

    // The cross: leaving during the test loses the answers, so it asks first.
    head.el.querySelector("a").addEventListener("click", e => {
      if (!running()) return;
      e.preventDefault();
      ask({ title: "Quitter le test\u00a0?", message: "Le chrono s'arrête et tes réponses sont perdues.", confirmLabel: "Quitter", danger: true })
        .then(ok => { if (ok) ui.go(back); });
    });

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
      const title = h("h2", { class: "exam-h", tabindex: "-1" }, key + ". " + NAMES[key], small);
      const el = h("section", { class: "panel exam-sec" }, title);
      box.append(el);
      el.pts = small;
      secs.push({ key, el, title });
      return el;
    }
    const num = i => h("span", { class: "exam-num", text: i + "." });
    const charBar = host => { if (chars.length) { const b = h("div"); host.append(b); X.charBar(b, chars); } };
    const textInput = labelId => h("input", { class: "input exam-in", type: "text", autocomplete: "off", autocapitalize: "off", autocorrect: "off", spellcheck: "false", lang, "aria-labelledby": labelId });
    const markEl = id => h("p", { class: "exam-mark", id: id + "-m" });
    function say(mark, state, term) {
      mark.dataset.state = state;
      mark.replaceChildren(h("span", { class: "exam-mark-icon" }, ui.icon(MARK[state])),
        h("span", null, LEAD[state], state !== "right" && [" ", h("b", { lang, text: term })]));
    }

    // Buttons where one choice is picked; at hand-in: right pick green + check, wrong pick red + cross, the right one shown.
    function choices(row, qid, labels, rightIndex, sec) {
      let sel = -1;
      const mark = markEl(qid);
      const bs = labels.map((t, i) => h("button", { type: "button", class: "exam-opt", "aria-pressed": "false", onclick: () => {
        if (submitted) return;
        sel = i;
        bs.forEach((b, j) => b.setAttribute("aria-pressed", String(j === i)));
        count();
      } }, h("span", { lang, text: t })));
      const group = h("div", { class: "exam-opts", role: "group", "aria-labelledby": qid }, bs);
      row.append(group, mark);
      qs.push({ done: () => sel > -1, el: bs[0] });
      graders.push({ sec, max: 1, g: () => {
        bs.forEach((b, j) => {
          const st = j === rightIndex ? (j === sel ? "right" : "answer") : j === sel ? "wrong" : "";
          b.setAttribute("aria-disabled", "true"); // not disabled: keeps the focus and stays readable
          if (!st) return;
          b.dataset.state = st;
          b.prepend(ui.icon(st === "wrong" ? "cross" : "check"));
          b.append(h("span", { class: "sr-only", text: st === "wrong" ? ", ta réponse, fausse" : st === "right" ? ", ta réponse, juste" : ", bonne réponse" }));
        });
        say(mark, sel === rightIndex ? "right" : sel < 0 ? "empty" : "wrong", labels[rightIndex]);
        group.setAttribute("aria-describedby", mark.id);
        return sel === rightIndex ? 1 : 0;
      } });
    }

    // Blanks (D, E): one question each; an empty one is marked "Sans réponse" in the blank itself.
    function blanks(items, sec) {
      items.forEach(it => qs.push({ done: () => !!it.inp.value.trim(), el: it.inp }));
      graders.push({ sec, max: items.length, g: () => {
        const ok = X.gradeItems(items);
        items.forEach(it => {
          // Right but for an accent: the point counts (as before) but it says "Presque" in orange with the exact spelling, as in A.
          if (it.inp.value.trim() && X.grade(it.inp.value, it.ans) === 1) {
            const mk = it.wrap.querySelector(".bw-mark"), fid = it.inp.id + "-fix";
            it.inp.classList.replace("ok", "half");
            mk.replaceChildren(ui.icon("alert"), h("span", { class: "sr-only", text: "Presque" }));
            it.wrap.append(h("span", { class: "fix", id: fid }, ui.icon("alert"), "Presque, écris\u00a0: ", h("b", { lang, text: it.ans[0] })));
            it.inp.setAttribute("aria-describedby", mk.id + " " + fid);
          }
          // gradeItems replaces aria-describedby (mark and fix): the verb label is added back in front.
          if (it.hid) it.inp.setAttribute("aria-describedby", it.hid + " " + it.inp.getAttribute("aria-describedby"));
          if (it.inp.value.trim()) return;
          it.inp.value = "";
          it.inp.placeholder = "Sans réponse";
          it.inp.style.width = Math.max(parseFloat(it.inp.style.width) || 0, 14) + "ch";
          const sr = it.wrap.querySelector(".bw-mark .sr-only");
          if (sr) sr.textContent = "Sans réponse";
        });
        return ok;
      } });
    }

    function build() {
      graders = []; qs = []; secs = []; submitted = false;
      clock = h("span", { class: "exam-clock", role: "timer", "aria-label": "Temps restant" });
      bar = h("div", { class: "exam-bar" }, clock);
      box = h("div", { class: "exam-box", "data-charscope": "" }, bar);

      // A: written translations: the definition is shown, the term is written.
      const A = section("A", n.A);
      shuffle(m.A).slice(0, n.A).forEach((c, i) => {
        const qid = "exa" + i, inp = textInput(qid), mark = markEl(qid);
        A.append(h("div", { class: "exam-row" },
          h("p", { class: "exam-q", id: qid }, num(i + 1), c.def, str(c.info && c.info.article) && h("span", { class: "exam-tip", text: " (avec article)" })),
          inp, mark));
        qs.push({ done: () => !!inp.value.trim(), el: inp });
        graders.push({ sec: "A", max: 1, g: () => {
          const r = inp.value.trim() ? X.grade(inp.value, [c.term].concat((c.info && c.info.alt) || [])) : 0;
          inp.readOnly = true;
          inp.dataset.state = !inp.value.trim() ? "empty" : r === 2 ? "right" : r === 1 ? "half" : "wrong";
          say(mark, inp.dataset.state, c.term);
          inp.setAttribute("aria-describedby", mark.id);
          return r ? 1 : 0;
        } });
      });
      charBar(A);

      // B: which article?
      if (n.B) {
        const B = section("B", n.B);
        shuffle(m.B.cards).slice(0, n.B).forEach((c, i) => {
          const qid = "exb" + i;
          const row = h("div", { class: "exam-row" },
            h("p", { class: "exam-q", id: qid }, num(i + 1), "___ " + bare(c), h("span", { class: "exam-tip", text: " (" + c.def + ")" })));
          B.append(row);
          choices(row, qid, m.B.arts, m.B.arts.indexOf(str(c.info.article)), "B");
        });
      }

      // C: le bon mot
      if (n.C) {
        const C = section("C", n.C);
        shuffle(m.C).slice(0, n.C).forEach((q, i) => {
          const qid = "exc" + i, order = shuffle(q.options.map((o, j) => j));
          const row = h("div", { class: "exam-row" }, h("p", { class: "exam-q", id: qid }, num(i + 1), q.q));
          C.append(row);
          choices(row, qid, order.map(j => String(q.options[j])), order.indexOf(q.answer), "C");
        });
      }

      // D: verbs: the ___ of the sentence becomes a blank, the tense / person / infinitive is a label above (as in Conjugaison).
      if (n.D) {
        const D = section("D", 0);
        const items = [];
        shuffle(m.D).slice(0, n.D).forEach((v, i) => {
          const p = h("p", { class: "cloze", lang });
          const made = X.makeCloze(p, v.sentence.replace("___", "[" + v.answer + "]"), "exd" + i);
          const tense = ui.commas(str(v.hint)), inf = str(v.infinitive), hid = "exd" + i + "-hint";
          if (tense || inf) made.forEach(it => { it.hid = hid; it.inp.setAttribute("aria-describedby", hid); });
          items.push(...made);
          D.append(h("div", { class: "exam-row" },
            h("div", { class: "verbs-head" },
              h("span", { class: "verbs-num", "aria-hidden": "true", text: i + 1 }),
              (tense || inf) && h("span", { class: "verbs-hint", id: hid },
                tense && h("span", { class: "verbs-tense", lang, text: tense }),
                inf && h("span", { class: "verbs-inf" }, "Infinitif\u00a0: ", h("b", { lang, text: inf })))),
            p));
        });
        D.pts.textContent = items.length + " pts";
        charBar(D);
        blanks(items, "D");
      }

      // E: one cloze text, with its word bank as in the reference test.
      if (n.E) {
        const t = m.E[Math.floor(Math.random() * m.E.length)];
        const E = section("E", 0), bank = h("div", { class: "bank" }), body = h("p", { class: "cloze", lang });
        E.append(str(t.title) && h("p", { class: "exam-title", text: t.title }), bank, body);
        const items = X.makeCloze(body, t.text, "exe");
        X.makeBank(bank, items);
        E.pts.textContent = items.length + " pts";
        charBar(E);
        blanks(items, "E");
      }

      // Links to the sections, in the sticky bar next to the timer.
      if (secs.length > 1) bar.append(h("nav", { class: "exam-jump", "aria-label": "Parties du test" }, secs.map(s =>
        h("button", { type: "button", text: s.key, "aria-label": "Partie " + s.key + ", " + NAMES[s.key], onclick: () => {
          s.el.scrollIntoView({ block: "start", behavior: smooth() });
          s.title.focus({ preventScroll: true });
        } }))));

      box.append(h("div", { class: "exam-actions exam-submit" },
        h("button", { type: "button", class: "btn btn--primary btn--lg", onclick: askSubmit }, ui.icon("check"), "Rendre le test")));
      box.addEventListener("input", count);
      stage.replaceChildren(box);
    }

    function tick() {
      const left = Math.max(0, Math.round((end - Date.now()) / 1000));
      clock.textContent = String(Math.floor(left / 60)).padStart(2, "0") + ":" + String(left % 60).padStart(2, "0");
      bar.classList.toggle("is-low", left <= 120);
      if (left <= 0) return submit(true); // first: a tick late by more than 2 minutes (phone asleep) gives no warning over the result
      if (left <= 120 && !warned) { warned = true; warn(); }
    }
    // "Plus que 2 minutes": a neutral alert icon instead of the green check of an "ok" toast.
    function warn() {
      ui.toast("Plus que 2 minutes");
      const t = document.querySelector(".toast-zone > .toast:last-child");
      if (!t) return;
      const i = ui.icon("alert");
      i.classList.add("toast-icon");
      t.firstChild.replaceWith(i);
      t.classList.add("exam-toast");
    }

    async function askSubmit() {
      if (!running()) return;
      const k = qs.filter(q => !q.done()).length;
      const ok = await ask({
        title: "Rendre le test\u00a0?",
        message: !k ? "Tu ne pourras plus changer tes réponses."
          : k > 1 ? "Il reste " + k + " questions sans réponse, elles comptent comme fausses." : "Il reste 1 question sans réponse, elle compte comme fausse.",
        confirmLabel: "Rendre",
      });
      if (ok) return submit(false);
      const first = running() && qs.find(q => !q.done());
      if (first) { first.el.focus({ preventScroll: true }); first.el.scrollIntoView({ block: "center", behavior: smooth() }); }
    }

    function submit(timeUp) {
      if (submitted) return;
      submitted = true;
      clearInterval(timer); timer = null;
      closeAsk(); // time up with a question open: it closes and its late answer does nothing
      const per = {};
      let pts = 0, max = 0;
      graders.forEach(g => { const p = g.g(); pts += p; max += g.max; per[g.sec] = per[g.sec] || [0, 0]; per[g.sec][0] += p; per[g.sec][1] += g.max; });
      const note = max ? Math.round((pts / max * 5 + 1) * 2) / 2 : 1;
      const used = Math.min(total(), total() - Math.max(0, Math.round((end - Date.now()) / 1000)));
      const great = note >= 5.5;
      const line = great ? "Excellent travail, bravo\u00a0!" : note >= 4.5 ? "Très bien, il reste quelques détails à revoir."
        : note >= 4 ? "C'est suffisant. Relis la correction pour gagner des points." : "Pas encore suffisant. Relis la correction, puis refais un test.";
      const again = h("button", { type: "button", class: "btn btn--primary btn--lg", onclick: startTest }, ui.icon("reset"), "Refaire un test");
      const title = h("h2", { class: "exam-grade-title", id: "exam-grade-title", tabindex: "-1", "aria-describedby": "exam-grade-line", text: note.toFixed(1).replace(".", ",") + " sur 6" });
      const res = h("section", { class: "panel panel--pop exam-grade", "aria-labelledby": "exam-grade-title" },
        great
          ? h("div", { class: "learn-mascot-wrap" },
            [1, 2, 3, 4].map(i => h("span", { class: "learn-spark learn-spark--" + i }, ui.icon("star-fill"))),
            h("img", { class: "learn-mascot", src: "assets/emfstudy-icone.svg", alt: "", width: "132", height: "132" }))
          : h("img", { class: "exam-mascot", src: "assets/emfstudy-icone.svg", alt: "", width: "96", height: "96" }),
        h("p", { class: "exam-grade-kicker", text: (timeUp ? "Temps écoulé" : "Test rendu") + " (" + Math.floor(used / 60) + " min " + (used % 60) + " s)" }),
        title,
        h("p", { class: "exam-grade-line", id: "exam-grade-line", text: line }),
        h("p", { class: "exam-grade-pts" }, h("b", { text: half(pts) + " / " + max + " points" }), " (note indicative)"),
        h("ul", { class: "exam-grade-rows" }, Object.keys(per).map(k =>
          h("li", null, h("span", { text: k + ". " + NAMES[k] }), h("b", { text: half(per[k][0]) + " / " + per[k][1] })))),
        h("div", { class: "exam-grade-actions" }, again, h("a", { class: "btn btn--lg", href: back }, "Retour au jeu")));
      head.set();
      bar.remove();
      box.querySelector(".exam-submit").remove();
      box.prepend(res);
      res.scrollIntoView({ block: "start", behavior: smooth() });
      title.focus({ preventScroll: true });
    }

    function startTest() {
      build();
      end = Date.now() + total() * 1000;
      warned = total() <= 120;
      clearInterval(timer);
      timer = setInterval(tick, 1000);
      tick();
      count();
      window.scrollTo(0, 0);
      const first = box.querySelector("input");
      if (first) first.focus({ preventScroll: true });
    }

    // iPhone with the keyboard open: the page pans inside the layout viewport and sticky bars slide off the top.
    // --vv-top tells the timer where the visible top is (see .exam-bar). Read on every frame: the viewport's own
    // scroll events come late or not at all on iOS, and a stale value left the timer in the middle of the screen.
    const vv = window.visualViewport, rootEl = document.documentElement;
    // --toast-lift: the toasts stay above the keyboard (bottom of the layout viewport minus the visible bottom).
    let raf = 0, vvTop = 0, lift = 0;
    function follow() {
      raf = requestAnimationFrame(follow);
      const t = Math.max(0, Math.round(vv.offsetTop));
      if (t !== vvTop) rootEl.style.setProperty("--vv-top", (vvTop = t) + "px");
      const l = Math.max(0, Math.round(innerHeight - vv.height - vv.offsetTop));
      if (l !== lift) rootEl.style.setProperty("--toast-lift", (lift = l) + "px");
    }
    if (vv) follow();

    intro();
    return () => { clearInterval(timer); submitted = true; closeAsk(); cancelAnimationFrame(raf); rootEl.style.removeProperty("--vv-top"); rootEl.style.removeProperty("--toast-lift"); };
  };

  EMF.views.exam.logic = { material, bare };
})();
