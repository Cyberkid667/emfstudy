/* "Mon IA" page: provider, API key, model and privacy notice. The key only goes through EMF.ai (never kept or shown here). */
EMF.views.ai = function (root) {
  const { ui } = EMF, h = ui.h, ai = EMF.ai;
  document.title = "Mon IA - EMFstudy";
  const page = h("div", { class: "page page--narrow" },
    h("a", { class: "back-link", href: "#/" }, ui.icon("back"), "Bibliothèque"),
    h("header", { class: "page-head" }, h("div", { class: "page-head-text" },
      h("h1", { class: "page-title", text: "Mon IA" }),
      h("p", { class: "page-sub", text: "Branche ton propre compte d'IA pour transformer des photos de tes listes en cartes. Ta clé est le code secret de ton compte d'IA, comme un mot de passe : elle reste dans ce navigateur." }))));
  root.append(page);
  if (!ai) {
    page.append(ui.emptyState({ icon: "ai", title: "IA indisponible", text: "Cette fonction n'a pas pu se charger. Recharge la page pour réessayer." }));
    return;
  }

  let testing = null, shownProvider = null; // testing = AbortController of the running key test
  const stop = () => { if (testing) { testing.abort(); testing = null; } };
  const prov = () => ai.providers.find(p => p.id === ai.config().provider) || ai.providers[0];
  const errText = e => (e && typeof e.message === "string" && e.message) || "Une erreur inattendue est survenue. Réessaie.";

  // Provider
  const radios = ai.providers.map(p => h("input", { type: "radio", name: "ai-provider", value: p.id }));
  const help = h("p", { class: "hint" });
  const keyLink = h("a", { class: "btn btn--sm", target: "_blank", rel: "noopener noreferrer" }, "Obtenir une clé", h("span", { class: "sr-only", text: " (nouvel onglet)" }));

  // Key
  // iPhone/iPad: "new-password" makes Safari fill in a generated strong password, so "off" there.
  const ios = /iP(hone|ad|od)/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
  const keyIn = h("input", { id: "ai-key", class: "input ai-key-input", type: "password", autocomplete: ios ? "off" : "new-password", autocorrect: "off", "data-lpignore": "true", "data-1p-ignore": true, spellcheck: "false", autocapitalize: "off", placeholder: "Colle ta clé ici", oninput: sync });
  const eye = h("button", { type: "button", class: "btn btn--icon", "aria-label": "Afficher la clé", "aria-pressed": "false", "aria-controls": "ai-key", onclick: () => reveal(keyIn.type === "password") });
  const keyLabel = h("label", { class: "label", for: "ai-key" });
  const status = h("p", { class: "ai-status" });
  const msg = h("p", { class: "hint ai-msg", role: "status" });
  const testBtn = h("button", { type: "button", class: "btn", onclick: test });
  const clearBtn = h("button", { type: "button", class: "btn btn--ghost ai-clear", onclick: erase }, ui.icon("trash"), "Effacer ma clé");

  // Model
  const model = h("select", { id: "ai-model", class: "select", onchange: () => ai.setModel(model.value) });

  // Spending (the API gives no way to read the account balance with a normal key: link to the billing page instead)
  const spentEl = h("p", { class: "ai-status" });
  const billLink = h("a", { class: "btn btn--sm", target: "_blank", rel: "noopener noreferrer" }, "Voir mon solde", h("span", { class: "sr-only", text: " (nouvel onglet)" }));

  function reveal(show) {
    keyIn.type = show ? "text" : "password";
    eye.setAttribute("aria-pressed", String(show));
    eye.replaceChildren(ui.icon(show ? "eye-off" : "eye"));
  }
  function say(text, kind) {
    msg.textContent = text;
    msg.className = "hint ai-msg" + (kind === "ok" ? " ai-msg--ok" : kind === "err" ? " hint--danger" : "");
  }
  function busy(on) {
    testBtn.replaceChildren(on ? "Test en cours…" : "Tester ma clé");
    if (on) testBtn.setAttribute("aria-busy", "true"); else testBtn.removeAttribute("aria-busy");
    sync();
  }

  // Saves what is typed in the field, if anything. -> false when the key was refused (message shown).
  async function saveTyped() {
    if (!keyIn.value.trim()) return true;
    try { await ai.setKey(keyIn.value); }
    catch (e) { say(errText(e), "err"); keyIn.setAttribute("aria-invalid", "true"); keyIn.focus(); return false; }
    keyIn.value = "";
    keyIn.removeAttribute("aria-invalid");
    reveal(false);
    sync();
    return true;
  }
  async function save(e) {
    e.preventDefault();
    if (!keyIn.value.trim()) { say("Colle d'abord ta clé dans le champ.", "err"); return keyIn.focus(); }
    stop();
    if (await saveTyped()) say("Clé enregistrée. Tu peux la tester.", "ok");
  }
  async function test() {
    stop();
    if (!await saveTyped()) return;
    if (!ai.ready()) { say("Colle d'abord ta clé dans le champ.", "err"); return keyIn.focus(); }
    const c = testing = new AbortController();
    say("");
    busy(true);
    try {
      await ai.test({ signal: c.signal });
      if (!c.signal.aborted) say("Ça marche\u00a0! Ta clé fonctionne.", "ok");
    } catch (e) {
      if (!c.signal.aborted) say(errText(e), "err");
    }
    if (testing === c) testing = null;
    if (!testing) busy(false);
    if (document.activeElement === document.body || !document.activeElement) testBtn.focus();
  }
  // Erases the keys of both providers: on a shared computer no key may stay behind (the chosen provider is kept).
  async function erase() {
    if (!await ui.confirm({ title: "Effacer ta clé\u00a0?", message: "Tes clés (Claude et Gemini) seront effacées de ce navigateur.", confirmLabel: "Effacer", danger: true })) return;
    stop();
    busy(false);
    const id = prov().id;
    ai.clearAll();
    ai.setProvider(id);
    sync();
    say("Clé effacée.", "ok");
    keyIn.focus();
  }

  function sync() {
    const cfg = ai.config(), p = prov();
    radios.forEach(r => { r.checked = r.value === p.id; });
    help.textContent = p.keyHelp || "";
    keyLink.href = p.keyUrl;
    keyLabel.textContent = "Ta clé " + p.name + " (le code secret de ton compte)";
    status.replaceChildren(cfg.hasKey
      ? h("span", { class: "badge badge--success" }, ui.icon("check"), "Clé enregistrée, finit par " + String(cfg.keyHint || "").replace(/^[…*•.\s]+/, ""))
      : h("span", { class: "badge", text: "Aucune clé enregistrée" }));
    if (shownProvider !== p.id) {
      shownProvider = p.id;
      model.replaceChildren(...p.models.map(m => h("option", { value: m.id, text: m.label })));
    }
    model.value = cfg.model;
    spentEl.textContent = "Dépensé avec Claude depuis cet appareil : " + ai.price(ai.spent()) + " (dollar US)";
    billLink.hidden = !p.billUrl;
    if (p.billUrl) billLink.href = p.billUrl;
    testBtn.disabled = !!testing || !(cfg.hasKey || keyIn.value.trim());
    clearBtn.disabled = !(cfg.hasKey || cfg.anyKey);
  }

  page.append(h("div", { class: "ai-sections" },
    h("section", { class: "panel" },
      h("fieldset", { class: "ai-providers", onchange: e => { stop(); busy(false); say(""); keyIn.value = ""; ai.setProvider(e.target.value); sync(); } },
        h("legend", { class: "section-title", text: "Ton IA" }),
        ai.providers.map((p, i) => h("label", { class: "ai-provider" }, radios[i],
          h("span", { class: "ai-provider-name", text: p.name }),
          h("span", { class: "badge" + (p.free ? " badge--success" : ""), text: p.free ? "gratuit possible" : "payant" })))),
      h("div", { class: "ai-help" }, help, keyLink),
      h("p", { class: "hint ai-age", text: "Les fournisseurs demandent d'avoir 18 ans pour créer une clé : si tu as moins de 18 ans, demande à un adulte de la créer." })),
    h("section", { class: "panel" },
      h("h2", { class: "section-title", text: "Ta clé" }),
      status,
      h("form", { class: "ai-key-form", novalidate: true, onsubmit: save },
        h("div", { class: "field" }, keyLabel, h("div", { class: "ai-key-row" }, keyIn, eye)),
        h("div", { class: "ai-actions" },
          h("button", { type: "submit", class: "btn btn--primary" }, ui.icon("check"), "Enregistrer"),
          testBtn,
          h("div", { class: "spacer" }),
          clearBtn)),
      msg),
    h("section", { class: "panel" },
      h("div", { class: "field" }, h("label", { class: "label ai-model-label", for: "ai-model", text: "Modèle" }), model)),
    h("section", { class: "panel" },
      h("h2", { class: "section-title", text: "Tes dépenses" }),
      spentEl,
      h("p", { class: "hint", text: "Estimation d'après les tarifs de Claude. L'appli ne peut pas lire le solde de ton compte : il s'affiche sur la page de facturation de Claude." }),
      billLink),
    h("section", { class: "panel ai-privacy" },
      h("h2", { class: "section-title", text: "Ta vie privée" }),
      h("ul", null,
        h("li", { text: "Ta clé est enregistrée seulement dans ce navigateur, sur cet appareil. Elle est envoyée uniquement à l'IA choisie (Anthropic pour Claude, Google pour Gemini)." }),
        h("li", { text: "Tes photos sont envoyées à cette IA pour être lues. N'y mets rien de personnel." }),
        h("li", { text: "Sur un ordinateur partagé (école, bibliothèque), efface ta clé avant de partir." }),
        h("li", { text: "Si tu ouvres EMFstudy en double-cliquant le fichier, d'autres fichiers HTML ouverts de la même façon peuvent lire ta clé : n'ouvre pas de fichiers .html inconnus, ou efface ta clé après usage." }),
        h("li", { text: "Avec une clé Gemini gratuite, Google peut utiliser ce que tu envoies pour améliorer ses produits." }),
        h("li", { text: "Ta clé, c'est comme un mot de passe : ne la donne à personne. Si ton navigateur propose de l'enregistrer comme mot de passe, refuse." })))));
  reveal(false);
  busy(false);

  const unsub = ai.subscribe ? ai.subscribe(sync) : null;
  return () => { stop(); if (typeof unsub === "function") unsub(); };
};
