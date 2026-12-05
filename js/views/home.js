/* Library screen: #/ (folders + loose sets) and #/dossier/<id> (the sets of one folder). */
EMF.views.home = function (root, params) {
  const { store, ui } = EMF, h = ui.h;
  const folderId = params.folderId;
  const plural = (n, one, many) => n + " " + (n > 1 ? many : one);

  function setCard(s) {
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
      h("div", { class: "home-card-progress" }, ui.progressBar(p), h("span", { class: "home-percent", text: p.percent + " % maîtrisé" })));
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
      title: "Supprimer ce jeu ?", danger: true, confirmLabel: "Supprimer",
      message: `« ${s.title} » et ses ${plural(s.cards.length, "carte", "cartes")} seront supprimés.`,
    });
    if (!ok) return;
    const removed = store.deleteSet(s.id);
    if (removed) ui.toast("Jeu supprimé", { action: { label: "Annuler", onclick: () => store.restoreSet(removed) } });
  }

  async function newFolder() {
    const name = await ui.prompt({ title: "Nouveau dossier", label: "Nom du dossier", confirmLabel: "Créer", maxLength: 60 });
    if (name) store.createFolder(name);
  }

  async function renameFolder(f) {
    const name = await ui.prompt({ title: "Renommer le dossier", label: "Nom du dossier", value: f.name, confirmLabel: "Renommer", maxLength: 60 });
    if (name) store.renameFolder(f.id, name);
  }

  async function removeFolder(f) {
    const ok = await ui.confirm({
      title: "Supprimer ce dossier ?", danger: true, confirmLabel: "Supprimer le dossier",
      message: `Le dossier « ${f.name} » sera supprimé. Ses jeux de cartes ne sont pas supprimés : ils retournent dans la bibliothèque.`,
    });
    if (!ok) return;
    const removed = store.deleteFolder(f.id);
    if (removed) ui.toast("Dossier supprimé", { action: { label: "Annuler", onclick: () => store.restoreFolder(removed) } });
    ui.go("#/");
  }

  const newSetHref = "#/jeu/nouveau" + (folderId ? "?dossier=" + encodeURIComponent(folderId) : "");
  const newSetBtn = () => h("a", { class: "btn btn--primary", href: newSetHref }, ui.icon("plus"), "Nouveau jeu de cartes");
  const newFolderBtn = () => h("button", { type: "button", class: "btn", onclick: newFolder }, ui.icon("folder"), "Nouveau dossier");
  const importBtn = () => EMF.transfer && h("button", { type: "button", class: "btn", onclick: () => EMF.transfer.pick(folderId || null) }, ui.icon("import"), "Importer un jeu");

  // Photos -> a new set, then (unless cards only) its exercises, then straight to the chosen mode.
  const TARGET = { cartes: "/cartes", trous: "/trous", examen: "/examen", trois: "" };
  const photoBtn = () => EMF.ai && EMF.photo && h("button", { type: "button", class: "btn btn--accent", onclick: () => EMF.photo.dialog(EMF.photo.MAX_CARDS, (cards, title, want) => {
    const s = store.createSet({ title, folderId: folderId || null, cards });
    const target = "#/jeu/" + encodeURIComponent(s.id) + TARGET[want];
    if (want === "cartes") return ui.go(target);
    EMF.photo.exercises(s.id, { cloze: want === "trous" || want === "trois", exam: want === "examen" || want === "trois" }, target);
  }, { direct: true }) }, ui.icon("camera"), "Photo → révision");

  function render() {
    const folder = folderId && store.folder(folderId);
    if (folderId && !folder) return; // deleted just now: the redirect to the library is on its way
    const sets = store.sets(folderId);
    const folders = folderId ? [] : store.folders();
    document.title = (folder ? folder.name : "Ma bibliothèque") + " - EMFstudy";

    const page = h("div", { class: "page" });
    if (folder) page.append(h("a", { class: "back-link", href: "#/" }, ui.icon("back"), "Bibliothèque"));

    const empty = !folder && !folders.length && !sets.length;
    let actions = null, sub = null;
    if (!empty) {
      actions = h("div", { class: "page-actions home-actions" }, photoBtn(), newSetBtn(), importBtn());
      if (folder) {
        const menuBtn = h("button", { type: "button", class: "btn btn--icon", "aria-label": "Actions du dossier" }, ui.icon("more"));
        menuBtn.onclick = () => ui.menu(menuBtn, [
          { label: "Renommer", icon: "edit", onclick: () => renameFolder(folder) },
          { label: "Supprimer le dossier", icon: "trash", danger: true, onclick: () => removeFolder(folder) },
        ]);
        actions.append(menuBtn);
        sub = h("p", { class: "page-sub", text: plural(sets.length, "jeu de cartes", "jeux de cartes") });
      } else {
        actions.append(newFolderBtn());
        sub = ui.tags([plural(store.sets().length, "jeu", "jeux"), plural(folders.length, "dossier", "dossiers")], "page-sub");
      }
    }
    page.append(h("header", { class: "page-head" },
      h("div", { class: "page-head-text" },
        h("h1", { class: "page-title", text: folder ? folder.name : "Ma bibliothèque" }),
        sub),
      actions));

    if (empty) {
      page.append(h("div", { class: "home-welcome" },
        h("img", { class: "home-mascot", src: "assets/emfstudy-icone.svg", alt: "" }),
        ui.emptyState({
          title: "Ta bibliothèque est vide",
          text: "Crée ton premier jeu de cartes pour commencer à réviser. Tu peux aussi ranger tes jeux dans des dossiers.",
          action: h("div", { class: "row home-welcome-actions" }, photoBtn(), newSetBtn(), newFolderBtn(), importBtn()),
        })));
    } else {
      if (folders.length) {
        page.append(h("section", { class: "section" },
          h("h2", { class: "section-title", text: "Dossiers" }),
          h("div", { class: "grid" }, folders.map(f => h("a", { class: "tile home-folder", href: "#/dossier/" + encodeURIComponent(f.id) },
            h("span", { class: "home-folder-icon" }, ui.icon("folder")),
            h("span", { class: "home-folder-text" },
              h("span", { class: "tile-title", text: f.name }),
              h("span", { class: "tile-meta", text: plural(store.sets(f.id).length, "jeu", "jeux") })))))));
      }
      if (sets.length) {
        page.append(h("section", { class: "section" },
          folders.length > 0 && h("h2", { class: "section-title", text: "Jeux sans dossier" }),
          h("div", { class: "grid" }, sets.map(setCard))));
      } else if (folder) {
        page.append(ui.emptyState({
          icon: "cards", title: "Ce dossier est vide",
          text: "Ajoute un jeu de cartes ici, ou déplace-y un jeu depuis la bibliothèque.",
          action: newSetBtn(),
        }));
      }
    }

    root.replaceChildren(page);
    // The focused control may be gone (deleted set, closed dialog): keyboard users restart from the page, not from <body>.
    if (document.activeElement === document.body) root.focus({ preventScroll: true });
  }

  render();
  // Same as the set page: no rebuild on a settings (theme) change.
  return store.subscribe(kind => { if (kind !== "settings") render(); });
};
