/* Library screen: #/ (folders + loose sets) and #/dossier/<id> (the sets of one folder). */
EMF.views.home = function (root, params) {
  const { store, ui } = EMF, h = ui.h;
  const folderId = params.folderId;
  const plural = (n, one, many) => n + " " + (n > 1 ? many : one);

  const norm = t => t.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, ""); // case and accents ignored
  const studied = s => s.cards.some(c => c.stats.lastSeen);

  function setCard(s, where) {
    const p = store.progress(s.id);
    const more = h("button", { type: "button", class: "btn btn--ghost btn--icon btn--sm home-more", "aria-label": "Plus d'actions pour " + s.title }, ui.icon("more"));
    more.onclick = () => ui.menu(more, [
      { label: "Modifier", icon: "edit", onclick: () => ui.go("#/jeu/" + s.id + "/modifier") },
      { label: "Déplacer", icon: "move", onclick: () => moveMenu(s, more) },
      { label: "Supprimer", icon: "trash", danger: true, onclick: () => removeSet(s) },
    ]);
    return h("article", { class: "panel home-card" },
      h("div", { class: "home-card-head" },
        h("h3", { class: "home-card-title" }, h("a", { class: "home-card-link", href: "#/jeu/" + s.id, text: s.title })),
        more),
      h("p", { class: "tile-meta", text: plural(p.total, "carte", "cartes") }),
      where && ui.tags([where]),
      h("div", { class: "home-card-progress" }, ui.progressBar(p), h("span", { class: "home-percent", text: studied(s) ? p.percent + " % maîtrisé" : "Pas encore commencé" })));
  }

  // Second menu opened from the "Déplacer" item (the shared menu has already closed, so this reopens cleanly).
  function moveMenu(s, btn) {
    const pick = (label, id) => ({
      label, icon: "folder", checked: s.folderId === id, disabled: s.folderId === id,
      onclick: () => { if (s.folderId !== id) { store.updateSet(s.id, { folderId: id }); ui.toast("Jeu déplacé : " + label); } },
    });
    ui.menu(btn, [pick("Bibliothèque (sans dossier)", null), ...store.folders().map(f => pick(f.name, f.id))], { title: "Déplacer vers" });
  }

  async function removeSet(s) {
    const ok = await ui.confirm({
      title: "Supprimer ce jeu\u00a0?", danger: true, confirmLabel: "Supprimer",
      message: `« ${s.title} » et ses ${plural(s.cards.length, "carte", "cartes")} seront supprimés.`,
    });
    if (!ok) return;
    const removed = store.deleteSet(s.id);
    if (removed) ui.toast("Jeu supprimé", { action: { label: "Annuler", onclick: () => store.restoreSet(removed) } });
  }

  async function newFolder() {
    const name = await ui.prompt({ title: "Nouveau dossier", label: "Nom du dossier", confirmLabel: "Créer", maxLength: 60 });
    if (name) { store.createFolder(name); ui.toast("Dossier créé"); }
  }

  async function renameFolder(f) {
    const name = await ui.prompt({ title: "Renommer le dossier", label: "Nom du dossier", value: f.name, confirmLabel: "Renommer", maxLength: 60 });
    if (name) { store.renameFolder(f.id, name); ui.toast("Dossier renommé"); }
  }

  async function removeFolder(f) {
    const ok = await ui.confirm({
      title: "Supprimer ce dossier\u00a0?", danger: true, confirmLabel: "Supprimer le dossier",
      message: `Le dossier « ${f.name} » sera supprimé. Ses jeux de cartes ne sont pas supprimés : ils retournent dans la bibliothèque.`,
    });
    if (!ok) return;
    const removed = store.deleteFolder(f.id);
    if (removed) ui.toast("Dossier supprimé", { action: { label: "Annuler", onclick: () => store.restoreFolder(removed) } });
    ui.go("#/");
  }

  const newSetHref = "#/jeu/nouveau" + (folderId ? "?dossier=" + encodeURIComponent(folderId) : "");
  const newSetBtn = (label, cls) => h("a", { class: "btn " + (cls || "btn--primary"), href: newSetHref }, ui.icon("plus"), label);
  const importFile = () => EMF.transfer.pick(folderId || null);

  // Photos -> a new set, then (unless cards only) its exercises, then straight to the chosen mode.
  const TARGET = { cartes: "/cartes", trous: "/trous", examen: "/examen", trois: "" };
  const canPhoto = () => EMF.ai && EMF.photo;
  const openPhoto = () => EMF.photo.dialog(EMF.photo.MAX_CARDS, (cards, title, want) => {
    const s = store.createSet({ title, folderId: folderId || null, cards });
    const target = "#/jeu/" + encodeURIComponent(s.id) + TARGET[want];
    if (want === "cartes") return ui.go(target);
    EMF.photo.exercises(s.id, { cloze: want === "trous" || want === "trois", exam: want === "examen" || want === "trois" }, target);
  }, { direct: true });
  const photoBtn = () => canPhoto() && h("button", { type: "button", class: "btn", onclick: openPhoto }, ui.icon("camera"),
    h("span", { class: "home-photo-label" }, h("span", { class: "home-wide" }, "Depuis une "), "photo")); // phones show "Photo" alone (home.css)

  // The set studied most recently that still has cards to learn (root "Reprendre" band).
  function resumeSet() {
    let best = null, last = 0;
    for (const s of store.sets()) {
      const seen = Math.max(0, ...s.cards.map(c => c.stats.lastSeen || 0));
      if (seen > last && store.progress(s.id).mastered < s.cards.length) { best = s; last = seen; }
    }
    return best;
  }
  function resumeBand(s) {
    const todo = s.cards.length - store.progress(s.id).mastered;
    return h("section", { class: "home-resume", "aria-label": "Reprendre" },
      h("span", { class: "home-resume-icon", "aria-hidden": "true" }, ui.icon("learn")),
      h("div", { class: "home-resume-text" },
        h("p", { class: "home-resume-title truncate", text: s.title }), // the title alone: a phone leaves room for about 18 letters
        h("p", { class: "home-resume-sub", text: plural(todo, "carte", "cartes") + " à apprendre" })),
      h("a", { class: "btn btn--sm", href: "#/jeu/" + encodeURIComponent(s.id) + (s.cards.length < 2 ? "/cartes" : "/apprendre"), "aria-label": "Reprendre " + s.title }, "Reprendre"));
  }

  // First visit: one clear start, two quieter ways in (the photo one says when it needs an AI key).
  function welcome() {
    const entry = (tag, props, icon, title, text) => h(tag, Object.assign({ class: "tile home-other" }, props),
      h("span", { class: "home-other-icon" }, ui.icon(icon)),
      h("span", { class: "home-other-text" }, h("span", { class: "tile-title", text: title }), h("span", { class: "tile-meta", text })));
    const noKey = canPhoto() && !EMF.ai.config().hasKey;
    const others = [
      canPhoto() && (noKey
        ? entry("a", { href: "#/ia" }, "camera", "Depuis une photo", "Ta leçon en photo devient des cartes. Il faut d'abord une clé IA : ajoute la tienne dans « Mon IA ».")
        : entry("button", { type: "button", onclick: openPhoto }, "camera", "Depuis une photo", "Ta leçon en photo devient des cartes.")),
      EMF.transfer && entry("button", { type: "button", onclick: importFile }, "import", "Importer un jeu", "Un fichier partagé par un camarade."),
    ].filter(Boolean);
    return h("div", { class: "home-welcome" },
      h("img", { class: "home-mascot", src: "assets/emfstudy-icone.svg", alt: "" }),
      ui.emptyState({
        title: "Ta bibliothèque est vide",
        text: "Crée ton premier jeu de cartes pour commencer à réviser.",
        action: newSetBtn("Créer mon premier jeu"),
      }),
      others.length > 0 && h("section", { class: "home-others" }, h("h2", { class: "home-others-title", text: "Autres façons de commencer" }), h("div", { class: "stack" }, others)));
  }

  // The page is built once: the search field lives outside render(), so it keeps focus and caret while typing and on store changes.
  const search = h("input", { type: "search", class: "input home-search", placeholder: "Rechercher un jeu", "aria-label": "Rechercher un jeu", autocomplete: "off", enterkeyhint: "search", oninput: () => render() });
  const searchWrap = h("div", { class: "home-search-wrap", hidden: true }, search);
  const top = h("div"), band = h("div"), results = h("div", { class: "home-results" });
  root.replaceChildren(h("div", { class: "page" }, top, searchWrap, band, results));

  function render() {
    const folder = folderId && store.folder(folderId);
    if (folderId && !folder) return; // deleted just now: the redirect to the library is on its way
    const sets = store.sets(folderId), all = store.sets();
    const folders = folderId ? [] : store.folders();
    document.title = (folder ? folder.name : "Ma bibliothèque") + " - EMFstudy";

    const empty = !folder && !folders.length && !sets.length;
    const canSearch = all.length >= 4;
    searchWrap.hidden = !canSearch;
    if (!canSearch) search.value = "";
    const text = search.value.trim(), q = norm(text);

    // Head: one primary action, the photo one, and a menu for the rest.
    let actions = null, sub = null;
    if (!empty) {
      const menuBtn = h("button", { type: "button", class: "btn btn--icon", "aria-label": folder ? "Actions du dossier" : "Ajouter" }, ui.icon("more"));
      menuBtn.onclick = () => ui.menu(menuBtn, [
        EMF.transfer && { label: "Importer un jeu", icon: "import", onclick: importFile },
        !folder && { label: "Nouveau dossier", icon: "folder", onclick: newFolder },
        folder && { label: "Renommer le dossier", icon: "edit", onclick: () => renameFolder(folder) },
        folder && { label: "Supprimer le dossier", icon: "trash", danger: true, onclick: () => removeFolder(folder) },
      ].filter(Boolean), { title: folder ? "Ce dossier" : "Ajouter" });
      actions = h("div", { class: "page-actions home-actions" }, newSetBtn("Nouveau jeu"), photoBtn(), menuBtn);
      sub = folder ? h("p", { class: "page-sub", text: plural(sets.length, "jeu de cartes", "jeux de cartes") })
        : ui.tags([plural(all.length, "jeu", "jeux"), folders.length > 0 && plural(folders.length, "dossier", "dossiers")], "page-sub");
    }
    const resume = !folder && !q && resumeSet();
    top.replaceChildren(...[ // native replaceChildren would print false/null/undefined: filter them
      folder && h("a", { class: "back-link", href: "#/" }, ui.icon("back"), "Bibliothèque"),
      h("header", { class: "page-head" },
        h("div", { class: "page-head-text" }, h("h1", { class: "page-title", text: folder ? folder.name : "Ma bibliothèque" }), sub),
        actions)].filter(Boolean));
    band.replaceChildren(...(resume ? [resumeBand(resume)] : [])); // below the search field, so typing never moves it

    // Results: while searching, the root looks in every set (folder tiles hidden); a folder looks in itself.
    const list = q ? (folderId ? sets : all).filter(s => norm(s.title).includes(q)) : sets;
    const where = s => (q && !folderId && s.folderId && (store.folder(s.folderId) || {}).name) || null;
    results.replaceChildren(...(empty ? [welcome()] : [
      !q && folders.length > 0 && h("section", { class: "section" },
        h("h2", { class: "section-title", text: "Dossiers" }),
        h("div", { class: "grid" }, folders.map(f => h("a", { class: "tile home-folder", href: "#/dossier/" + encodeURIComponent(f.id) },
          h("span", { class: "home-folder-icon" }, ui.icon("folder")),
          h("span", { class: "home-folder-text" },
            h("span", { class: "tile-title", text: f.name }),
            h("span", { class: "tile-meta", text: plural(store.sets(f.id).length, "jeu", "jeux") })))))),
      list.length > 0 && h("section", { class: "section" },
        h("h2", { class: "section-title" + (folder ? " sr-only" : ""), text: q ? "Résultats" : folders.length ? "Jeux sans dossier" : "Jeux" }),
        h("div", { class: "grid" }, list.map(s => setCard(s, where(s))))),
      !list.length && q && h("p", { class: "home-none muted", text: "Aucun jeu ne correspond à « " + text + " »" }),
      !list.length && !q && folder && ui.emptyState({
        icon: "cards", title: "Ce dossier est vide",
        text: "Ajoute un jeu de cartes ici, ou déplace-y un jeu depuis la bibliothèque.",
        action: newSetBtn("Nouveau jeu"),
      }),
    ].filter(Boolean)));

    // The focused control may be gone (deleted set, closed dialog): keyboard users restart from the page, not from <body>.
    if (document.activeElement === document.body) root.focus({ preventScroll: true });
  }

  render();
  // Same as the set page: no rebuild on a settings (theme) change.
  return store.subscribe(kind => { if (kind !== "settings") render(); });
};
