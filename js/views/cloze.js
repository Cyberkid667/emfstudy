/* "Texte à trous" page of a set: word bank + blanks, typed answers, correction with the fix. Texts come from set.exercises.texts. */
EMF.views.cloze = function (root, params) {
  const { store, ui, exercise: ex } = EMF, h = ui.h, id = params.id || params.setId;
  const set = store.set(id);
  const texts = set && set.exercises && Array.isArray(set.exercises.texts)
    ? set.exercises.texts.filter(t => t && typeof t.text === "string" && /\[[^\]]+\]/.test(t.text)) : [];
  const setHref = "#/jeu/" + encodeURIComponent(id);

  if (!texts.length) {
    document.title = "Texte à trous - EMFstudy";
    root.append(h("div", { class: "page page--narrow" },
      h("a", { class: "back-link", href: set ? setHref : "#/" }, ui.icon("back"), set ? "Retour au jeu" : "Retour à la bibliothèque"),
      ui.emptyState({
        icon: "cards", title: "Pas encore de texte à trous",
        text: set ? "Ce jeu n'a pas encore de texte à trous. Retourne au jeu pour continuer à le réviser." : "Ce jeu n'existe pas (ou plus).",
        action: h("a", { class: "btn btn--primary", href: set ? setHref : "#/" }, ui.icon("back"), set ? "Retour au jeu" : "Bibliothèque"),
      })));
    return () => {};
  }

  document.title = "Texte à trous - " + set.title + " - EMFstudy";
  const answers = texts.flatMap(t => [...t.text.matchAll(/\[([^\]]+)\]/g)].map(m => m[1]));
  let idx = 0, items = [];

  const picks = texts.map((_, i) => h("button", { type: "button", class: "chip", "aria-pressed": "false", onclick: () => load(i) }, "Texte " + (i + 1)));
  const title = h("h2", { class: "cloze-title" });
  const bank = h("div", { class: "bank", "aria-label": "Mots à placer" });
  const body = h("p", { class: "cloze" });
  const bar = h("div");
  const result = h("p", { class: "result", role: "status" });

  function load(i) {
    idx = i;
    picks.forEach((b, k) => b.setAttribute("aria-pressed", String(k === i)));
    title.textContent = texts[i].title || "Texte " + (i + 1);
    result.textContent = ""; result.className = "result";
    items = ex.makeCloze(body, texts[i].text, "t" + i);
    ex.makeBank(bank, items);
  }
  function check() {
    const ok = ex.gradeItems(items), all = ok === items.length;
    result.textContent = ok + " / " + items.length + (all ? ", parfait\u00a0!" : " juste");
    result.className = "result" + (all ? " result--good" : "");
  }

  ex.charBar(bar, ex.specialChars([...answers, ...set.cards.map(c => c.term)]));
  root.append(h("div", { class: "page page--study cloze-page" },
    h("a", { class: "back-link", href: setHref }, ui.icon("back"), "Retour au jeu"),
    h("header", { class: "page-head" }, h("div", { class: "page-head-text" },
      h("p", { class: "cloze-kicker", text: "Texte à trous" }),
      h("h1", { class: "page-title", text: set.title }))),
    h("section", { class: "panel cloze-panel", dataset: { charscope: "" } },
      texts.length > 1 && h("div", { class: "chips", role: "group", "aria-label": "Choisir un texte" }, picks),
      title,
      h("p", { class: "muted", text: "Touche un mot de la liste pour remplir le prochain trou, ou écris-le toi-même." }),
      bank, body, bar,
      h("div", { class: "row cloze-actions" },
        h("button", { type: "button", class: "btn btn--primary", onclick: check }, ui.icon("check"), "Corriger"),
        h("button", { type: "button", class: "btn btn--ghost", onclick: () => load(idx) }, ui.icon("reset"), "Recommencer")),
      result)));
  load(0);
  return () => {};
};
