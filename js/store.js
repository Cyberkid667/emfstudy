/* EMF.store : all data, saved in localStorage["emfstudy.v1"]. Synchronous API.
   Getters return LIVE objects: read them, never mutate them. Every mutation saves then calls the subscribers.
   folder = { id, name, createdAt }
   set    = { id, title, description, folderId|null, createdAt, updatedAt, cards: [card], exercises? }
   card   = { id, term, def, starred, stats: { seen, correct, wrong, streak, level, lastSeen }, info? }   level 0 nouvelle, 1 en cours, 2 maîtrisée
   info   = { kind?, article?, plural?, forms?, examples?: [≤3], alt?: [≤4] }   exercises = { lang, texts, quiz, verbs, createdAt }
   clean.info(x) / clean.exercises(x) -> cleaned copy or undefined (also used by ai.js)
   folders() -> [folder] by name            folder(id) -> folder|null
   createFolder(name) -> folder             renameFolder(id, name)
   deleteFolder(id) -> { folder, setIds }|null  (its sets go to the root)    restoreFolder(removed) -> folder|null  (undo: sets of setIds still at the root go back in; null if the id exists, null after eraseAll/restore)
   sets() all | sets(null) root | sets(folderId)  -> [set] by updatedAt desc        set(id) -> set|null
   createSet({ title, description, folderId, cards:[{term, def}] }) -> set
   updateSet(id, { title?, description?, folderId?, cards?, exercises? }) -> set   cards = FULL new list [{ id?, term, def, info? }]: known id keeps star + stats (+ info when none is given); exercises null removes them
   deleteSet(id) -> removed set|null        restoreSet(set) -> set|null  (undo: same object back, updatedAt kept, unknown folder -> root; null if the id exists, null after eraseAll/restore)
   toggleStar(setId, cardId) -> bool        recordAnswer(setId, cardId, correct)
   resetProgress(setId)                     progress(setId) -> { total, fresh, learning, mastered, percent }
   settings() -> { theme: auto|light|dark, shuffle, starredOnly, frontSide: term|def }    setSetting(key, value)
   subscribe(fn) -> unsubscribe()   fn(kind): kind is "settings" when only a setting changed, undefined otherwise
   backup() -> { app: "EMFstudy", kind: "sauvegarde", version: 1, exportedAt, data: deep copy of everything (no AI key) }
   restore(backup) -> { sets, folders }   replaces ALL data (ids kept); same cleaning as start-up; throws Error("Ce fichier ...") and changes nothing when invalid
   eraseAll()                               empty library + default settings (the example set does not come back)
   Limits: title 120, folder name 60, description/term/def 2000 chars, 2000 cards per set; cards with empty term AND def are dropped. */
var EMF = (window.EMF = { views: {} });

(function () {
  const KEY = "emfstudy.v1";
  const DEFAULTS = { theme: "auto", shuffle: false, starredOnly: false, frontSide: "term" };
  const CHOICES = { theme: ["auto", "light", "dark"], frontSide: ["term", "def"] };
  let data, subs = [], warned = false;
  let undoable = new WeakSet(); // results of deleteSet/deleteFolder that can still be undone

  const now = () => Date.now();
  const newId = () => now().toString(36) + Math.random().toString(36).slice(2, 8);
  const str = (v, max) => (typeof v === "string" ? v : v == null ? "" : String(v)).trim().slice(0, max);
  const freshStats = () => ({ seen: 0, correct: 0, wrong: 0, streak: 0, level: 0, lastSeen: null });
  const blank = () => ({ version: 1, folders: [], sets: [], settings: Object.assign({}, DEFAULTS) });

  function seed() {
    const d = blank(), t = now();
    const cards = [
      ["Adresse IP", "Numéro unique qui identifie un appareil sur un réseau."],
      ["Masque de sous-réseau", "Indique quelle partie d'une adresse IP désigne le réseau et laquelle désigne l'appareil."],
      ["Passerelle par défaut", "Routeur auquel un appareil envoie tout ce qui doit sortir de son réseau local."],
      ["DNS", "Service qui traduit un nom de domaine en adresse IP."],
      ["DHCP", "Protocole qui donne automatiquement une adresse IP aux appareils du réseau."],
      ["Adresse MAC", "Identifiant physique unique de la carte réseau d'un appareil."],
      ["Routeur", "Appareil qui relie plusieurs réseaux et choisit le chemin des paquets."],
      ["Switch", "Appareil qui relie les appareils d'un même réseau local grâce à leurs adresses MAC."],
      ["Ping", "Commande qui vérifie si un appareil répond sur le réseau."],
      ["Modèle OSI", "Modèle en 7 couches qui décrit comment les données circulent dans un réseau."],
    ];
    d.folders.push({ id: "demo-dossier", name: "Informatique", createdAt: t });
    d.sets.push({
      id: "demo", title: "Exemple : bases du réseau", description: "Un petit jeu pour découvrir EMFstudy.",
      folderId: "demo-dossier", createdAt: t, updatedAt: t,
      cards: cards.map((c, i) => ({ id: "demo-" + (i + 1), term: c[0], def: c[1], starred: false, stats: freshStats() })),
    });
    return d;
  }

  // Whole data object from localStorage (start-up) or from a backup file: both untrusted.
  // null when the shape is wrong; otherwise a clean copy (known fields only, store limits, unique ids, ids kept).
  // Idempotent on data the store wrote itself, so backup() -> restore() loses nothing.
  function sanitize(d) {
    const ok = d && typeof d === "object" && Array.isArray(d.folders) && Array.isArray(d.sets) &&
      d.folders.every(f => f && typeof f.id === "string" && typeof f.name === "string") &&
      d.sets.every(s => s && typeof s.id === "string" && typeof s.title === "string" && Array.isArray(s.cards) &&
        s.cards.every(c => c && typeof c.id === "string" && typeof c.term === "string" && typeof c.def === "string" &&
          c.stats && [0, 1, 2].includes(c.stats.level)));
    if (!ok) return null;
    const out = blank(), st = d.settings && typeof d.settings === "object" ? d.settings : {};
    for (const k in DEFAULTS) if (CHOICES[k] ? CHOICES[k].includes(st[k]) : typeof st[k] === "boolean") out.settings[k] = st[k];
    // A duplicate id would mix two items up: the later one gets a new id.
    const uid = (seen, id) => { if (seen.has(id)) id = newId(); seen.add(id); return id; };
    const folderIds = new Set(), setIds = new Set();
    out.folders = d.folders.map(f => ({ id: uid(folderIds, f.id), name: str(f.name, 60) || "Nouveau dossier", createdAt: +f.createdAt || 0 }));
    out.sets = d.sets.map(s => {
      // Repairs what would hide a set (unknown folder) or break counters (missing stats fields).
      const o = {
        id: uid(setIds, s.id), title: str(s.title, 120) || "Sans titre", description: txt(s.description, 2000),
        folderId: folderIds.has(s.folderId) ? s.folderId : null, createdAt: +s.createdAt || 0, updatedAt: +s.updatedAt || 0, cards: [],
      };
      const cardIds = new Set();
      for (const c of s.cards) {
        const term = str(c.term, 2000), def = str(c.def, 2000);
        if (!term && !def) continue;
        if (o.cards.length >= 2000) break;
        const stats = freshStats();
        for (const k in stats) if (typeof c.stats[k] === "number") stats[k] = c.stats[k];
        const n = { id: uid(cardIds, c.id), term, def, starred: c.starred === true, stats };
        const info = cleanInfo(c.info);
        if (info) n.info = info;
        o.cards.push(n);
      }
      const ex = cleanExercises(s.exercises);
      if (ex) o.exercises = ex;
      return o;
    });
    return out;
  }

  function load() {
    let raw;
    try { raw = localStorage.getItem(KEY); } catch (e) { raw = null; }
    if (raw === null) { data = seed(); save(); return; }
    try { data = sanitize(JSON.parse(raw)); } catch (e) { data = null; }
    if (!data) data = blank();
  }

  function save(quiet) {
    try { localStorage.setItem(KEY, JSON.stringify(data)); return true; }
    catch (e) {
      if (!warned && !quiet) {
        warned = true;
        // ui.js may not be loaded yet when this runs at startup.
        setTimeout(() => EMF.ui && EMF.ui.toast("Impossible d'enregistrer sur cet appareil : tes changements seront perdus en fermant la page.", { type: "error", duration: 0 }));
      }
      return false;
    }
  }

  function commit(kind) {
    save();
    subs.slice().forEach(fn => { if (subs.includes(fn)) fn(kind); });
  }

  const folder = id => data.folders.find(f => f.id === id) || null;
  const set = id => data.sets.find(s => s.id === id) || null;
  const validFolder = id => (id != null && folder(id) ? id : null);
  const card = (setId, cardId) => { const s = set(setId); return (s && s.cards.find(c => c.id === cardId)) || null; };

  // Strings only (AI output is untrusted), trimmed and capped; texts(v, n, max) keeps the first n non-empty ones.
  const txt = (v, max) => (typeof v === "string" ? v.trim().slice(0, max) : "");
  const texts = (v, n, max) => (Array.isArray(v) ? v : []).map(x => txt(x, max)).filter(Boolean).slice(0, n);
  const KINDS = ["nom", "verbe", "adjectif", "expression", "autre"];

  // card.info: known fields only; undefined when nothing is left.
  function cleanInfo(i) {
    if (!i || typeof i !== "object") return undefined;
    const o = {}, kind = txt(i.kind, 20);
    if (KINDS.includes(kind)) o.kind = kind;
    ["article", "plural", "forms"].forEach(k => { const v = txt(i[k], 300); if (v) o[k] = v; });
    const ex = texts(i.examples, 3, 300), alt = texts(i.alt, 4, 300);
    if (ex.length) o.examples = ex;
    if (alt.length) o.alt = alt;
    return Object.keys(o).length ? o : undefined;
  }

  // set.exercises: drops unusable items (text with < 2 [blanks], quiz without 2-6 options and a valid answer); undefined when empty.
  function cleanExercises(x) {
    if (!x || typeof x !== "object") return undefined;
    const arr = v => (Array.isArray(v) ? v : []).filter(o => o && typeof o === "object");
    const blank = s => s.replace(/_{2,}/g, "___");
    const ts = arr(x.texts).map(t => ({ title: txt(t.title, 120), text: txt(t.text, 4000) }))
      .filter(t => (t.text.match(/\[[^\]]+\]/g) || []).filter(b => b.slice(1, -1).split("/").some(a => a.trim())).length >= 2).slice(0, 3);
    const quiz = arr(x.quiz).map(q => {
      const options = (Array.isArray(q.options) ? q.options : []).map(o => txt(o, 200));
      const item = { q: blank(txt(q.q, 300)), options, answer: q.answer };
      return item.q && options.length >= 2 && options.length <= 6 && options.every(Boolean) &&
        Number.isInteger(q.answer) && q.answer >= 0 && q.answer < options.length ? item : null;
    }).filter(Boolean).slice(0, 12);
    const verbs = arr(x.verbs).map(v => ({ hint: txt(v.hint, 120), sentence: blank(txt(v.sentence, 300)), answer: txt(v.answer, 120), infinitive: txt(v.infinitive, 120) }))
      .filter(v => v.answer && v.sentence.includes("___")).slice(0, 10);
    if (!ts.length && !quiz.length && !verbs.length) return undefined;
    const lang = txt(x.lang, 20);
    return { lang: /^[a-z]{2,3}(-[A-Za-z0-9]{2,8})*$/.test(lang) ? lang : "", texts: ts, quiz, verbs, createdAt: +x.createdAt || now() };
  }

  // old: Map id -> existing card, whose star, stats and info are kept (the editor sends cards without info).
  function cleanCards(list, old) {
    const out = [];
    for (const c of Array.isArray(list) ? list : []) {
      if (out.length >= 2000) break;
      if (!c) continue;
      const term = str(c.term, 2000), def = str(c.def, 2000);
      if (!term && !def) continue;
      const prev = old && c.id != null ? old.get(String(c.id)) : null;
      if (prev) old.delete(prev.id);
      const n = { id: prev ? prev.id : newId(), term, def, starred: prev ? prev.starred : false, stats: prev ? prev.stats : freshStats() };
      const info = c.info !== undefined ? cleanInfo(c.info) : prev && prev.info;
      if (info) n.info = info;
      out.push(n);
    }
    return out;
  }

  load();

  EMF.store = {
    clean: { info: cleanInfo, exercises: cleanExercises },
    folders: () => data.folders.slice().sort((a, b) => a.name.localeCompare(b.name, "fr", { sensitivity: "base" })),
    folder,
    createFolder(name) {
      const f = { id: newId(), name: str(name, 60) || "Nouveau dossier", createdAt: now() };
      data.folders.push(f);
      commit();
      return f;
    },
    renameFolder(id, name) {
      const f = folder(id), n = str(name, 60);
      if (!f || !n) return;
      f.name = n;
      commit();
    },
    deleteFolder(id) {
      const f = folder(id);
      if (!f) return null;
      const setIds = [];
      data.folders = data.folders.filter(x => x !== f);
      data.sets.forEach(s => { if (s.folderId === id) { s.folderId = null; setIds.push(s.id); } });
      commit();
      const r = { folder: f, setIds };
      undoable.add(r);
      return r;
    },
    // Undo of deleteFolder: sets moved elsewhere since then stay where they are.
    restoreFolder(removed) {
      const f = removed && removed.folder;
      if (!undoable.has(removed) || !f || typeof f !== "object" || typeof f.id !== "string" || typeof f.name !== "string" || folder(f.id)) return null;
      data.folders.push(f);
      const ids = Array.isArray(removed.setIds) ? removed.setIds : [];
      data.sets.forEach(s => { if (s.folderId === null && ids.includes(s.id)) s.folderId = f.id; });
      commit();
      return f;
    },

    sets(folderId) {
      const list = folderId === undefined ? data.sets : data.sets.filter(s => s.folderId === folderId);
      return list.slice().sort((a, b) => b.updatedAt - a.updatedAt);
    },
    set,
    createSet({ title, description, folderId, cards } = {}) {
      const t = now();
      const s = {
        id: newId(), title: str(title, 120) || "Sans titre", description: str(description, 2000),
        folderId: validFolder(folderId), createdAt: t, updatedAt: t, cards: cleanCards(cards),
      };
      data.sets.push(s);
      commit();
      return s;
    },
    updateSet(id, patch = {}) {
      const s = set(id);
      if (!s) return null;
      if ("title" in patch) s.title = str(patch.title, 120) || "Sans titre";
      if ("description" in patch) s.description = str(patch.description, 2000);
      if ("folderId" in patch) s.folderId = validFolder(patch.folderId);
      if ("cards" in patch) s.cards = cleanCards(patch.cards, new Map(s.cards.map(c => [c.id, c])));
      if ("exercises" in patch) { const ex = cleanExercises(patch.exercises); if (ex) s.exercises = ex; else delete s.exercises; }
      s.updatedAt = now();
      commit();
      return s;
    },
    deleteSet(id) {
      const s = set(id);
      if (!s) return null;
      data.sets = data.sets.filter(x => x !== s);
      commit();
      undoable.add(s);
      return s;
    },
    // Undo of deleteSet: the very object comes back, updatedAt untouched.
    restoreSet(s) {
      if (!undoable.has(s) || !s || typeof s !== "object" || typeof s.id !== "string" || !Array.isArray(s.cards) || set(s.id)) return null;
      s.folderId = validFolder(s.folderId);
      data.sets.push(s);
      commit();
      return s;
    },

    toggleStar(setId, cardId) {
      const c = card(setId, cardId);
      if (!c) return false;
      c.starred = !c.starred;
      commit();
      return c.starred;
    },
    recordAnswer(setId, cardId, correct) {
      const c = card(setId, cardId);
      if (!c) return;
      const st = c.stats;
      st.seen++;
      st.lastSeen = now();
      if (correct) { st.correct++; st.streak++; st.level = st.streak >= 2 ? 2 : 1; }
      else { st.wrong++; st.streak = 0; st.level = 1; }
      commit();
    },
    resetProgress(setId) {
      const s = set(setId);
      if (!s) return;
      s.cards.forEach(c => { c.stats = freshStats(); });
      commit();
    },
    progress(setId) {
      const s = set(setId), cards = s ? s.cards : [];
      const p = { total: cards.length, fresh: 0, learning: 0, mastered: 0, percent: 0 };
      cards.forEach(c => { const l = c.stats.level; if (l === 2) p.mastered++; else if (l === 1) p.learning++; else p.fresh++; });
      p.percent = p.total ? Math.round((100 * p.mastered) / p.total) : 0;
      return p;
    },

    settings: () => data.settings,
    setSetting(key, value) {
      if (!(key in DEFAULTS)) return;
      if (CHOICES[key] ? !CHOICES[key].includes(value) : typeof value !== "boolean") return;
      data.settings[key] = value;
      commit("settings");
    },

    backup: () => ({ app: "EMFstudy", kind: "sauvegarde", version: 1, exportedAt: new Date().toISOString(), data: JSON.parse(JSON.stringify(data)) }),
    restore(obj) {
      const bad = "Ce fichier n'est pas une sauvegarde EMFstudy valide.";
      if (!obj || obj.app !== "EMFstudy" || obj.kind !== "sauvegarde") throw new Error(bad);
      if (typeof obj.version === "number" && obj.version > 1) throw new Error("Ce fichier vient d'une version plus récente d'EMFstudy : mets l'appli à jour avant de le restaurer.");
      if (obj.version !== 1) throw new Error(bad);
      // Everything is checked on a copy first: an invalid file leaves the current data untouched.
      let d = null;
      try { d = sanitize(JSON.parse(JSON.stringify(obj.data))); } catch (e) {}
      if (!d) throw new Error(bad);
      // A library too big for this device (quotas differ between browsers) must not look restored and vanish on reload.
      const prev = data;
      data = d;
      if (!save(true)) { data = prev; throw new Error("Ce fichier est trop gros pour être enregistré sur cet appareil : rien n'a été changé."); }
      undoable = new WeakSet();
      commit();
      return { sets: d.sets.length, folders: d.folders.length };
    },
    eraseAll() {
      // Saved as an empty library (not removed), so the example set does not come back on reload.
      data = blank();
      undoable = new WeakSet();
      commit();
    },
    subscribe(fn) {
      subs.push(fn);
      return () => { subs = subs.filter(f => f !== fn); };
    },
  };
})();
