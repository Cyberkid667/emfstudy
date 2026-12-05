/* "Paramètres" page (#/parametres): theme, card options, link to Mon IA, backup / restore / erase, about.
   EMF.views.settings(root) -> cleanup. Reads and writes EMF.store.settings() / setSetting() and re-reads on every store change.
   Data actions go through EMF.transfer.exportAll() / restoreFromFile(), EMF.store.eraseAll(), EMF.ai.clearAll() / resetSpent();
   each one is guarded, a missing module only disables its button. EMF.VERSION is shown when defined. */
EMF.views.settings = function (root) {
  const { ui, store } = EMF, h = ui.h;
  document.title = "Paramètres - EMFstudy";

  // Segmented control (radio group): options = [[value, label]], key = the store setting it drives.
  const radios = {};
  function segmented(key, legend, options) {
    radios[key] = options.map(([v]) => h("input", { type: "radio", name: "set-" + key, value: v }));
    return h("fieldset", { class: "set-seg", onchange: e => store.setSetting(key, e.target.value) },
      h("legend", { class: "label", text: legend }),
      h("div", { class: "set-seg-row" }, options.map(([, label], i) => h("label", { class: "set-seg-opt" }, radios[key][i], h("span", { text: label })))));
  }
  // On/off switch: a checkbox with role="switch" inside a full-width label.
  const switches = {};
  function toggle(key, label) {
    return h("label", { class: "set-row" }, h("span", { text: label }),
      switches[key] = h("input", { type: "checkbox", role: "switch", class: "set-switch", onchange: e => store.setSetting(key, e.target.checked) }));
  }

  const can = (obj, fn) => !!obj && typeof obj[fn] === "function";
  const exportBtn = h("button", { type: "button", class: "btn", onclick: () => EMF.transfer.exportAll() }, ui.icon("export"), "Exporter une sauvegarde");
  const restoreBtn = h("button", { type: "button", class: "btn", onclick: () => EMF.transfer.restoreFromFile() }, ui.icon("reset"), "Restaurer une sauvegarde");
  const eraseBtn = h("button", { type: "button", class: "btn btn--danger", onclick: erase }, ui.icon("trash"), "Effacer toutes mes données");
  exportBtn.disabled = !can(EMF.transfer, "exportAll");
  restoreBtn.disabled = !can(EMF.transfer, "restoreFromFile");
  eraseBtn.disabled = !can(store, "eraseAll");

  async function erase() {
    if (!await ui.confirm({
      title: "Tout effacer\u00a0?",
      message: "Tes jeux, tes dossiers, ta progression, tes réglages et ta clé d'IA seront effacés de cet appareil. Tu ne pourras pas les récupérer, sauf avec une sauvegarde.",
      confirmLabel: "Tout effacer", danger: true,
    })) return;
    store.eraseAll();
    if (can(EMF.ai, "clearAll")) EMF.ai.clearAll();
    if (can(EMF.ai, "resetSpent")) EMF.ai.resetSpent();
    ui.toast("Toutes tes données ont été effacées");
  }

  function sync() {
    const st = store.settings();
    ["theme", "frontSide"].forEach(k => radios[k].forEach(r => { r.checked = r.value === st[k]; }));
    ["shuffle", "starredOnly"].forEach(k => { switches[k].checked = !!st[k]; });
  }

  const page = h("div", { class: "page page--narrow" },
    h("a", { class: "back-link", href: "#/" }, ui.icon("back"), "Bibliothèque"),
    h("header", { class: "page-head" }, h("div", { class: "page-head-text" },
      h("h1", { class: "page-title", text: "Paramètres" }),
      h("p", { class: "page-sub", text: "Règle l'apparence, les cartes et tes données." }))),
    h("div", { class: "set-sections" },
      h("section", { class: "panel" },
        h("h2", { class: "section-title", text: "Apparence" }),
        segmented("theme", "Thème", [["auto", "Auto"], ["light", "Clair"], ["dark", "Sombre"]]),
        h("p", { class: "hint", text: "Auto suit le mode clair ou sombre de ton appareil." })),
      h("section", { class: "panel" },
        h("h2", { class: "section-title", text: "Cartes" }),
        toggle("shuffle", "Mélanger les cartes"),
        toggle("starredOnly", "Seulement les étoilées"),
        segmented("frontSide", "Face montrée en premier", [["term", "Terme"], ["def", "Définition"]])),
      h("section", { class: "panel" },
        h("h2", { class: "section-title", text: "Mon IA" }),
        h("p", { class: "hint", text: "Branche ton compte d'IA pour transformer des photos en cartes, et gère ta clé." }),
        h("a", { class: "btn set-act", href: "#/ia" }, ui.icon("ai"), "Ouvrir Mon IA")),
      h("section", { class: "panel" },
        h("h2", { class: "section-title", text: "Mes données" }),
        h("p", { class: "hint", text: "Tout est gardé sur cet appareil seulement, pour cette adresse. Pour changer d'appareil ou garder une copie de secours, exporte un fichier de sauvegarde puis restaure-le." }),
        h("div", { class: "set-actions" }, exportBtn, restoreBtn),
        h("div", { class: "set-danger" },
          h("p", { class: "hint hint--danger", text: "Zone dangereuse : cette action efface tout, sans retour possible." }),
          eraseBtn)),
      h("section", { class: "panel set-about" },
        h("h2", { class: "section-title", text: "À propos" }),
        h("p", null, h("strong", { text: "EMFstudy" }), EMF.VERSION ? h("span", { class: "badge", text: "version " + EMF.VERSION }) : null),
        h("ul", null,
          h("li", { text: "iPhone : ouvre le site dans Safari, touche Partager, puis « Sur l'écran d'accueil »." }),
          h("li", { text: "Android : ouvre le menu du navigateur, puis « Installer l'application »." }),
          h("li", { text: "Tes jeux restent sur ton appareil. Seules les photos que tu envoies à l'IA en sortent." })))));
  root.append(page);
  sync();

  const unsub = store.subscribe(sync);
  return () => { if (typeof unsub === "function") unsub(); };
};
