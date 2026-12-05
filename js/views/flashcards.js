/* Classic flashcard mode (#/jeu/<id>/cartes). Does not record progress.
   The deck (a list of card ids) is only rebuilt when an option changes, so starring never makes the current card jump. */
EMF.views.flashcards = function (root, params) {
  const { store, ui } = EMF, h = ui.h, id = params.setId;
  const set0 = store.set(id), back = "#/jeu/" + encodeURIComponent(id);
  document.title = "Cartes : " + set0.title + " - EMFstudy";

  if (!set0.cards.length) {
    root.append(h("div", { class: "page page--study fc" },
      h("a", { class: "back-link", href: back }, ui.icon("back"), "Retour au jeu"),
      ui.emptyState({
        icon: "cards", title: "Aucune carte ici",
        text: "Ajoute quelques cartes pour pouvoir les réviser.",
        action: h("a", { class: "btn btn--primary", href: back + "/modifier" }, ui.icon("plus"), "Ajouter des cartes"),
      })));
    return;
  }

  let deck = [], i = 0, flipped = false, onlyStarred = false, noClickUntil = 0;
  const cardOf = cid => store.set(id).cards.find(c => c.id === cid);

  const head = ui.studyHead({ mode: "Cartes", title: set0.title, back, exitLabel: "Quitter les cartes" });
  const live = h("div", { id: "fc-live", class: "sr-only", "aria-live": "polite" });
  const tagFront = h("span", { class: "fc-tag" }), tagBack = h("span", { class: "fc-tag" });
  const textFront = h("span", { class: "fc-text" }), textBack = h("span", { class: "fc-text" });
  const infoFront = h("span", { class: "fc-info" }), infoBack = h("span", { class: "fc-info" });
  const front = h("span", { class: "fc-face fc-face--front" }, tagFront, textFront, infoFront);
  const back_ = h("span", { class: "fc-face fc-face--back" }, tagBack, textBack, infoBack);
  const KINDS = { nom: "Nom", verbe: "Verbe", adjectif: "Adjectif", expression: "Expression", autre: "Autre" };
  // Rich extras (plural, forms, examples) on the term side, like the back of a vocabulary card. Spans only: we are inside a <button>.
  function setInfo(node, i) {
    const ex = (i && Array.isArray(i.examples) ? i.examples : []).filter(Boolean);
    node.replaceChildren(...(i ? [
      KINDS[i.kind] && h("span", { class: "badge fc-kind", text: KINDS[i.kind] }),
      i.plural && h("span", { class: "fc-extra", text: "pl. " + i.plural }),
      i.forms && h("span", { class: "fc-extra", text: ui.commas(i.forms) }),
      ex.length > 0 && h("span", { class: "fc-ex" }, ex.map(e => h("span", { class: "fc-ex-item", text: e }))),
    ].filter(Boolean) : []));
    node.hidden = !node.firstChild;
  }
  // Short fixed name; the faces are hidden from screen readers, the live region reads the card (and describes it on focus).
  const card = h("button", { type: "button", class: "fc-card", "aria-label": "Retourner la carte", "aria-describedby": "fc-live", onclick: () => { if (performance.now() > noClickUntil) flip(); } },
    h("span", { class: "fc-inner", "aria-hidden": "true" }, front, back_));
  const starBtn = h("button", { type: "button", class: "btn btn--ghost btn--icon btn--star", "aria-label": "Étoile", onclick: toggleStar }, ui.icon("star"));

  const chip = (cls, icon, label, onclick) => h("button", { type: "button", class: "chip " + cls, "aria-pressed": "false", onclick }, icon && ui.icon(icon), label);
  const shuffleChip = chip("", "shuffle", "Mélanger", () => option("shuffle", !store.settings().shuffle));
  const starChip = chip("chip--star", "star", "Étoilées seulement", () => option("starredOnly", !onlyStarred));
  const termChip = chip("", null, "Terme", () => face("term"));
  const defChip = chip("", null, "Définition", () => face("def"));
  const starHint = h("p", { class: "hint", text: "Mets une étoile sur une carte pour pouvoir filtrer." });
  // Options folded in one quiet button (closed by default); the settings are shared with the Paramètres screen.
  const opts = h("div", { id: "fc-opts", class: "panel fc-opts", hidden: true },
    h("div", { class: "chips" }, shuffleChip, starChip),
    h("div", { class: "fc-opts-group", role: "group", "aria-labelledby": "fc-first" },
      h("span", { id: "fc-first", class: "fc-opts-label", text: "Montrer en premier" }), h("div", { class: "chips" }, termChip, defChip)),
    starHint);
  const optsBtn = h("button", {
    type: "button", class: "btn btn--ghost btn--sm fc-opts-btn", "aria-expanded": "false", "aria-controls": "fc-opts",
    onclick: () => { opts.hidden = !opts.hidden; optsBtn.setAttribute("aria-expanded", String(!opts.hidden)); },
  }, ui.icon("settings"), "Options");

  const prevBtn = h("button", { type: "button", class: "btn btn--lg", onclick: () => step(-1) }, ui.icon("arrow-left"), "Précédent");
  const nextBtn = h("button", { type: "button", class: "btn btn--lg btn--primary", onclick: () => step(1) }, "Suivant", ui.icon("arrow-right"));
  const nav = h("div", { class: "fc-nav" }, prevBtn, nextBtn);
  const keys = h("p", { class: "fc-keys" },
    h("span", { class: "fc-key" }, h("span", { class: "kbd", text: "Espace" }), " retourner"),
    h("span", { class: "fc-key" }, h("span", { class: "kbd", text: "←" }), " ", h("span", { class: "kbd", text: "→" }), " naviguer"),
    h("span", { class: "fc-key" }, h("span", { class: "kbd", text: "S" }), " étoile"));
  // Inside the card's bottom (touch screens, first card only), so it is always on screen. Gesture help: hidden from screen readers.
  const touchHint = h("p", { class: "fc-touch-hint", "aria-hidden": "true", text: "Touche pour retourner, glisse pour changer de carte" });
  // Card tools: siblings of the card (a button inside a button is invalid). Listen only while the term face is up.
  const speakHost = h("span", { class: "fc-speak" });
  const stage = h("div", { class: "fc-stage" }, card, h("div", { class: "fc-tools" }, speakHost, starBtn), touchHint);

  const restartBtn = h("button", { type: "button", class: "btn btn--primary btn--lg", onclick: () => build() }, ui.icon("reset"), "Recommencer");
  const learnLink = set0.cards.length > 1 && h("a", { class: "btn btn--lg", href: back + "/apprendre" }, ui.icon("learn"), "Passer au mode Apprendre");
  const end = h("div", { class: "panel fc-end" },
    h("img", { class: "fc-end-img", src: "assets/emfstudy-icone.svg", alt: "", width: 96, height: 96 }),
    h("h2", { class: "fc-end-title", text: "Tu as vu toutes les cartes" }),
    h("p", { class: "muted", text: "Bien joué\u00a0! Tu peux tout revoir ou passer à l'apprentissage." }),
    h("div", { class: "fc-end-actions" }, restartBtn, learnLink, h("a", { class: "btn btn--ghost", href: back }, "Retour au jeu")));

  root.append(h("div", { class: "page page--study fc" },
    head.el, h("div", { class: "fc-bar" }, optsBtn), opts, stage, end, nav, keys, live));

  function shuffle(a) {
    for (let k = a.length - 1; k > 0; k--) { const j = Math.floor(Math.random() * (k + 1)); [a[k], a[j]] = [a[j], a[k]]; }
  }
  function build(keepId) {
    const cards = store.set(id).cards, st = store.settings(), stars = cards.filter(c => c.starred);
    onlyStarred = st.starredOnly && stars.length > 0;
    deck = (onlyStarred ? stars : cards).map(c => c.id);
    if (st.shuffle) shuffle(deck);
    i = keepId ? Math.max(0, deck.indexOf(keepId)) : 0;
    flipped = false;
    paint(true);
    if (!keepId) card.focus({ preventScroll: true });
  }
  function option(key, value) { store.setSetting(key, value); build(); }
  function face(side) { store.setSetting("frontSide", side); flipped = false; paint(true); }

  const press = (b, on) => b.setAttribute("aria-pressed", on ? "true" : "false");
  function paintMeta() {
    const st = store.settings(), stars = store.set(id).cards.some(c => c.starred), c = deck[i] && cardOf(deck[i]);
    press(shuffleChip, st.shuffle);
    press(starChip, onlyStarred);
    starChip.disabled = !stars && !onlyStarred;
    starHint.hidden = stars;
    press(termChip, st.frontSide === "term");
    press(defChip, st.frontSide === "def");
    starBtn.hidden = !c;
    if (c) {
      press(starBtn, c.starred);
      starBtn.setAttribute("aria-label", c.starred ? "Retirer l'étoile" : "Mettre une étoile");
    }
  }
  function setText(tag, node, label, text) {
    tag.textContent = label;
    node.textContent = text || "(vide)";
    node.classList.toggle("fc-text--empty", !text);
    node.scrollTop = 0;
    const n = text.length, k = n > 300 ? 0.55 : n > 140 ? 0.7 : n > 60 ? 0.85 : 1;
    node.style.setProperty("--fc-fs", `max(1rem, calc(var(--fs-study) * ${k}))`);
  }
  // Every repaint is a new card or a flip: the voice stops first.
  function paint(instant) {
    EMF.speak.stop();
    const ended = i >= deck.length, n = deck.length, c = !ended && cardOf(deck[i]);
    stage.hidden = nav.hidden = keys.hidden = ended;
    end.hidden = !ended;
    head.set(Math.min(i + 1, n), n);
    prevBtn.disabled = i === 0;
    touchHint.hidden = i !== 0;
    stage.classList.toggle("is-hinted", i === 0);
    if (ended) live.textContent = "Tu as vu toutes les cartes.";
    if (c) {
      const k1 = store.settings().frontSide, k2 = k1 === "term" ? "def" : "term", name = { term: "Terme", def: "Définition" };
      if (instant) card.classList.add("is-instant");
      card.classList.toggle("is-flipped", flipped);
      setText(tagFront, textFront, name[k1], c[k1]);
      setText(tagBack, textBack, name[k2], c[k2]);
      setInfo(infoFront, k1 === "term" && c.info);
      setInfo(infoBack, k2 === "term" && c.info);
      const sp = (flipped ? k2 : k1) === "term" && EMF.speak.button(c.term, EMF.speak.langOf(store.set(id)));
      speakHost.replaceChildren(...(sp ? [sp] : []));
      const k = flipped ? k2 : k1, said = (c[k] || "vide").trim();
      live.textContent = name[k] + " : " + said + (/[.!?…]$/.test(said) ? " " : ". ") + "Carte " + (i + 1) + " sur " + n;
      if (instant) { void card.offsetWidth; card.classList.remove("is-instant"); }
    }
    paintMeta();
  }

  function flip() {
    if (i >= deck.length) return;
    flipped = !flipped;
    paint(false);
  }
  function step(d) {
    const next = i + d;
    if (flying || next < 0 || next > deck.length) return;
    i = next;
    flipped = false;
    paint(true);
    (i >= deck.length ? restartBtn : card).focus({ preventScroll: true });
  }
  function toggleStar() {
    if (i < deck.length) store.toggleStar(id, deck[i]);
  }

  // Swipe (finger or pen): the stage follows the finger; left = next card, right = previous. The 3D flip stays on .fc-inner.
  let flying = false, timer = 0, g = null;
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
  const move = (x, ease) => {
    stage.style.transition = ease || "none";
    stage.style.transform = x ? `translateX(${x}px) rotate(${x / 40}deg)` : "";
  };
  const onDown = e => {
    if (e.pointerType === "mouse" || !e.isPrimary || flying || i >= deck.length) return;
    g = { id: e.pointerId, x: e.clientX, y: e.clientY, t: performance.now(), drag: false };
  };
  const onMove = e => {
    if (!g || e.pointerId !== g.id) return;
    const dx = e.clientX - g.x, dy = e.clientY - g.y;
    if (!g.drag) {
      if (Math.abs(dx) < 10 && Math.abs(dy) < 10) return;
      if (Math.abs(dy) > Math.abs(dx)) { g = null; return; } // mostly vertical: let the page scroll
      g.drag = true;
      try { card.setPointerCapture(e.pointerId); } catch (_) {}
    }
    move(dx);
  };
  const onUp = e => {
    if (!g || e.pointerId !== g.id) return;
    const { drag, x, t } = g, dx = e.clientX - x;
    g = null;
    if (!drag) return;
    noClickUntil = performance.now() + 400; // the click that follows a swipe must not flip the card
    const d = dx < 0 ? 1 : -1, fast = Math.abs(dx) > 30 && Math.abs(dx) / (performance.now() - t) > 0.5;
    if ((Math.abs(dx) < 70 && !fast) || (d < 0 && i === 0)) return move(0, reduced.matches ? "none" : "transform var(--dur-3) var(--ease)");
    if (reduced.matches) { move(0); return step(d); }
    flying = true;
    move(Math.sign(dx) * stage.offsetWidth * 1.1, "transform var(--dur-2) var(--ease-in)");
    timer = setTimeout(() => { flying = false; move(0); step(d); }, 180); // a little after --dur-2 (160ms)
  };
  const onCancel = e => { if (g && e.pointerId === g.id) { g = null; move(0, "transform var(--dur-3) var(--ease)"); } };
  card.addEventListener("pointerdown", onDown);
  card.addEventListener("pointermove", onMove);
  card.addEventListener("pointerup", onUp);
  card.addEventListener("pointercancel", onCancel);

  const unsub = store.subscribe(() => {
    const s = store.set(id);
    if (!s) return ui.go("#/");
    if (onlyStarred && !s.cards.some(c => c.starred)) {
      // Last star removed while filtering: fall back to all cards, staying on the same card.
      const keep = deck[i];
      onlyStarred = false;
      store.setSetting("starredOnly", false);
      build(keep);
    } else paintMeta();
  });

  const scrollable = () => { const t = flipped ? textBack : textFront; return t.scrollHeight > t.clientHeight; };
  const onKey = e => {
    if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || document.querySelector("dialog[open]")) return;
    const t = e.target;
    if (t.closest && t.closest("input, textarea, select, [contenteditable]")) return;
    const onControl = t.closest && t.closest("button, a");
    if (e.key === "ArrowRight") step(1);
    else if (e.key === "ArrowLeft") step(-1);
    else if (e.key === "s" || e.key === "S") toggleStar();
    else if ((e.key === " " || e.key === "Enter") && !onControl) flip();
    else if ((e.key === "ArrowDown" || e.key === "ArrowUp") && i < deck.length && scrollable()) {
      // A very long text scrolls inside the card; the card is a button, so the keyboard needs this to read it all.
      (flipped ? textBack : textFront).scrollBy(0, e.key === "ArrowDown" ? 60 : -60);
    }
    else return;
    e.preventDefault();
  };
  document.addEventListener("keydown", onKey);

  build();
  return () => { document.removeEventListener("keydown", onKey); unsub(); clearTimeout(timer); EMF.speak.stop(); };
};
