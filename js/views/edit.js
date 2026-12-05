/* Set editor (create / modify) + list import. Also exposes the pure parser EMF.parseImport. */
(function () {
  const { store, ui } = EMF, { h, icon } = ui;
  const { choice, fit, MAX_CARDS } = EMF.photo; // shared with the photo dialog (js/photo.js)

  // text -> { cards: [{term, def}], ignored: [line] }. Only the FIRST termSep of a line splits (the definition may contain it).
  function parseImport(text, { termSep, cardSep } = {}) {
    const cards = [], ignored = [];
    for (const raw of String(text).replace(/\r\n?/g, "\n").split(cardSep || "\n")) {
      const line = raw.trim();
      if (!line) continue;
      const i = termSep ? line.indexOf(termSep) : -1;
      const term = i < 0 ? "" : line.slice(0, i).trim(), def = i < 0 ? "" : line.slice(i + termSep.length).trim();
      if (term && def) cards.push({ term, def }); else ignored.push(line);
    }
    return { cards, ignored };
  }
  EMF.parseImport = parseImport;

  const guessTermSep = t => t.includes("\t") ? "\t" : t.includes(" - ") ? " - " : t.includes(";") ? ";" : ",";

  function importDialog(room, onAdd) {
    let touched = false, result = [];
    const ta = h("textarea", { class: "textarea edit-paste", placeholder: "Colle ta liste ici", "aria-label": "Colle ta liste ici", spellcheck: "false", oninput: () => {
      if (!touched && ta.value.trim()) termC.set(guessTermSep(ta.value));
      refresh();
    } });
    const termC = choice("Entre le terme et la définition", "imp-term", [["Tabulation", "\t"], ["Virgule", ","], ["Point-virgule", ";"], ["Tiret ( - )", " - "], ["Autre", "?"]], "\t", () => { touched = true; refresh(); });
    const cardC = choice("Entre les cartes", "imp-card", [["Nouvelle ligne", "\n"], ["Point-virgule", ";"], ["Autre", "?"]], "\n", () => refresh());
    // Only the count line is read aloud (the list below changes at every keystroke).
    const countEl = h("p", { class: "edit-count", "aria-live": "polite" }), details = h("div");
    const preview = h("div", { class: "edit-preview" }, countEl, details);
    const addBtn = h("button", { type: "submit", value: "ok", class: "btn btn--primary", disabled: true });
    const more = (n, one, many) => h("p", { class: "hint", text: `… et ${n} ${n > 1 ? many : one}` });

    function refresh() {
      const { cards, ignored } = parseImport(ta.value, { termSep: termC.get(), cardSep: cardC.get() });
      result = cards.slice(0, room);
      const n = result.length;
      addBtn.disabled = !n;
      addBtn.textContent = !n ? "Ajouter" : n === 1 ? "Ajouter 1 carte" : `Ajouter ${n} cartes`;
      const txt = !ta.value.trim() ? "Les cartes trouvées s'afficheront ici." : n === 1 ? "1 carte trouvée" : `${n} cartes trouvées`;
      if (countEl.textContent !== txt) countEl.textContent = txt;
      details.replaceChildren(...[
        cards.length > room && h("p", { class: "hint hint--danger", text: `Limite de ${MAX_CARDS} cartes : seules les ${room} premières seront ajoutées.` }),
        n > 0 && h("ul", { class: "edit-prev" }, result.slice(0, 5).map(c => h("li", { class: "edit-prev-item" },
          h("span", { class: "truncate", text: c.term }), icon("arrow-right"), h("span", { class: "truncate muted", text: c.def })))),
        n > 5 && more(n - 5, "autre", "autres"),
        ignored.length > 0 && h("div", { class: "edit-ignored" },
          h("p", { class: "hint hint--danger", text: ignored.length === 1 ? "1 ligne ignorée (séparateur introuvable)" : `${ignored.length} lignes ignorées (séparateur introuvable)` }),
          h("ul", { class: "edit-prev" }, ignored.slice(0, 3).map(l => h("li", { class: "truncate muted", text: l }))),
          ignored.length > 3 && more(ignored.length - 3, "autre", "autres"))].filter(Boolean));
    }

    const form = h("form", { method: "dialog", onsubmit: () => onAdd(result) },
      h("h2", { class: "dialog-title", text: "Importer une liste" }),
      h("p", { class: "dialog-text", text: "Une carte par ligne, par exemple « Terme - Définition »." }),
      h("div", { class: "field" }, ta),
      h("div", { class: "edit-choices" }, termC.el, cardC.el),
      preview,
      h("div", { class: "dialog-actions" },
        h("button", { type: "button", class: "btn btn--ghost", onclick: () => d.close("cancel") }, "Annuler"),
        addBtn));
    const d = h("dialog", { class: "dialog edit-import" }, form);
    ui.labelDialog(d, form.querySelector(".dialog-title"), form.querySelector(".dialog-text"));
    d.addEventListener("close", () => d.remove());
    document.body.append(d);
    refresh();
    d.showModal();
    ta.focus();
  }

  let guard = null; // set by the open editor; runs before the router (listener order = load order)
  window.addEventListener("hashchange", e => guard && guard(e));

  EMF.views.edit = function (root, params) {
    const set = params.setId ? store.set(params.setId) : null;
    document.title = (set ? "Modifier le jeu" : "Nouveau jeu") + " - EMFstudy";
    const myHash = location.hash, rows = [], all = [], undos = []; // undos: "Carte supprimée" toasts, closed when the editor goes
    let dirty = false, leaving = false;
    const empty = r => !r.term.value.trim() && !r.def.value.trim();
    const filled = () => rows.filter(r => !empty(r)).length;
    const count = () => { cardsTitle.textContent = `Cartes (${filled()})`; };
    const changed = () => { dirty = true; cardsHint.hidden = true; count(); };
    const closeUndos = () => undos.splice(0).forEach(t => t.close());

    const titleIn = h("input", { id: "edit-title", class: "input", type: "text", maxlength: 120, autocomplete: "off", value: set ? set.title : "", "aria-describedby": "edit-title-hint",
      oninput: () => { dirty = true; titleHint.hidden = true; titleIn.removeAttribute("aria-invalid"); } });
    const titleHint = h("p", { id: "edit-title-hint", class: "hint hint--danger", role: "alert", hidden: true, text: "Donne un titre à ton jeu." });
    const descIn = h("textarea", { id: "edit-desc", class: "textarea edit-desc", rows: 2, maxlength: 300, value: set ? set.description : "", oninput: changed });
    const curFolder = set ? set.folderId : params.folderId;
    const folderIn = h("select", { id: "edit-folder", class: "select", onchange: changed },
      h("option", { value: "", text: "Sans dossier", selected: !curFolder }),
      store.folders().map(f => h("option", { value: f.id, text: f.name, selected: f.id === curFolder })));
    const cardsHint = h("p", { class: "hint hint--danger", role: "alert", hidden: true, text: "Ajoute au moins une carte avec un terme ou une définition." });
    const list = h("ol", { class: "edit-list" }), cardsTitle = h("h2", { class: "section-title" });

    function makeRow(card) {
      const r = { id: card.id, info: card.info }; // info has no editor field: kept as is
      const grow = e => { changed(); fit(e.target); };
      r.num = h("span", { class: "edit-num" });
      r.term = h("textarea", { class: "textarea", rows: 1, maxlength: 2000, value: card.term || "", oninput: grow });
      r.def = h("textarea", { class: "textarea", rows: 1, maxlength: 2000, value: card.def || "", oninput: grow,
        onkeydown: e => {
          // Tab out of the last filled row adds a card (an empty last row, or the limit, lets Tab move on, so keyboard users are never trapped).
          if (e.key === "Tab" && !e.shiftKey && r === rows[rows.length - 1] && !empty(r) && addCard()) e.preventDefault();
        } });
      r.del = h("button", { type: "button", class: "btn btn--ghost btn--icon edit-del", onclick: () => removeRow(r) }, icon("trash"));
      r.li = h("li", { class: "edit-row" }, r.num,
        h("label", { class: "edit-cell edit-cell--term" }, h("span", { class: "edit-cap", text: "Terme" }), r.term),
        h("label", { class: "edit-cell edit-cell--def" }, h("span", { class: "edit-cap", text: "Définition" }), r.def),
        r.del);
      all.push(r); // creation order, for undo
      return r;
    }
    function relabel(from = 0) {
      for (let i = from; i < rows.length; i++) {
        const r = rows[i], n = i + 1;
        r.num.textContent = n;
        r.term.setAttribute("aria-label", "Terme, carte " + n);
        r.def.setAttribute("aria-label", "Définition, carte " + n);
        r.del.setAttribute("aria-label", "Supprimer la carte " + n);
      }
    }
    function addRows(cards, focus) {
      const frag = document.createDocumentFragment(), from = rows.length;
      for (const c of cards) { const r = makeRow(c); rows.push(r); frag.append(r.li); }
      list.append(frag);
      relabel(from);
      for (let i = from; i < rows.length; i++) { fit(rows[i].term); fit(rows[i].def); }
      if (focus) rows[from].term.focus();
    }
    // Adds an empty card unless MAX_CARDS cards are already filled. Returns true when added.
    function addCard() {
      if (filled() >= MAX_CARDS) { ui.toast("Limite de " + MAX_CARDS + " cartes atteinte.", { type: "error" }); return false; }
      addRows([{}], true);
      return true;
    }
    // A filled card can be brought back (same row, same place) from the toast; an empty one just goes.
    function removeRow(r) {
      const i = rows.indexOf(r), wasFilled = !empty(r);
      rows.splice(i, 1);
      r.li.remove();
      changed();
      const auto = !rows.length && (addRows([{}]), rows[0]); // the list never stays empty
      relabel(i);
      rows[Math.min(i, rows.length - 1)].term.focus();
      if (!wasFilled) return;
      undos.push(ui.toast("Carte supprimée", { action: { label: "Annuler", onclick: () => {
        if (rows.includes(r)) return;
        if (auto && rows.includes(auto) && empty(auto)) { rows.splice(rows.indexOf(auto), 1); auto.li.remove(); }
        const next = all.slice(all.indexOf(r) + 1).find(x => rows.includes(x)); // back before its old next neighbour
        list.insertBefore(r.li, next ? next.li : null);
        rows.splice(next ? rows.indexOf(next) : rows.length, 0, r);
        relabel();
        changed();
        r.term.focus();
      } } }));
    }
    function importCards(cards) {
      rows.filter(empty).forEach(r => r.li.remove());
      const keep = rows.filter(r => !empty(r));
      rows.length = 0;
      rows.push(...keep);
      relabel();
      const from = rows.length;
      addRows(cards);
      changed();
      rows[from].li.scrollIntoView({ block: "start" });
      ui.toast(cards.length === 1 ? "1 carte ajoutée" : cards.length + " cartes ajoutées");
    }

    const room = () => MAX_CARDS - filled();

    function save(e) {
      e.preventDefault();
      const title = titleIn.value.trim();
      const cards = rows.map(r => ({ id: r.id, term: r.term.value.trim(), def: r.def.value.trim(), info: r.info })).filter(c => c.term || c.def);
      titleHint.hidden = !!title;
      if (!title) titleIn.setAttribute("aria-invalid", "true");
      cardsHint.hidden = cards.length > 0;
      if (!title) return titleIn.focus();
      if (!cards.length) { rows[0].term.focus(); return; }
      const data = { title, description: descIn.value, folderId: folderIn.value || null, cards };
      const saved = set ? store.updateSet(set.id, data) : store.createSet(data);
      dirty = false;
      closeUndos();
      ui.go("#/jeu/" + saved.id);
      ui.toast("Jeu enregistré");
    }

    // Leaving with unsaved changes: closing the tab (beforeunload), in-app links and Annuler (asked before navigating,
    // so a "stay" leaves no extra history entry), browser Back/Forward (hashchange guard below).
    // The hashchange listener is registered when this file loads, i.e. before the router's own, so it can hold the navigation back and ask first.
    const ask = () => ui.confirm({ title: "Quitter sans enregistrer\u00a0?", message: "Les changements de cette page seront perdus.", confirmLabel: "Quitter", danger: true });
    const leave = target => {
      if (!dirty) return ui.go(target);
      ask().then(ok => { if (ok) { leaving = true; ui.go(target); } });
    };
    const onClick = e => {
      const a = dirty && !leaving && e.button === 0 && !(e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) && e.target.closest && e.target.closest('a[href^="#"]');
      if (a) { e.preventDefault(); leave(a.getAttribute("href")); }
    };
    const onUnload = e => { if (dirty) { e.preventDefault(); e.returnValue = ""; } };
    const onHash = e => {
      if (!dirty || leaving) return;
      e.stopImmediatePropagation();
      const target = location.hash;
      history.replaceState(null, "", myHash);
      ask().then(ok => {
        if (!ok) return;
        leaving = true;
        history.replaceState(null, "", target);
        EMF.app.render();
      });
    };
    window.addEventListener("beforeunload", onUnload);
    document.addEventListener("click", onClick, true);
    guard = onHash;

    const back = set ? "#/jeu/" + set.id : params.folderId ? "#/dossier/" + params.folderId : "#/";
    addRows(set && set.cards.length ? set.cards : [{}, {}, {}]);
    root.append(h("div", { class: "page" },
      h("a", { class: "back-link", href: back }, icon("back"), set ? "Retour au jeu" : params.folderId ? "Retour au dossier" : "Bibliothèque"),
      h("header", { class: "page-head" }, h("div", { class: "page-head-text" }, h("h1", { class: "page-title", text: set ? "Modifier le jeu" : "Nouveau jeu" }))),
      h("form", { class: "edit-form", novalidate: true, onsubmit: save },
        h("div", { class: "panel stack" },
          h("div", { class: "field" }, h("label", { class: "label", for: "edit-title", text: "Titre" }), titleIn, titleHint),
          h("div", { class: "field" }, h("label", { class: "label", for: "edit-desc", text: "Description (facultatif)" }), descIn),
          h("div", { class: "field" }, h("label", { class: "label", for: "edit-folder", text: "Dossier" }), folderIn)),
        h("section", { class: "section" },
          h("div", { class: "edit-cards-head" },
            cardsTitle,
            h("div", { class: "spacer" }),
            h("button", { type: "button", class: "btn btn--sm", onclick: () => importDialog(room(), importCards) }, icon("import"), "Importer une liste"),
            EMF.ai && h("button", { type: "button", class: "btn btn--sm", onclick: () => EMF.photo.dialog(room(), (cards, title) => {
              if (title && !titleIn.value.trim()) { titleIn.value = title.slice(0, 120); titleHint.hidden = true; titleIn.removeAttribute("aria-invalid"); }
              importCards(cards);
            }) }, icon("camera"), "Photo → cartes")),
          cardsHint,
          list,
          h("button", { type: "button", class: "btn btn--block edit-add", onclick: addCard }, icon("plus"), "Ajouter une carte")),
        h("div", { class: "edit-bar" },
          h("button", { type: "button", class: "btn btn--ghost", onclick: () => leave(back) }, "Annuler"),
          h("button", { type: "submit", class: "btn btn--primary" }, icon("check"), set ? "Enregistrer" : "Créer le jeu")))));
    rows.forEach(r => { fit(r.term); fit(r.def); });
    count();
    if (!set) titleIn.focus();

    return () => {
      closeUndos();
      window.removeEventListener("beforeunload", onUnload);
      document.removeEventListener("click", onClick, true);
      guard = null;
    };
  };
})();
