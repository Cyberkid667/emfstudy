/* Set page: head, progress + advised mode, study modes, free exercises, card list. Re-renders on store changes, keeping scroll, filter and focus. */
EMF.views.set = function (root, params) {
  const { store, ui } = EMF, h = ui.h, id = params.setId;
  const LEVELS = ["Nouvelle", "En cours", "Maîtrisée"];
  let onlyStarred = false, rendered = false, advised = null;

  // Where to start: n cards, u = cards with a term and a definition (the only ones Apprendre and the exam use). null without cards.
  const ROUTES = { cards: "/cartes", learn: "/apprendre", exam: "/examen" };
  function advice(n, u) {
    if (!n) return null;
    const left = u.some(c => c.stats.level < 2);
    if (left && EMF.views.learn.logic.playable(u)) return { key: "learn", label: u.some(c => c.stats.level) ? "Continuer à apprendre" : "Commencer à apprendre" };
    if (u.length >= 4 && !left) return { key: "exam", label: "Passer l'examen blanc" };
    return { key: "cards", label: n < 2 ? "Retourner les cartes" : "Revoir les cartes" };
  }

  // key: tile class (set-mode--key). href: a link; a function: a button running it (AI generation); off: disabled.
  function mode(key, href, iconName, title, sub, off) {
    const adv = !off && advised === key && key in ROUTES, cls = "set-mode set-mode--" + key + (adv ? " set-mode--advised" : "") + (off ? " set-mode--off" : "");
    const inner = [h("span", { class: "set-mode-icon" }, ui.icon(iconName)), h("span", { class: "set-mode-text" },
      h("span", { class: "set-mode-title" }, title, adv && h("span", { class: "badge badge--primary", text: "Conseillé" })), h("span", { class: "set-mode-sub", text: sub }))];
    return off ? h("button", { type: "button", class: cls, disabled: true }, inner)
      : typeof href === "function" ? h("button", { type: "button", class: cls, onclick: href }, inner)
      : h("a", { class: cls, href }, inner);
  }

  const KINDS = { nom: "Nom", verbe: "Verbe", adjectif: "Adjectif", expression: "Expression", autre: "Autre" };
  // Pills: kind, plural, forms.
  const infoTags = i => (i ? [KINDS[i.kind], i.plural && "pl. " + i.plural, i.forms && ui.commas(i.forms)].filter(Boolean) : []);

  function cardRow(set, c) {
    const label = c.term || c.def, tags = infoTags(c.info), ex = c.info && c.info.examples && c.info.examples[0];
    return h("li", { class: "set-card" },
      h("span", { class: "dot dot--" + c.stats.level, role: "img", "aria-label": LEVELS[c.stats.level] }),
      h("div", { class: "set-card-term", text: c.term }),
      h("div", { class: "set-card-def muted", text: c.def }),
      (tags.length > 0 || ex) && h("div", { class: "set-card-info" }, tags.length > 0 && ui.tags(tags), ex && h("span", { text: "« " + ex + " »" })),
      h("button", {
        type: "button", class: "btn btn--ghost btn--icon btn--sm btn--star", dataset: { key: "star-" + c.id },
        "aria-pressed": String(c.starred), "aria-label": "Étoile : " + (label.length > 40 ? label.slice(0, 40) + "…" : label),
        onclick: () => store.toggleStar(id, c.id),
      }, ui.icon("star")));
  }

  function build(set) {
    const folder = set.folderId && store.folder(set.folderId);
    const m = EMF.views.exam.logic.material(set), p = store.progress(id), n = set.cards.length, adv = advice(n, m.cards);
    advised = adv && adv.key;
    const starred = set.cards.filter(c => c.starred).length;
    const shown = onlyStarred ? set.cards.filter(c => c.starred) : set.cards;
    const back = folder ? ["#/dossier/" + encodeURIComponent(folder.id), folder.name] : ["#/", "Bibliothèque"];
    const base = "#/jeu/" + encodeURIComponent(id), ex = set.exercises, hasTexts = !!(ex && ex.texts && ex.texts.length);
    // No key: EMF.photo.exercises explains and links to #/ia.
    const gen = (want, target, replace) => EMF.photo.exercises(id, want, target, { replace });
    // Free exercises: same material as the exam sections. A missing quiz or verb list can be created by the AI (exam part).
    const hasExam = !!(ex && ex.quiz && ex.quiz.length);
    const viaAI = (key, sub, iconName, title, has, text, none) => has ? mode(key, base + sub, iconName, title, text)
      : hasExam || n < 4 ? mode(key, null, iconName, title, hasExam ? none : "Il faut au moins 4 cartes", true)
      : mode(key, () => gen({ cloze: false, exam: true }, base + sub), iconName, title, "Créer avec l'IA");
    const moreBtn = h("button", { type: "button", class: "btn btn--icon", "aria-label": "Plus d'actions", onclick: () => ui.menu(moreBtn, [
      EMF.transfer && { label: "Exporter le jeu", icon: "export", onclick: () => EMF.transfer.exportSet(id) }, {
      label: "Supprimer le jeu", icon: "trash", danger: true, onclick: async () => {
        if (!await ui.confirm({ title: "Supprimer ce jeu\u00a0?", message: `« ${set.title} » et ses ${n} carte(s) seront supprimés.`, confirmLabel: "Supprimer", danger: true })) return;
        const removed = store.deleteSet(id);
        if (removed) ui.toast("Jeu supprimé", { action: { label: "Annuler", onclick: () => store.restoreSet(removed) } });
        ui.go(back[0]);
      },
    }].filter(Boolean)) }, ui.icon("more"));

    const stat = (level, count, name) => h("div", { class: "set-stat" },
      h("span", { class: "set-stat-n", text: count }),
      h("span", { class: "legend-item" }, h("span", { class: "dot dot--" + level }), name));

    return h("div", { class: "page page--narrow" },
      h("a", { class: "back-link", href: back[0] }, ui.icon("back"), back[1]),
      h("header", { class: "page-head" },
        h("div", { class: "page-head-text" },
          h("h1", { class: "page-title", text: set.title }),
          ui.tags([n + (n > 1 ? " cartes" : " carte"), folder && folder.name], "set-tags"),
          set.description && h("p", { class: "page-sub set-desc", text: set.description })),
        h("div", { class: "page-actions" },
          h("a", { class: "btn", href: "#/jeu/" + encodeURIComponent(id) + "/modifier" }, ui.icon("edit"), "Modifier"),
          moreBtn)),
      n ? h("section", { class: "section panel set-progress", "aria-labelledby": "set-prog-t" },
        h("div", { class: "set-progress-head" },
          h("h2", { class: "section-title", id: "set-prog-t", text: "Ta progression" }),
          h("span", { class: "set-percent", text: p.percent + "\u00a0% maîtrisé" })),
        (() => { const b = ui.progressBar(p); b.classList.add("progress--lg"); return b; })(),
        h("div", { class: "set-stats" }, stat(0, p.fresh, "Nouvelles"), stat(1, p.learning, "En cours"), stat(2, p.mastered, "Maîtrisées")),
        h("div", { class: "set-progress-actions" },
          h("a", { class: "btn btn--primary set-go", href: base + ROUTES[adv.key] }, adv.label, ui.icon("arrow-right")),
          p.fresh < p.total && h("button", {
            type: "button", class: "btn btn--ghost btn--sm set-reset", dataset: { key: "reset" }, onclick: async () => {
              if (!await ui.confirm({ title: "Réinitialiser la progression\u00a0?", message: "Toutes les cartes redeviennent nouvelles. Tes étoiles sont gardées.", confirmLabel: "Réinitialiser", danger: true })) return;
              store.resetProgress(id);
              ui.toast("Progression réinitialisée");
            },
          }, ui.icon("reset"), "Réinitialiser la progression"))) : null,
      h("section", { class: "section" },
        h("h2", { class: "section-title", text: "Étudier" }),
        h("div", { class: "set-modes" },
          mode("cards", base + "/cartes", "cards", "Cartes", n ? "Retourne les cartes à ton rythme" : "Ajoute des cartes pour commencer", !n),
          mode("learn", base + "/apprendre", "learn", "Apprendre", n >= 2 ? "Des questions jusqu'à tout maîtriser" : "Il faut au moins 2 cartes pour apprendre", n < 2),
          hasTexts
            ? mode("cloze", base + "/trous", "cloze", "Texte à trous", "Remplis les blancs d'un texte")
            : mode("cloze", () => gen({ cloze: true, exam: false }, base + "/trous"), "cloze", "Texte à trous", n ? "Créer avec l'IA" : "Ajoute des cartes pour commencer", !n),
          mode("exam", base + "/examen", "exam", "Examen blanc", n >= 4 ? "Un test chronométré, noté sur 6" : "Il faut au moins 4 cartes pour l'examen", n < 4))),
      n > 0 && h("section", { class: "section" },
        h("h2", { class: "section-title", text: "Exercices libres" }),
        h("div", { class: "set-modes set-modes--more" },
          mode("list", base + "/liste", "list", "Liste", "Cherche un mot, cache une colonne"),
          mode("translate", base + "/traduction", "translate", "Traduction", m.cards.length >= 2 ? "Écris le mot toi-même" : "Il faut au moins 2 cartes complètes", m.cards.length < 2),
          mode("article", base + "/articles", "article", "Quel article\u00a0?", m.B ? m.B.arts.join(" / ") : "Il faut 4 noms avec leur article", !m.B),
          viaAI("verb", "/verbes", "verb", "Conjugaison", m.D, "Mets le verbe à la bonne forme", "Pas de verbe dans ce jeu"),
          viaAI("quiz", "/bon-mot", "quiz", "Le bon mot", m.C, "Choisis le mot qui manque", "Pas de question pour ce jeu"))),
      n > 0 && h("div", { class: "row set-ex-actions" },
        n >= 4 && !(ex && ex.quiz && ex.quiz.length) && h("button", { type: "button", class: "btn btn--sm", dataset: { key: "ex-exam" }, onclick: () => gen({ cloze: false, exam: true }, base + "/examen") }, ui.icon("ai"), "Compléter l'examen avec l'IA"),
        ex && h("button", { type: "button", class: "btn btn--ghost btn--sm", dataset: { key: "ex-redo" }, onclick: async () => {
          if (!await ui.confirm({ title: "Recréer les exercices\u00a0?", message: "Les textes à trous et les questions d'examen actuels seront remplacés par de nouveaux, créés par ton IA.", confirmLabel: "Recréer" })) return;
          gen({ cloze: true, exam: true }, base, true);
        } }, ui.icon("reset"), "Recréer les exercices")),
      h("section", { class: "section" },
        h("h2", { class: "section-title", text: `Cartes (${n})` }),
        n ? [
          h("div", { class: "chips set-filter", role: "group", "aria-label": "Filtrer les cartes" },
            h("button", { type: "button", class: "chip", dataset: { key: "all" }, "aria-pressed": String(!onlyStarred), onclick: () => { onlyStarred = false; render(); } }, "Toutes"),
            h("button", { type: "button", class: "chip chip--star", dataset: { key: "starred" }, "aria-pressed": String(onlyStarred), onclick: () => { onlyStarred = true; render(); } }, ui.icon("star"), `Étoilées (${starred})`)),
          shown.length
            ? h("ul", { class: "set-cards" }, shown.map(c => cardRow(set, c)))
            : h("p", { class: "muted set-none", text: "Aucune carte étoilée pour l'instant. Clique sur l'étoile d'une carte pour la retrouver ici." }),
        ] : ui.emptyState({
          icon: "cards", title: "Ce jeu est vide", text: "Ajoute tes premières cartes pour pouvoir les réviser.",
          action: h("a", { class: "btn btn--primary", href: "#/jeu/" + encodeURIComponent(id) + "/modifier" }, ui.icon("plus"), "Ajouter des cartes"),
        })));
  }

  function render() {
    const set = store.set(id);
    if (!set) return; // deleted: the delete handler is navigating away
    const key = root.contains(document.activeElement) && document.activeElement.dataset.key;
    const y = window.scrollY;
    document.title = set.title + " - EMFstudy";
    root.replaceChildren(build(set));
    if (rendered) window.scrollTo(0, y);
    rendered = true;
    const again = key && root.querySelector(`[data-key="${key}"]`);
    if (again) again.focus({ preventScroll: true });
    else if (document.activeElement === document.body) root.focus({ preventScroll: true });
  }

  render();
  // Settings (theme...) never change this screen. Rebuilding it right after a theme switch could leave Chromium with the old inherited text colour.
  return store.subscribe(kind => { if (kind !== "settings") render(); });
};
