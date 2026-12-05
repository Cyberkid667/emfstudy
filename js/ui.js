/* EMF.ui : DOM helpers and shared components (styles in css/app.css).
   h(tag, props, ...children) -> element
       props: class, text (textContent), onclick/oninput/... (functions -> addEventListener), dataset: {},
              value/checked (set as properties), true -> empty attribute, false/null/undefined skipped, anything else -> attribute.
       children: nodes, strings/numbers (text nodes), nested arrays; null/false skipped. Never pass HTML strings.
   icon(name) -> <svg class="icon" aria-hidden="true">  names: plus folder cards learn star star-fill edit trash more back close
       shuffle check cross sun moon auto arrow-left arrow-right flip import move reset ai camera eye eye-off cloze exam
       speaker list article translate verb quiz export alert
   toast(message, { type, action, duration }?) -> { close() }   type "ok" (default) | "error"; action = { label, onclick } (runs, then closes);
       duration ms (default 4000, 8000 with action, 10000 error; 0 = stays). Close button with action, error or duration 0.
       Paused on hover/focus; max 3 (oldest goes). Read aloud via #ui-live-polite / #ui-live-alert (.sr-only, made at start-up).
       Screens with a bar stuck to the bottom set the CSS variable --toast-lift.
   confirm({ title, message, confirmLabel, danger }) -> Promise<boolean>
   prompt({ title, label, value, confirmLabel, maxLength }) -> Promise<string|null>   trimmed, null when cancelled or empty
   labelDialog(dialogEl, titleEl, textEl?) -> dialogEl          aria-labelledby/-describedby (ids made when missing); for hand-made <dialog>s
   menu(buttonEl, items, { title }?)    items = [{ label, icon, danger, checked, disabled, onclick }]; toggles; arrows/Home/End/Escape;
       closes on outside click, scroll, route change. checked (boolean) -> menuitemradio + check mark; disabled -> stays open, does nothing
   spinner(label?) -> span.spinner                              role=status + aria-label with a label, aria-hidden without
   busy(btn, on) -> btn                                         on: .is-busy, aria-busy, disabled, spinner first; off: restores disabled
   progressBar(progress) -> .progress element (from EMF.store.progress())
   emptyState({ icon, title, text, action }) -> .empty element (action = optional element)
   studyHead({ mode, title, back, exitLabel }) -> { el, set(done, total) }   header of the study modes: 44px close link to back
       (aria-label exitLabel), h1 = mode name + set title (one truncated line), counter "7 / 24", thin progressbar under it.
       set() updates counter, bar width and aria values. Counter and bar stay hidden until set(done, total) is called;
       set() with no total hides them again (screens without a count). Styles: .study-head in css/app.css
   choice({ key, text, lang, onclick }) -> button.choice > .choice-key (aria-hidden) + .choice-text (lang)   answer button of the
       study modes; onclick does nothing once the button has a state. Styles: .choice in css/app.css
   choiceState(btn, state) -> btn   state "right" (picked, correct) | "answer" (correct, not picked) | "wrong" (picked, false)
       | "dim" (not concerned) | null (back to normal). Sets data-state and aria-disabled (focus kept), adds the .choice-mark
       sticker: check + "Bonne réponse" (right, answer), cross + "Ta réponse" + hidden ", fausse" (wrong)
   go(hash)                                                    location.hash = hash */
(function () {
  function h(tag, props, ...children) {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(props || {})) {
      if (v === false || v == null) continue;
      if (k === "class") el.className = v;
      else if (k === "text") el.textContent = v;
      else if (k === "dataset") Object.assign(el.dataset, v);
      else if (k.startsWith("on") && typeof v === "function") el.addEventListener(k.slice(2), v);
      else if (k === "value" || k === "checked") el[k] = v;
      else el.setAttribute(k, v === true ? "" : v);
    }
    append(el, children);
    return el;
  }
  function append(el, children) {
    for (const c of children) {
      if (c == null || c === false) continue;
      if (Array.isArray(c)) append(el, c);
      else el.append(c instanceof Node ? c : String(c));
    }
  }

  // Constant SVG markup only (never user data), 24x24 stroke icons.
  const ICONS = {
    plus: '<path d="M12 5v14M5 12h14"/>',
    folder: '<path d="M3 7.5A2.5 2.5 0 0 1 5.5 5H9l2 2.2h7.5A2.5 2.5 0 0 1 21 9.7v7.8a2.5 2.5 0 0 1-2.5 2.5h-13A2.5 2.5 0 0 1 3 17.5z"/>',
    cards: '<rect x="3" y="7.5" width="13.5" height="13" rx="2.5"/><path d="M7.5 4h11A2.5 2.5 0 0 1 21 6.5v10"/>',
    learn: '<path d="M9 18h6M10 21.5h4M12 2.5a6.5 6.5 0 0 0-3.9 11.7c.6.5.9 1.2.9 1.9V16h6v-.1c0-.7.3-1.4.9-1.9A6.5 6.5 0 0 0 12 2.5z"/>',
    star: '<path d="M12 3.2l2.7 5.6 6.1.8-4.5 4.2 1.1 6.1L12 17l-5.4 2.9 1.1-6.1-4.5-4.2 6.1-.8z"/>',
    "star-fill": '<path fill="currentColor" d="M12 3.2l2.7 5.6 6.1.8-4.5 4.2 1.1 6.1L12 17l-5.4 2.9 1.1-6.1-4.5-4.2 6.1-.8z"/>',
    edit: '<path d="M4 20h4.2L19.3 8.9a2.1 2.1 0 0 0 0-3L18.1 4.7a2.1 2.1 0 0 0-3 0L4 15.8z"/><path d="M13.5 6.5l4 4"/>',
    trash: '<path d="M4 7h16M10 11v6M14 11v6M5.5 7l1 12.2A2 2 0 0 0 8.5 21h7a2 2 0 0 0 2-1.8L18.5 7M9 7V4.5A1.5 1.5 0 0 1 10.5 3h3A1.5 1.5 0 0 1 15 4.5V7"/>',
    more: '<circle cx="5" cy="12" r="1.7" fill="currentColor" stroke="none"/><circle cx="12" cy="12" r="1.7" fill="currentColor" stroke="none"/><circle cx="19" cy="12" r="1.7" fill="currentColor" stroke="none"/>',
    back: '<path d="M15 5l-7 7 7 7"/>',
    close: '<path d="M6 6l12 12M18 6L6 18"/>',
    shuffle: '<path d="M3 7h3.5c5 0 6 10 11 10H21M3 17h3.5c1.8 0 3-1.3 4-3M13.5 10c1-1.7 2.2-3 4-3H21M18 4l3 3-3 3M18 14l3 3-3 3"/>',
    check: '<path d="M5 12.5l4.5 4.5L19 7"/>',
    cross: '<path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/>',
    settings: '<path d="M10.1 5L10.5 2.5h3L13.9 5l1.7.8 2-1.6 2.2 2.2-1.6 2 .8 1.7 2.5.4v3l-2.5.4-.8 1.7 1.6 2-2.2 2.2-2-1.6-1.7.8-.4 2.5h-3l-.4-2.5-1.7-.8-2 1.6-2.2-2.2 1.6-2-.8-1.7-2.5-.4v-3l2.5-.4.8-1.7-1.6-2 2.2-2.2 2 1.6z"/><circle cx="12" cy="12" r="3"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M4.6 4.6L6 6M18 18l1.4 1.4M2.5 12h2M19.5 12h2M4.6 19.4L6 18M18 6l1.4-1.4"/>',
    moon: '<path d="M20 14.5A8.5 8.5 0 0 1 9.5 4a7 7 0 1 0 10.5 10.5z"/>',
    auto: '<circle cx="12" cy="12" r="8.5"/><path d="M12 3.5a8.5 8.5 0 0 1 0 17z" fill="currentColor"/>',
    "arrow-left": '<path d="M19 12H5M11 6l-6 6 6 6"/>',
    "arrow-right": '<path d="M5 12h14M13 6l6 6-6 6"/>',
    flip: '<path d="M4 12a8 8 0 0 1 14.3-4.9M20 12a8 8 0 0 1-14.3 4.9"/><path d="M18.5 3v4.3h-4.3M5.5 21v-4.3h4.3"/>',
    import: '<path d="M12 3v11.5M7.5 10l4.5 4.5 4.5-4.5M4 16.5v2A2.5 2.5 0 0 0 6.5 21h11a2.5 2.5 0 0 0 2.5-2.5v-2"/>',
    export: '<path d="M12 14.5V3M7.5 7.5L12 3l4.5 4.5M4 16.5v2A2.5 2.5 0 0 0 6.5 21h11a2.5 2.5 0 0 0 2.5-2.5v-2"/>',
    alert: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5v5.5M12 16.4v.2"/>',
    move: '<path d="M3 7.5A2.5 2.5 0 0 1 5.5 5H9l2 2.2h7.5A2.5 2.5 0 0 1 21 9.7v7.8a2.5 2.5 0 0 1-2.5 2.5h-13A2.5 2.5 0 0 1 3 17.5z"/><path d="M9 13.5h6.5M13 11l2.5 2.5L13 16"/>',
    reset: '<path d="M4.5 12a7.5 7.5 0 1 0 2.2-5.3"/><path d="M4.5 3.5v4h4"/>',
    ai: '<path d="M11 3c.8 5 2.5 6.7 7.5 7.5-5 .8-6.7 2.5-7.5 7.5-.8-5-2.5-6.7-7.5-7.5C8.5 9.7 10.2 8 11 3z"/><path d="M18.5 15.5c.3 1.7.8 2.2 2.5 2.5-1.7.3-2.2.8-2.5 2.5-.3-1.7-.8-2.2-2.5-2.5 1.7-.3 2.2-.8 2.5-2.5z"/>',
    camera: '<path d="M3 8.5A2.5 2.5 0 0 1 5.5 6h2l1.6-2.2h5.8L16.5 6h2A2.5 2.5 0 0 1 21 8.5v9a2.5 2.5 0 0 1-2.5 2.5h-13A2.5 2.5 0 0 1 3 17.5z"/><circle cx="12" cy="12.8" r="3.6"/>',
    eye: '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="3"/>',
    "eye-off": '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="3"/><path d="M3.5 3.5l17 17"/>',
    cloze: '<path d="M3.5 6h17M3.5 18h10M3.5 12h4M16.5 12h4"/><rect x="9.5" y="9.5" width="5" height="5" rx="1.2"/>',
    exam: '<rect x="4.5" y="4" width="15" height="17" rx="2.5"/><path d="M9 4V2.8h6V4M8.5 12.5l2.5 2.5 4.5-5"/>',
    speaker: '<path d="M4 9v6h4l5 4V5L8 9H4z"/><path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12"/>',
    list: '<path d="M9 6h11.5M9 12h11.5M9 18h11.5"/><circle cx="4.5" cy="6" r="1.4" fill="currentColor" stroke="none"/><circle cx="4.5" cy="12" r="1.4" fill="currentColor" stroke="none"/><circle cx="4.5" cy="18" r="1.4" fill="currentColor" stroke="none"/>',
    article: '<rect x="3" y="8" width="8" height="8" rx="2.2"/><path d="M14.5 9h6.5M14.5 12h6.5M14.5 15h4"/>',
    translate: '<path d="M3.5 6h9M8 4v2M11 6c-.6 3.4-2.9 5.9-6.5 7.4M6 9.2c1 1.9 2.9 3.5 5.3 4.3"/><path d="M12.5 20l4-9.5 4 9.5M14 16.8h5"/>',
    verb: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7v5l3.5 2"/>',
    quiz: '<circle cx="12" cy="12" r="8.5"/><path d="M9.6 9.6a2.5 2.5 0 1 1 3.6 2.2c-.8.4-1.2 1-1.2 1.9M12 16.7v.2"/>',
  };
  function icon(name) {
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("class", "icon icon--" + name);
    svg.setAttribute("aria-hidden", "true");
    svg.setAttribute("focusable", "false");
    svg.innerHTML = ICONS[name] || "";
    return svg;
  }

  // Live regions must exist (empty) before the first message, or screen readers miss it.
  const zone = h("div", { class: "toast-zone", role: "region", "aria-label": "Messages" });
  const live = {
    polite: h("div", { id: "ui-live-polite", class: "sr-only", role: "status", "aria-live": "polite" }),
    alert: h("div", { id: "ui-live-alert", class: "sr-only", role: "alert", "aria-live": "assertive" }),
  };
  const mount = () => { if (!zone.isConnected && document.body) document.body.append(zone, live.polite, live.alert); };
  mount();
  // Cleared, then set on the next frame: the same message twice is read twice.
  function announce(region, text) {
    region.textContent = "";
    requestAnimationFrame(() => { region.textContent = text; });
  }

  const toasts = []; // open handles, oldest first
  function toast(message, opts) {
    const { type = "ok", action, duration } = opts || {};
    const err = type === "error", ms = duration != null ? duration : err ? 10000 : action ? 8000 : 4000;
    let timer = 0, left = ms, start = 0, hover = false, focus = false, done = false;
    const run = () => { if (ms && !done && !hover && !focus && !timer) { start = Date.now(); timer = setTimeout(close, left); } };
    const pause = () => { if (timer) { clearTimeout(timer); timer = 0; left = Math.max(1500, left - (Date.now() - start)); } };
    function close() {
      if (done) return;
      done = true;
      clearTimeout(timer);
      toasts.splice(toasts.indexOf(handle), 1);
      let fb = 0;
      const rm = () => {
        clearTimeout(fb);
        // Focus on a vanishing button would fall to <body>: hand it to the page instead.
        if (t.contains(document.activeElement)) { const m = document.getElementById("app"); if (m) m.focus({ preventScroll: true }); }
        t.remove();
      };
      t.addEventListener("animationend", e => { if (e.target === t) rm(); });
      fb = setTimeout(rm, 400);
      t.classList.add("is-leaving");
    }
    const handle = { close };
    const t = h("div", {
      class: "toast toast--" + (err ? "error" : "ok"),
      onpointerenter: () => { hover = true; pause(); }, onpointerleave: () => { hover = false; run(); },
      onfocusin: () => { focus = true; pause(); }, onfocusout: e => { focus = t.contains(e.relatedTarget); run(); },
    },
      icon(err ? "alert" : "check"),
      h("span", { class: "toast-text", text: message }),
      action && h("button", { type: "button", class: "toast-action", text: action.label,
        onclick: () => { if (done) return; try { if (action.onclick) action.onclick(); } finally { close(); } } }),
      (action || err || ms === 0) && h("button", { type: "button", class: "toast-close", "aria-label": "Fermer", onclick: close }, icon("close")));
    t.firstChild.classList.add("toast-icon");
    while (toasts.length >= 3) toasts[0].close();
    toasts.push(handle);
    mount();
    zone.append(t);
    announce(err ? live.alert : live.polite, String(message));
    run();
    return handle;
  }

  let uid = 0;
  function labelDialog(d, title, text) {
    const idOf = el => el.id || (el.id = "ui-dlg-" + ++uid);
    if (title) d.setAttribute("aria-labelledby", idOf(title));
    if (text) d.setAttribute("aria-describedby", idOf(text));
    return d;
  }

  // Opens a modal <dialog> around a form; done(returnValue) runs once it closes, then it is removed.
  function openDialog(form, done) {
    const d = labelDialog(h("dialog", { class: "dialog" }, form), form.querySelector(".dialog-title"), form.querySelector(".dialog-text"));
    form.method = "dialog";
    d.addEventListener("close", () => { d.remove(); done(d.returnValue); });
    document.body.append(d);
    d.showModal();
    return d;
  }
  function actions(d, confirmLabel, danger) {
    return h("div", { class: "dialog-actions" },
      h("button", { type: "button", class: "btn btn--ghost", onclick: () => d().close("cancel") }, "Annuler"),
      h("button", { type: "submit", value: "ok", class: "btn " + (danger ? "btn--danger" : "btn--primary") }, confirmLabel));
  }

  function confirm({ title, message, confirmLabel = "Confirmer", danger = false } = {}) {
    return new Promise(resolve => {
      let d;
      const form = h("form", null,
        h("h2", { class: "dialog-title", text: title || "Tu es sûr\u00a0?" }),
        message && h("p", { class: "dialog-text", text: message }),
        actions(() => d, confirmLabel, danger));
      d = openDialog(form, v => resolve(v === "ok"));
      // Safe default focus: Annuler for dangerous actions, the confirm button otherwise.
      (danger ? form.querySelector(".btn--ghost") : form.querySelector("[type=submit]")).focus();
    });
  }

  function prompt({ title, label, value = "", confirmLabel = "Valider", maxLength } = {}) {
    return new Promise(resolve => {
      let d;
      const id = "ui-prompt-" + ++uid;
      const input = h("input", { id, class: "input", type: "text", value, maxlength: maxLength, autocomplete: "off" });
      const form = h("form", null,
        h("h2", { class: "dialog-title", text: title || "" }),
        h("div", { class: "field" }, h("label", { class: "label", for: id, text: label || title || "" }), input),
        actions(() => d, confirmLabel, false));
      d = openDialog(form, v => resolve(v === "ok" ? input.value.trim() || null : null));
      input.focus();
      input.select();
    });
  }

  let open = null;
  function closeMenu(refocus) {
    if (!open) return;
    const m = open;
    open = null;
    m.el.remove();
    m.btn.setAttribute("aria-expanded", "false");
    document.removeEventListener("pointerdown", m.outside, true);
    window.removeEventListener("scroll", m.away, true);
    window.removeEventListener("resize", m.away);
    if (refocus) m.btn.focus();
  }
  function menu(btn, items, opts) {
    if (open && open.btn === btn) return closeMenu(true);
    closeMenu(false);
    const title = opts && opts.title, titleId = title ? "ui-menu-title-" + ++uid : null;
    const check = () => { const s = icon("check"); s.classList.add("menu-item-check"); return s; };
    const el = h("div", { class: "menu", role: "menu", "aria-labelledby": titleId },
      title && h("div", { id: titleId, class: "menu-title", text: title }),
      items.map(it => {
        const radio = typeof it.checked === "boolean";
        return h("button", {
          type: "button", role: radio ? "menuitemradio" : "menuitem", tabindex: "-1",
          "aria-checked": radio && String(it.checked), "aria-disabled": it.disabled && "true",
          class: "menu-item" + (it.danger ? " menu-item--danger" : ""),
          onclick: () => { if (it.disabled) return; closeMenu(true); if (it.onclick) it.onclick(); },
        }, it.icon && icon(it.icon), h("span", { text: it.label }), it.checked === true && check());
      }));
    el.addEventListener("keydown", e => {
      const list = [...el.querySelectorAll(".menu-item")], i = list.indexOf(document.activeElement);
      const to = { ArrowDown: i + 1, ArrowUp: i - 1, Home: 0, End: list.length - 1 }[e.key];
      if (to !== undefined) { e.preventDefault(); list[(to + list.length) % list.length].focus(); }
      else if (e.key === "Escape") { e.preventDefault(); closeMenu(true); }
      else if (e.key === "Tab") closeMenu(false);
    });
    document.body.append(el);
    const r = btn.getBoundingClientRect(), w = el.offsetWidth, ht = el.offsetHeight;
    let top = r.bottom + 6;
    if (top + ht > innerHeight - 8 && r.top - ht - 6 > 8) top = r.top - ht - 6;
    el.style.top = top + "px";
    el.style.left = Math.max(8, Math.min(r.right - w, innerWidth - w - 8)) + "px";
    btn.setAttribute("aria-haspopup", "menu");
    btn.setAttribute("aria-expanded", "true");
    const outside = e => { if (!el.contains(e.target) && !btn.contains(e.target)) closeMenu(false); };
    // On a window resize the target is window, not a Node: contains() would throw.
    const away = e => { if (!e || !(e.target instanceof Node) || !el.contains(e.target)) closeMenu(false); };
    document.addEventListener("pointerdown", outside, true);
    window.addEventListener("scroll", away, true);
    window.addEventListener("resize", away);
    open = { el, btn, outside, away };
    const first = el.querySelector(".menu-item");
    if (first) first.focus();
  }
  window.addEventListener("hashchange", () => closeMenu(false));
  // iOS Safari only shows :active (the pressed-button look) when the page listens to touchstart.
  document.addEventListener("touchstart", () => {}, { passive: true });

  function progressBar(p) {
    const seg = (kind, n) => n ? h("span", { class: "progress-seg progress-seg--" + kind, style: "width:" + (100 * n) / p.total + "%" }) : null;
    return h("div", {
      class: "progress", role: "img",
      "aria-label": `${p.mastered} maîtrisée(s), ${p.learning} en cours, ${p.fresh} nouvelle(s) sur ${p.total}`,
    }, seg("mastered", p.mastered), seg("learning", p.learning), seg("fresh", p.fresh));
  }

  function emptyState({ icon: name, title, text, action } = {}) {
    return h("div", { class: "empty" },
      name && h("div", { class: "empty-icon" }, icon(name)),
      title && h("h2", { class: "empty-title", text: title }),
      text && h("p", { class: "empty-text", text }),
      action);
  }

  // Shared by the study modes. The counter is hidden from screen readers: the progressbar says the same ("7 sur 24").
  function studyHead({ mode, title, back, exitLabel = "Quitter" } = {}) {
    const count = h("span", { class: "study-count", "aria-hidden": "true", hidden: true }), fill = h("span", { class: "study-bar-fill" });
    const bar = h("div", { class: "study-bar", role: "progressbar", "aria-label": "Avancement", "aria-valuemin": 0, hidden: true }, fill);
    const el = h("header", { class: "study-head" },
      h("a", { class: "btn btn--ghost btn--icon", href: back, "aria-label": exitLabel, title: exitLabel }, icon("close")),
      h("div", { class: "study-text" }, h("h1", { class: "study-title", text: mode }), title && h("p", { class: "study-sub", text: title })),
      count, bar);
    function set(done, total) {
      count.hidden = bar.hidden = total == null;
      if (total == null) return;
      count.textContent = done + " / " + total;
      fill.style.width = (total ? (100 * done) / total : 0) + "%";
      bar.setAttribute("aria-valuemax", total);
      bar.setAttribute("aria-valuenow", done);
      bar.setAttribute("aria-valuetext", done + " sur " + total);
    }
    return { el, set };
  }

  // Answer button shared by the study modes (Apprendre, Le bon mot, Articles).
  function choice({ key, text, lang, onclick } = {}) {
    const btn = h("button", { type: "button", class: "choice", onclick: e => { if (!btn.dataset.state && onclick) onclick(e); } },
      key != null && h("span", { class: "choice-key", "aria-hidden": "true", text: key }),
      h("span", { class: "choice-text", lang, text }));
    return btn;
  }
  const MARKS = { right: ["check", "Bonne réponse"], answer: ["check", "Bonne réponse"], wrong: ["cross", "Ta réponse", ", fausse"] };
  function choiceState(btn, state) {
    const old = btn.querySelector(".choice-mark"), m = MARKS[state];
    if (old) old.remove();
    if (!state) { delete btn.dataset.state; btn.removeAttribute("aria-disabled"); return btn; }
    btn.dataset.state = state;
    btn.setAttribute("aria-disabled", "true"); // not disabled: keeps keyboard focus
    if (m) btn.append(h("span", { class: "choice-mark" }, icon(m[0]), m[1], m[2] && h("span", { class: "sr-only", text: m[2] })));
    return btn;
  }

  const spinner = label => h("span", label ? { class: "spinner", role: "status", "aria-label": label } : { class: "spinner", "aria-hidden": "true" });
  const busyState = new WeakMap(); // btn -> { was (disabled before), sp (spinner) }
  function busy(btn, on) {
    const st = busyState.get(btn);
    if (on && !st) {
      const sp = spinner();
      busyState.set(btn, { was: btn.disabled, sp });
      btn.prepend(sp);
      btn.classList.add("is-busy");
      btn.setAttribute("aria-busy", "true");
      btn.disabled = true;
    } else if (!on && st) {
      busyState.delete(btn);
      st.sp.remove();
      btn.classList.remove("is-busy");
      btn.removeAttribute("aria-busy");
      btn.disabled = st.was;
    }
    return btn;
  }

  // Sets made before 2026-12 hold " · " inside verb forms and hints: shown as commas.
  const commas = s => String(s || "").replace(/\s*·\s*/g, ", ");
  // Short facts side by side, each in its own pill: no separator sign between them.
  const tags = (items, cls) => h("p", { class: "tags" + (cls ? " " + cls : "") }, items.filter(Boolean).map(t => h("span", { class: "badge", text: t })));

  EMF.ui = { h, icon, toast, confirm, prompt, labelDialog, menu, spinner, busy, progressBar, emptyState, studyHead, choice, choiceState, tags, commas, go: hash => { location.hash = hash; } };
})();
