/* EMF.app : shell (theme, top bar links) + hash router. Views: EMF.views.<name> = function (root, params) { ...; return cleanup? } */
(function () {
  const { store, ui } = EMF, h = ui.h;
  const main = document.getElementById("app");
  EMF.VERSION = "2026.12.05"; // shown in Paramètres: set to the day of each release

  // Theme: setting auto|light|dark, applied as data-theme="light"|"dark" on <html>.
  const dark = matchMedia("(prefers-color-scheme: dark)");
  // The choice itself is made in Paramètres (views/settings.js).
  function applyTheme() {
    const t = store.settings().theme;
    document.documentElement.dataset.theme = t === "auto" ? (dark.matches ? "dark" : "light") : t;
  }
  dark.addEventListener("change", applyTheme);
  store.subscribe(applyTheme);
  applyTheme();
  const aiLink = document.getElementById("ai-link");
  aiLink.prepend(ui.icon("ai"));
  const settingsLink = document.getElementById("settings-link");
  settingsLink.append(ui.icon("settings"));

  const SUB = { "": "set", modifier: "edit", cartes: "flashcards", apprendre: "learn", trous: "cloze", examen: "exam", liste: "list", articles: "articles", traduction: "translate", verbes: "verbs", "bon-mot": "quiz" };

  function resolve() {
    const [path, query = ""] = location.hash.replace(/^#\/?/, "").split("?");
    const seg = path.split("/").filter(Boolean).map(s => { try { return decodeURIComponent(s); } catch (e) { return s; } });
    if (!seg.length) return ["home", { folderId: null }];
    if (seg[0] === "ia" && seg.length === 1) return ["ai", {}];
    if (seg[0] === "parametres" && seg.length === 1) return ["settings", {}];
    if (seg[0] === "dossier" && seg.length === 2 && store.folder(seg[1])) return ["home", { folderId: seg[1] }];
    if (seg[0] === "jeu" && seg[1] === "nouveau" && seg.length === 2) {
      const f = new URLSearchParams(query).get("dossier");
      return ["edit", { setId: null, folderId: f && store.folder(f) ? f : null }];
    }
    const sub = seg[2] || "";
    if (seg[0] === "jeu" && seg.length <= 3 && Object.hasOwn(SUB, sub) && store.set(seg[1])) return [SUB[sub], { setId: seg[1], id: seg[1] }];
    return [null, null];
  }

  function notFound(root) {
    document.title = "Page introuvable - EMFstudy";
    root.append(h("div", { class: "page page--narrow" }, ui.emptyState({
      icon: "cards",
      title: "Page introuvable",
      text: "Ce que tu cherches n'existe pas (ou plus). Pas de panique, tes jeux t'attendent.",
      action: h("a", { class: "btn btn--primary", href: "#/" }, ui.icon("back"), "Retour à la bibliothèque"),
    })));
  }

  let cleanup = null, first = true;
  function render() {
    if (cleanup) { cleanup(); cleanup = null; }
    // A dialog left open by browser Back would act on the screen we just left: close it (= cancel).
    document.querySelectorAll("dialog[open]").forEach(d => d.close());
    let [name, params] = resolve();
    if (name && typeof EMF.views[name] !== "function") name = null; // a view file that failed to load = not found, never a throw
    main.replaceChildren();
    document.title = "EMFstudy";
    document.body.dataset.view = name || "introuvable";
    if (name === "ai") aiLink.setAttribute("aria-current", "page"); else aiLink.removeAttribute("aria-current");
    if (name === "settings") settingsLink.setAttribute("aria-current", "page"); else settingsLink.removeAttribute("aria-current");
    const r = name ? EMF.views[name](main, params) : notFound(main);
    cleanup = typeof r === "function" ? r : null;
    window.scrollTo(0, 0);
    // Keyboard users land at the start of the new screen unless the view focused something itself.
    if (!first && !main.contains(document.activeElement)) main.focus({ preventScroll: true });
    first = false;
  }
  window.addEventListener("hashchange", render);
  render();

  EMF.app = { render };
})();
