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
  let mode = "", q = "", raw = ""; // mode: "" | "term" | "def" (the hidden column)
  const shown = new Set(); // indexes of the cards whose hidden cell was shown (cleared when the mode changes)

  const search = h("input", { class: "input", type: "search", placeholder: "Chercher un mot…", "aria-label": "Chercher un mot", autocomplete: "off", autocapitalize: "off", autocorrect: "off", spellcheck: "false", oninput: e => { raw = e.target.value.trim(); q = key(raw); paint(); } });
  const count = h("span", { class: "list-count muted", role: "status", "aria-live": "polite" });
  const MODES = [["", "Tout voir"], ["term", "Cacher les termes"], ["def", "Cacher les définitions"]];
  const chips = MODES.map(([m, label]) => h("button", { type: "button", class: "chip", "aria-pressed": "false", onclick: () => { mode = m; shown.clear(); paint(); } }, label));
  const hint = h("p", { class: "muted list-hint", id: "list-hint" });
  const reset = h("button", { type: "button", class: "btn btn--secondary btn--sm", hidden: true, onclick: () => { shown.clear(); paint(); chips.find(b => b.getAttribute("aria-pressed") === "true").focus(); } }, ui.icon("eye-off"), "Tout recacher");
  const body = h("tbody");
  const table = h("table", { class: "list-table" },
    h("thead", null, h("tr", null, ...["Terme", "Définition", "Infos"].map(t => h("th", { scope: "col" }, t)), h("th", { scope: "col", class: "list-say" }, h("span", { class: "sr-only", text: "Écouter" })))), body);
  const none = h("div", { class: "panel list-empty", hidden: true });
  const wrap = h("div", { class: "panel list-wrap" }, table);

  // A cell of the hidden column: blurred, shows on click / Enter / Space; stays a button (to hide it again).
  // Hidden: named after the neighbour word. Shown: no label, so its content is read, and aria-pressed tells it can be hidden again.
  function cell(kind, k, value, near, ...kids) {
    const td = h("td", { class: "list-" + kind }, h("span", { class: "list-in" }, kids));
    if (mode !== kind || !value) return td;
    const what = kind === "def" ? "la définition" : "le terme", of = near ? " de " + near : "";
    const sync = () => {
      const on = shown.has(k);
      td.classList.toggle("is-hidden", !on);
      if (on) { td.removeAttribute("aria-label"); td.setAttribute("aria-pressed", "true"); }
      else { td.setAttribute("aria-label", "Montrer " + what + of); td.removeAttribute("aria-pressed"); }
      reset.hidden = !shown.size;
    };
    td.setAttribute("role", "button"); td.tabIndex = 0; sync();
    const toggle = () => { shown.has(k) ? shown.delete(k) : shown.add(k); sync(); };
    td.onclick = toggle;
    td.onkeydown = e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); toggle(); } };
    return td;
  }
  function row(c, k) {
    const i = c.info || {}, art = ART[String(i.article || "").trim().toLowerCase()], t = (c.term || "").trim(), a = String(i.article || "").trim();
    const split = art && t.toLowerCase().startsWith(a.toLowerCase() + " ");
    const examples = (Array.isArray(i.examples) ? i.examples : []).filter(Boolean);
    const sp = EMF.speak.button(c.term, lang);
    const tc = cell("term", k, t, (c.def || "").trim(),
        h("strong", null, split ? [h("span", { class: "art art--" + art, text: t.slice(0, a.length) }), " " + t.slice(a.length + 1)] : t),
        i.plural && h("span", { class: "muted list-pl", text: "pl. " + i.plural }));
    if (lang) tc.lang = lang;
    if (sp && mode !== "term") sp.setAttribute("aria-label", "Écouter " + t); // never says a hidden term
    return h("tr", null, tc,
      cell("def", k, (c.def || "").trim(), t, c.def || ""),
      h("td", { class: "list-info muted" }, i.forms && h("span", { text: ui.commas(i.forms) }), examples.map(e => h("em", { class: "list-ex", text: "«\u00a0" + e + "\u00a0»" }))),
      h("td", { class: "list-say" }, sp));
  }
  function paint() {
    chips.forEach((b, k) => b.setAttribute("aria-pressed", String(MODES[k][0] === mode)));
    hint.textContent = mode ? "Touche une case floue pour la montrer." : "Cache une colonne pour t'interroger.";
    reset.hidden = !shown.size;
    const rows = cards.map((c, k) => [c, k]).filter(([, k]) => hay[k].includes(q));
    count.textContent = rows.length + (rows.length > 1 ? " mots" : " mot");
    wrap.hidden = !rows.length; none.hidden = !!rows.length;
    body.replaceChildren(...rows.map(([c, k]) => row(c, k)));
    if (!rows.length) none.replaceChildren(ui.emptyState({
      icon: "list", title: "Aucun résultat", text: "Aucun mot ne contient «\u00a0" + raw + "\u00a0».",
      action: h("button", { type: "button", class: "btn", onclick: () => { search.value = ""; raw = q = ""; paint(); search.focus(); } }, "Effacer la recherche") }));
  }

  const head = ui.studyHead({ mode: "Liste", title: set.title, back: setHref, exitLabel: "Retour au jeu" });
  root.append(h("div", { class: "page list-page" },
    head.el,
    h("div", { class: "list-tools" }, search, count),
    h("div", { class: "list-modes" },
      h("div", { class: "list-modes-row" },
        h("div", { class: "chips", role: "group", "aria-label": "Colonne à cacher", "aria-describedby": "list-hint" }, chips), reset),
      hint),
    wrap, none));
  paint();
  return () => {};
};
