/* Shared AI dialogs (styles in css/views/edit.css):
   EMF.photo.dialog(room, onAdd, { direct })  photos -> cards; onAdd(cards, title, want). direct = home "Photo → révision":
                                               asks what to create (want: "trois" | "cartes" | "trous" | "examen") and the set title.
   EMF.photo.exercises(setId, want, target, { replace })  busy dialog: EMF.ai.makeExercises -> store, then go(target).
   EMF.photo.choice(...)                      chips radio group (also used by the editor's import dialog). */
(function () {
  const { store, ui } = EMF, { h, icon } = ui;
  const MAX_CARDS = 2000;
  // Names the dialog after its current title (the steps swap the form content, so call it again after each swap).
  const nameDialog = d => ui.labelDialog(d, d.querySelector(".dialog-title"), d.querySelector(".dialog-text"));
  const FIT = !CSS.supports("field-sizing", "content"); // JS auto-grow only where the CSS one is missing
  const fit = t => { if (FIT && t.isConnected) { t.style.height = "auto"; t.style.height = t.scrollHeight + 4 + "px"; } };
  const errText = e => (e && typeof e.message === "string" && e.message) || "Une erreur inattendue est survenue. Réessaie.";
  // x: a result or an error of EMF.ai. Failed runs are billed too, so errors show it as well.
  const costNote = x => (x && x.cost > 0 ? " Coût : " + EMF.ai.price(x.cost) + " (dollar US)." : "");

  // Radio group drawn as chips; the last option ("?") shows a small text field. get() -> the real separator string.
  function choice(legend, name, options, value, onchange) {
    const other = h("input", { class: "input edit-other", type: "text", maxlength: 10, autocomplete: "off", "aria-label": legend + " : autre séparateur", oninput: onchange, hidden: true });
    const radios = options.map(([, v]) => h("input", { type: "radio", name, value: v, checked: v === value }));
    const sync = () => { other.hidden = radio().value !== "?"; };
    const radio = () => radios.find(r => r.checked);
    const get = () => { const v = radio().value; return v === "?" ? other.value : v; };
    const el = h("fieldset", { class: "edit-choice", onchange: e => { sync(); if (e.target !== other) onchange(); } },
      h("legend", { class: "label", text: legend }),
      h("div", { class: "chips" }, options.map(([label], i) => h("label", { class: "edit-opt" }, radios[i], h("span", { class: "chip", text: label })))),
      other);
    return { el, get, set(v) { radios.forEach(r => { r.checked = r.value === v; }); sync(); } };
  }

  // No key yet: same explanation shell for every AI entry point.
  function noKey(form, d, title, text, cancelBtn) {
    const go = h("a", { class: "btn btn--primary", href: "#/ia" }, icon("ai"), "Configurer mon IA");
    form.append(h("h2", { class: "dialog-title", text: title }), h("p", { class: "dialog-text", text }), h("div", { class: "dialog-actions" }, cancelBtn, go));
    nameDialog(d);
    document.body.append(d);
    d.showModal();
    go.focus();
  }

  // Photos -> cards through the pupil's own AI (EMF.ai): pick photos, analyse, review, then onAdd(cards, title, want).
  function dialog(room, onAdd, { direct = false } = {}) {
    const ai = EMF.ai, hasKey = ai.ready();
    const files = [], urls = new Map(); // File -> object URL of its thumbnail
    let ctrl = null, collect = null, title = ""; // ctrl: running analysis; collect: review step's card reader
    const want = direct && choice("Que veux-tu créer\u00a0?", "photo-want", [["Les trois", "trois"], ["Cartes", "cartes"], ["Texte à trous", "trous"], ["Examen blanc", "examen"]], "trois", () => {});
    const titleIn = direct && h("input", { id: "photo-title", class: "input", type: "text", maxlength: 120, autocomplete: "off" });
    const form = h("form", { method: "dialog", onsubmit: e => {
      if (!collect) return e.preventDefault();
      onAdd(collect(), direct ? titleIn.value.trim() || "Vocabulaire" : title, direct ? want.get() : "cartes");
    } });
    const d = h("dialog", { class: hasKey ? "dialog edit-import edit-photo" : "dialog edit-photo" }, form);
    // Annuler stops a running analysis (photos kept); at the review step it asks first, the suggested cards cost an AI call.
    const cancel = async () => {
      if (ctrl) return ctrl.abort();
      if (collect && !await ui.confirm({ title: "Abandonner ces cartes\u00a0?", message: direct ? "Les cartes proposées par l'IA ne seront pas enregistrées." : "Les cartes proposées par l'IA ne seront pas ajoutées à ton jeu.", confirmLabel: "Abandonner", danger: true })) return;
      d.close("cancel");
    };
    const cancelBtn = h("button", { type: "button", class: "btn btn--ghost", onclick: cancel }, "Annuler");
    const name = direct ? "Photo → révision" : "Photo → cartes";
    const head = text => [h("h2", { class: "dialog-title", text: name }), h("p", { class: "dialog-text", text })];
    d.addEventListener("cancel", e => { if (ctrl || collect) { e.preventDefault(); cancel(); } }); // Escape / Android back = Annuler
    d.addEventListener("close", () => { if (ctrl) ctrl.abort(); urls.forEach(u => URL.revokeObjectURL(u)); d.remove(); });

    if (!hasKey) return noKey(form, d, name, "Prends en photo une liste de vocabulaire : ton IA en fait des cartes. Pour ça, branche d'abord ton propre compte d'IA (Claude ou Gemini) avec ta clé.", cancelBtn);

    const cfg = ai.config(), prov = ai.providers.find(p => p.id === cfg.provider);
    const input = h("input", { type: "file", accept: "image/*", multiple: true, hidden: true, onchange: () => { addFiles([...input.files]); input.value = ""; } });
    // Touch screens: a "take a photo" button (camera, one shot) next to the gallery picker.
    const touch = matchMedia("(pointer: coarse)").matches;
    const shot = touch && h("input", { type: "file", accept: "image/*", capture: "environment", hidden: true, onchange: () => { addFiles([...shot.files]); shot.value = ""; } });
    const snapBtn = touch && h("button", { type: "button", class: "btn btn--primary btn--block", onclick: () => shot.click() }, icon("camera"), "Prendre une photo");
    const pickBtn = touch ? h("button", { type: "button", class: "btn btn--block", onclick: () => input.click() }, icon("import"), "Choisir dans mes photos")
      : h("button", { type: "button", class: "btn btn--block edit-photo-pick", onclick: () => input.click() }, icon("camera"), "Choisir des photos");
    const thumbs = h("ul", { class: "edit-thumbs" });
    const count = h("p", { class: "hint edit-photo-count" });
    const status = h("div", { class: "edit-photo-status", "aria-live": "polite" });
    const err = h("p", { class: "hint hint--danger edit-photo-err", role: "alert" });
    const analyse = h("button", { type: "button", class: "btn btn--primary", onclick: run });

    function addFiles(list) {
      const free = ai.MAX_PHOTOS - files.length;
      list.slice(0, Math.max(0, free)).forEach(f => { files.push(f); urls.set(f, URL.createObjectURL(f)); });
      err.textContent = list.length > free ? `${ai.MAX_PHOTOS} photos au maximum : les autres n'ont pas été ajoutées.` : "";
      status.replaceChildren();
      draw();
    }
    function removeFile(i) {
      URL.revokeObjectURL(urls.get(files[i]));
      urls.delete(files[i]);
      files.splice(i, 1);
      err.textContent = "";
      draw();
      const dels = thumbs.querySelectorAll(".edit-thumb-del");
      (dels[Math.min(i, dels.length - 1)] || pickBtn).focus();
    }
    function draw() {
      const n = files.length, busy = !!ctrl;
      thumbs.replaceChildren(...files.map((f, i) => h("li", { class: "edit-thumb" },
        h("img", { src: urls.get(f), alt: "Photo " + (i + 1) }),
        h("button", { type: "button", class: "btn btn--icon btn--sm edit-thumb-del", "aria-label": "Retirer la photo " + (i + 1), disabled: busy, onclick: () => removeFile(i) }, icon("close")))));
      thumbs.hidden = !n;
      count.textContent = room <= 0 ? `Ton jeu a déjà ${MAX_CARDS} cartes, la limite.`
        : n ? `${n} photo${n > 1 ? "s" : ""} sur ${ai.MAX_PHOTOS} au maximum` : `Jusqu'à ${ai.MAX_PHOTOS} photos, une par page.`;
      count.classList.toggle("hint--danger", room <= 0);
      pickBtn.disabled = busy || n >= ai.MAX_PHOTOS || room <= 0;
      if (snapBtn) snapBtn.disabled = pickBtn.disabled;
      analyse.disabled = busy || !n || room <= 0;
      analyse.replaceChildren(busy ? "Analyse…" : "Analyser");
      if (busy) analyse.setAttribute("aria-busy", "true"); else analyse.removeAttribute("aria-busy");
    }
    function progress(done, total) {
      status.replaceChildren(
        h("p", { class: "edit-count", text: `Photo ${Math.min(done + 1, total)} sur ${total}…` }),
        h("div", { class: "progress", role: "progressbar", "aria-label": "Analyse des photos", "aria-valuemin": 0, "aria-valuemax": total, "aria-valuenow": done },
          h("span", { class: "progress-seg progress-seg--learning", style: `width:${(100 * done) / total}%` })));
      show(status);
    }
    // On a small phone with several thumbnails, the line can sit below the sticky buttons.
    const show = el => { if (el.firstChild) el.scrollIntoView({ block: "nearest" }); };
    async function run() {
      const c = ctrl = new AbortController();
      err.textContent = "";
      draw();
      cancelBtn.focus();
      progress(0, files.length);
      try {
        const res = await ai.extractCards(files.slice(), { signal: c.signal, onProgress: p => progress(p.done, p.total) });
        ctrl = null;
        if (!d.open) return;
        if (res && res.cards && res.cards.length) return review(res);
        status.replaceChildren();
        err.textContent = "Aucune carte trouvée sur ces photos. Essaie avec une photo plus nette.";
      } catch (e) {
        ctrl = null;
        if (!d.open) return;
        status.replaceChildren(e && e.code === "aborted" ? h("p", { class: "hint", text: "Analyse annulée. Tes photos sont gardées." + costNote(e) }) : "");
        if (!(e && e.code === "aborted")) err.textContent = errText(e) + costNote(e);
      }
      draw();
      show(err.firstChild ? err : status);
    }

    function review(res) {
      title = typeof res.title === "string" ? res.title.trim() : "";
      const rows = [], list = h("ol", { class: "edit-list edit-review" });
      const countEl = h("p", { class: "edit-count", "aria-live": "polite" });
      const limit = h("p", { class: "hint hint--danger", hidden: true });
      const addBtn = h("button", { type: "submit", value: "ok", class: "btn btn--primary" });
      const filled = () => rows.filter(r => r.term.value.trim() || r.def.value.trim());
      // info (article, plural, examples...) rides along untouched; the store cleans it.
      collect = () => filled().slice(0, room).map(r => ({ term: r.term.value.trim(), def: r.def.value.trim(), info: r.info }));
      function update() {
        const n = filled().length, k = Math.min(n, room);
        countEl.textContent = n === 1 ? "1 carte proposée" : `${n} cartes proposées`;
        limit.hidden = n <= room;
        limit.textContent = `Limite de ${MAX_CARDS} cartes : seules les ${room} premières seront ajoutées.`;
        addBtn.disabled = !k;
        addBtn.textContent = direct ? "Créer" : k === 1 ? "Ajouter 1 carte" : `Ajouter ${k} cartes`;
      }
      function relabel() {
        rows.forEach((r, i) => {
          r.num.textContent = i + 1;
          r.term.setAttribute("aria-label", "Terme, carte " + (i + 1));
          r.def.setAttribute("aria-label", "Définition, carte " + (i + 1));
          r.del.setAttribute("aria-label", "Retirer la carte " + (i + 1));
        });
      }
      for (const c of res.cards) {
        const r = { info: c.info }, grow = e => { fit(e.target); update(); };
        r.num = h("span", { class: "edit-num" });
        r.term = h("textarea", { class: "textarea", rows: 1, maxlength: 2000, value: c.term || "", oninput: grow });
        r.def = h("textarea", { class: "textarea", rows: 1, maxlength: 2000, value: c.def || "", oninput: grow });
        r.del = h("button", { type: "button", class: "btn btn--ghost btn--icon edit-del", onclick: () => {
          const i = rows.indexOf(r);
          rows.splice(i, 1);
          r.li.remove();
          relabel();
          update();
          (rows[Math.min(i, rows.length - 1)] ? rows[Math.min(i, rows.length - 1)].term : cancelBtn).focus();
        } }, icon("trash"));
        r.li = h("li", { class: "edit-row" }, r.num,
          h("label", { class: "edit-cell edit-cell--term" }, h("span", { class: "edit-cap", text: "Terme" }), r.term),
          h("label", { class: "edit-cell edit-cell--def" }, h("span", { class: "edit-cap", text: "Définition" }), r.def),
          r.del);
        rows.push(r);
        list.append(r.li);
      }
      if (direct) titleIn.value = (title || "Vocabulaire").slice(0, 120);
      const warnings = (res.warnings || []).filter(w => typeof w === "string" && w);
      form.replaceChildren(...[
        h("h2", { class: "dialog-title", text: "Vérifie les cartes" }),
        h("p", { class: "dialog-text", text: "L'IA peut se tromper : corrige ce qui est mal lu et retire ce qui ne sert pas." }),
        warnings.length > 0 && h("ul", { class: "edit-photo-warn" }, warnings.map(w => h("li", { class: "hint hint--danger", text: w }))),
        warnings.length > 0 && h("p", { class: "hint edit-photo-retry", text: direct ? "Pour une photo non lue : crée d'abord ce jeu, puis ajoute-la avec « Photo → cartes » dans l'éditeur." : "Pour une photo non lue : ajoute d'abord ces cartes, puis refais « Photo → cartes » avec cette photo seule." }),
        res.cost > 0 && h("p", { class: "hint", text: "Coût de la lecture : " + EMF.ai.price(res.cost) + " (dollar US)" }),
        direct && h("div", { class: "field edit-photo-title" }, h("label", { class: "label", for: "photo-title", text: "Titre du jeu" }), titleIn),
        h("div", { class: "edit-preview" }, countEl, limit),
        list,
        h("div", { class: "dialog-actions" }, cancelBtn, addBtn)].filter(Boolean));
      relabel();
      nameDialog(d);
      update();
      rows.forEach(r => { fit(r.term); fit(r.def); });
      rows[0].term.focus();
    }

    form.append(...[...head(direct ? "Prends en photo une ou plusieurs pages de vocabulaire. Ton IA en fait des cartes et, si tu veux, des exercices." : "Prends en photo une ou plusieurs pages de vocabulaire. Ton IA en fait des cartes, que tu vérifies avant de les ajouter."),
      input, shot, touch ? h("div", { class: "edit-photo-btns" }, snapBtn, pickBtn) : pickBtn, thumbs, count,
      direct && h("div", { class: "edit-photo-want" }, want.el, h("p", { class: "hint", text: "Les exercices demandent une requête de plus à l'IA." })),
      h("p", { class: "hint edit-photo-to", text: `Tes photos seront envoyées à ${prov ? prov.name : "ton IA"} pour être lues.` }),
      status, err,
      h("div", { class: "dialog-actions" }, cancelBtn, analyse)].filter(Boolean)); // filter: false would be appended as the text "false"
    draw();
    nameDialog(d);
    document.body.append(d);
    d.showModal();
    (pickBtn.disabled ? cancelBtn : snapBtn || pickBtn).focus();
  }

  // Cards of a saved set -> exercises (one text request). The set is already stored: a failure or a cancel never loses it.
  // want: { cloze, exam }. Non-empty results replace their part; replace: true starts from scratch.
  function exercises(setId, want, target, { replace = false } = {}) {
    const ai = EMF.ai, setHref = "#/jeu/" + encodeURIComponent(setId);
    let ctrl = null;
    const form = h("form", { method: "dialog", onsubmit: e => e.preventDefault() });
    const d = h("dialog", { class: "dialog edit-photo" }, form);
    d.addEventListener("cancel", e => { if (ctrl) { e.preventDefault(); ctrl.abort(); } });
    d.addEventListener("close", () => { if (ctrl) ctrl.abort(); d.remove(); });
    const close = h("button", { type: "button", class: "btn btn--ghost", onclick: () => d.close("cancel") }, "Annuler");
    if (!ai || !ai.ready()) return noKey(form, d, "Exercices avec l'IA", "Les textes à trous et l'examen blanc sont préparés par ton IA à partir de tes cartes. Pour ça, branche d'abord ton propre compte d'IA (Claude ou Gemini) avec ta clé.", close);

    async function run() {
      const set = store.set(setId);
      if (!set) return d.close();
      const c = ctrl = new AbortController();
      const stop = h("button", { type: "button", class: "btn btn--ghost", onclick: () => c.abort() }, "Annuler");
      form.replaceChildren(
        h("h2", { class: "dialog-title", text: "Création des exercices…" }),
        h("p", { class: "dialog-text", text: "Ton IA prépare tes exercices à partir des cartes. Ça peut prendre une minute." }),
        h("div", { class: "progress edit-photo-busy", role: "progressbar", "aria-label": "Création des exercices" }, h("span", { class: "progress-seg progress-seg--learning" })),
        h("div", { class: "dialog-actions" }, stop));
      nameDialog(d);
      stop.focus();
      try {
        const res = await ai.makeExercises(set.cards, { want, title: set.title, signal: c.signal });
        ctrl = null;
        if (!d.open) return;
        const old = (!replace && store.set(setId) && store.set(setId).exercises) || {};
        const ex = { ...old, lang: (res && res.lang) || old.lang || "", createdAt: Date.now() };
        // "Compléter l'examen" (no cloze asked) keeps the existing cloze texts instead of the exam's single text.
        const keepTexts = !replace && !want.cloze && Array.isArray(old.texts) && old.texts.length;
        for (const k of ["texts", "quiz", "verbs"]) if (res && Array.isArray(res[k]) && (res[k].length || replace) && !(k === "texts" && keepTexts)) ex[k] = res[k];
        store.updateSet(setId, { exercises: ex });
        d.close();
        ui.go(target);
        ui.toast("Exercices créés." + costNote(res));
      } catch (e) {
        ctrl = null;
        if (!d.open) return;
        const retry = h("button", { type: "button", class: "btn btn--primary", onclick: run }, icon("reset"), "Réessayer");
        form.replaceChildren(
          h("h2", { class: "dialog-title", text: "Exercices pas créés" }),
          h("p", { class: "dialog-text", text: "Ton jeu et ses cartes sont bien enregistrés." }),
          h("p", { class: "hint hint--danger", role: "alert", text: (e && e.code === "aborted" ? "Création des exercices annulée." : errText(e)) + costNote(e) }),
          h("div", { class: "dialog-actions" },
            h("button", { type: "button", class: "btn btn--ghost", onclick: () => { d.close(); ui.go(setHref); } }, "Voir le jeu"), retry));
        nameDialog(d);
        retry.focus();
      }
    }
    document.body.append(d);
    d.showModal();
    run();
  }

  EMF.photo = { dialog, exercises, choice, fit, MAX_CARDS };
})();
