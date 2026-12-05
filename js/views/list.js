/* "Liste" page of a set (#/jeu/<id>/liste): every word in a searchable table; a column can be hidden to quiz yourself. */
EMF.views.list = function (root, params) {
  const { store, ui, exercise: ex } = EMF, h = ui.h, id = params.id || params.setId;
  const set = store.set(id);
  const cards = set ? set.cards.filter(c => (c.term || "").trim() || (c.def || "").trim()) : [];
  const setHref = "#/jeu/" + encodeURIComponent(id);

  if (!cards.length) {
    document.title = "Liste - EMFstudy";
    root.append(h("div", { class: "page page--narrow" },
      h("a", { class: "back-link", href: set ? setHref : "#/" }, ui.icon("back"), set ? "Retour au jeu" : "Retour à la bibliothèque"),
      ui.emptyState({
        icon: "cards", title: "Aucun mot à lister",
        text: set ? "Ce jeu n'a pas encore de mots. Retourne au jeu pour en ajouter." : "Ce jeu n'existe pas (ou plus).",
        action: h("a", { class: "btn btn--primary", href: set ? setHref : "#/" }, ui.icon("back"), set ? "Retour au jeu" : "Bibliothèque"),
      })));
    return () => {};
  }

  document.title = "Liste - " + set.title + " - EMFstudy";
  const lang = EMF.speak.langOf(set);
  const key = s => ex.norm(s).normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  const hay = cards.map(c => key([c.term, c.def, ...(c.info && c.info.examples || []), c.info && c.info.forms].filter(Boolean).join(" ")));
  const ART = { der: "der", die: "die", das: "das" };
  let mode = "", q = ""; // mode: "" | "term" | "def" (the hidden column)

  const search = h("input", { class: "input", type: "search", placeholder: "Chercher un mot…", "aria-label": "Chercher un mot", autocomplete: "off", autocapitalize: "off", autocorrect: "off", spellcheck: "false", oninput: e => { q = key(e.target.value); paint(); } });
  const count = h("span", { class: "list-count muted", role: "status", "aria-live": "polite" });
  const MODES = [["", "Tout voir"], ["term", "Cacher les termes"], ["def", "Cacher les définitions"]];
  const chips = MODES.map(([m, label]) => h("button", { type: "button", class: "chip", "aria-pressed": "false", onclick: () => { mode = m; paint(); } }, label));
  const body = h("tbody");

  // A cell of the hidden column: blurred, reveals on click / Enter / Space (role button only while hidden).
  function cell(kind, ...kids) {
    const td = h("td", { class: "list-" + kind }, h("span", { class: "list-in" }, kids));
    if (mode !== kind) return td;
    const sync = () => {
      const hid = td.classList.contains("is-hidden");
      if (hid) { td.setAttribute("role", "button"); td.setAttribute("aria-label", "Montrer la réponse"); }
      else { td.removeAttribute("role"); td.removeAttribute("aria-label"); }
    };
    const toggle = () => { td.classList.toggle("is-hidden"); sync(); };
    td.classList.add("is-hidden"); td.tabIndex = 0; sync();
    td.onclick = toggle;
    td.onkeydown = e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); toggle(); } };
    return td;
  }
  function row(c) {
    const i = c.info || {}, art = ART[String(i.article || "").trim().toLowerCase()], t = (c.term || "").trim(), a = String(i.article || "").trim();
    const split = art && t.toLowerCase().startsWith(a.toLowerCase() + " ");
    const examples = (Array.isArray(i.examples) ? i.examples : []).filter(Boolean);
    const sp = EMF.speak.button(c.term, lang);
    const tc = cell("term",
        h("strong", null, split ? [h("span", { class: "art art--" + art, text: t.slice(0, a.length) }), " " + t.slice(a.length + 1)] : t),
        i.plural && h("span", { class: "muted list-pl", text: "pl. " + i.plural }));
    if (lang) tc.lang = lang;
    return h("tr", null, tc,
      cell("def", c.def || ""),
      h("td", { class: "list-info muted" }, i.forms && h("span", { text: ui.commas(i.forms) }), examples.map(e => h("em", { class: "list-ex", text: "« " + e + " »" }))),
      h("td", { class: "list-say" }, sp));
  }
  function paint() {
    chips.forEach((b, k) => b.setAttribute("aria-pressed", String(MODES[k][0] === mode)));
    const rows = cards.filter((c, k) => hay[k].includes(q));
    count.textContent = rows.length + (rows.length > 1 ? " mots" : " mot");
    body.replaceChildren(...(rows.length ? rows.map(row) : [h("tr", null, h("td", { class: "list-none muted", colspan: 4, text: "Aucun mot trouvé." }))]));
  }

  const th = (t, cls) => h("th", { scope: "col", class: cls }, t);
  const table = h("table", { class: "list-table" },
    h("thead", null, h("tr", null, th("Terme"), th("Définition"), th("Infos"), h("th", { scope: "col", class: "list-say" }, h("span", { class: "sr-only", text: "Écouter" })))), body);
  root.append(h("div", { class: "page list-page" },
    h("a", { class: "back-link", href: setHref }, ui.icon("back"), "Retour au jeu"),
    h("header", { class: "page-head" }, h("div", { class: "page-head-text" },
      h("p", { class: "cloze-kicker", text: "Liste" }),
      h("h1", { class: "page-title", text: set.title }))),
    h("div", { class: "list-tools" }, search, count),
    h("div", { class: "chips", role: "group", "aria-label": "Colonne à cacher" }, chips),
    h("div", { class: "panel list-wrap" }, table),
    h("p", { class: "muted list-hint", text: "Avec une colonne cachée, touche une case pour voir la réponse." })));
  paint();
  return () => {};
};
