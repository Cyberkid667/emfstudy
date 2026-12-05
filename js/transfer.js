/* EMF.transfer : moves one set, or the whole library, between devices with a file (each device has its own localStorage).
   exportSet(setId)               share sheet on touch devices (when files can be shared), download otherwise
   importFile(file, folderId) -> Promise<set>   throws Error(message for the user); a full backup is refused (points to Paramètres)
   pick(folderId)                 file picker -> importFile -> toast + go to the new set
   exportAll()                    whole library (EMF.store.backup()) -> "emfstudy-sauvegarde-YYYY-MM-DD.emfstudy.json", same way as exportSet
   restoreFromFile()              file picker: full backup -> ui.confirm (danger) -> store.restore -> toast + go "#/";
                                  single-set file -> same as pick(null); errors -> toast
   Set file: { app: "EMFstudy", version: 1, exportedAt, set: { title, description, cards: [{ term, def, starred, info? }], exercises? } }
   Never progress, ids, settings or the AI key. Imported content is untrusted: it goes through the store API (cleaning + limits).
   Backup file: EMF.store.backup() (progress, ids and settings included, never the AI key); store.restore cleans it. */
(function () {
  const MAX_SIZE = 5 * 1024 * 1024, SUFFIX = " (importé)";
  const BAD = "Ce fichier n'est pas un jeu EMFstudy.";

  // Letters (any language), digits, spaces, - and _ only; max 60 chars.
  const fileName = title => (String(title || "").replace(/[^\p{L}\p{N} _-]+/gu, "").replace(/\s+/g, " ").trim().slice(0, 60).trim() || "jeu") + ".emfstudy.json";
  const isBackup = d => !!d && d.app === "EMFstudy" && d.kind === "sauvegarde";
  const jeux = n => (n ? n + (n > 1 ? " jeux" : " jeu") : "aucun jeu");

  function payload(s) {
    const set = {
      title: s.title, description: s.description,
      cards: s.cards.map(c => Object.assign({ term: c.term, def: c.def, starred: c.starred }, c.info ? { info: c.info } : {})),
    };
    if (s.exercises) set.exercises = s.exercises;
    return { app: "EMFstudy", version: 1, exportedAt: new Date().toISOString(), set };
  }

  // File -> parsed JSON (size limit first).
  async function read(file) {
    if (!file) throw new Error(BAD);
    if (file.size > MAX_SIZE) throw new Error("Ce fichier est trop gros (5 Mo maximum).");
    const text = await file.text();
    try { return JSON.parse(text); } catch (e) { throw new Error(BAD); }
  }

  // Shape check + the store's own card filter (term/def strings, not both empty, 2000 max), so that
  // the created cards keep the same order as this list (needed to restore the stars).
  function parse(d) {
    if (isBackup(d)) throw new Error("Ce fichier est une sauvegarde complète, pas un jeu : va dans Paramètres pour la restaurer.");
    const s = d && d.app === "EMFstudy" && d.set;
    if (!s || typeof s !== "object" || !Array.isArray(s.cards)) throw new Error(BAD);
    const str = v => (typeof v === "string" ? v.trim().slice(0, 2000) : "");
    const cards = s.cards.filter(c => c && typeof c === "object")
      .map(c => ({ term: str(c.term), def: str(c.def), starred: c.starred === true, info: c.info && typeof c.info === "object" ? c.info : null }))
      .filter(c => c.term || c.def).slice(0, 2000);
    return {
      title: typeof s.title === "string" ? s.title.trim().slice(0, 120) : "", description: typeof s.description === "string" ? s.description : "",
      cards, exercises: s.exercises && typeof s.exercises === "object" ? s.exercises : null,
    };
  }

  // Called straight from the click: share() needs the user gesture.
  function saveFile(json, name, title, done) {
    const file = typeof File === "function" ? new File([json], name, { type: "application/json" }) : null;
    const touch = window.matchMedia && matchMedia("(pointer: coarse)").matches;
    if (touch && file && navigator.canShare && navigator.canShare({ files: [file] })) {
      navigator.share({ files: [file], title })
        .then(() => EMF.ui.toast(done))
        .catch(e => { if (!e || e.name !== "AbortError") download(json, name, done); });
      return;
    }
    download(json, name, done);
  }

  function download(json, name, done) {
    const url = URL.createObjectURL(new Blob([json], { type: "application/json" }));
    const a = EMF.ui.h("a", { href: url, download: name, hidden: true });
    document.body.append(a);
    a.click();
    a.remove();
    // Safari may still be reading the blob right after the click.
    setTimeout(() => URL.revokeObjectURL(url), 30000);
    EMF.ui.toast(done);
  }

  function exportSet(setId) {
    const s = EMF.store.set(setId);
    if (!s) return;
    saveFile(JSON.stringify(payload(s), null, 1), fileName(s.title), s.title, "Jeu exporté");
  }

  // Compact JSON: a backup is as big as the whole library and must stay under the import size limit.
  function exportAll() {
    const d = new Date(), pad = n => String(n).padStart(2, "0");
    const name = "emfstudy-sauvegarde-" + d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()) + ".emfstudy.json";
    saveFile(JSON.stringify(EMF.store.backup()), name, "Sauvegarde EMFstudy", "Sauvegarde exportée");
  }

  async function importData(d, folderId) {
    d = parse(d);
    const { store } = EMF;
    let title = d.title || "Sans titre";
    if (store.sets().some(s => s.title === title)) title = title.slice(0, 120 - SUFFIX.length) + SUFFIX;
    // createSet cleans the info itself; exercises and stars only exist through updateSet / toggleStar.
    const s = store.createSet({ title, description: d.description, folderId: folderId || null, cards: d.cards.map(c => ({ term: c.term, def: c.def, info: c.info || undefined })) });
    if (d.exercises) store.updateSet(s.id, { exercises: d.exercises });
    s.cards.slice().forEach((c, i) => { if (d.cards[i] && d.cards[i].starred) store.toggleStar(s.id, c.id); });
    return store.set(s.id) || s;
  }

  async function importFile(file, folderId) {
    return importData(await read(file), folderId);
  }

  async function openSet(d, folderId) {
    const s = await importData(d, folderId);
    EMF.ui.toast("Jeu importé : " + s.title);
    EMF.ui.go("#/jeu/" + encodeURIComponent(s.id));
  }

  async function restore(d) {
    const { store, ui } = EMF;
    const incoming = d.data && Array.isArray(d.data.sets) ? d.data.sets.length : 0;
    const when = new Date(d.exportedAt);
    const ok = await ui.confirm({
      title: "Restaurer la sauvegarde\u00a0?",
      message: "Tout ce qui est sur cet appareil (jeux, dossiers, progression, réglages) sera effacé et remplacé par la sauvegarde" +
        (isNaN(when) ? "" : " du " + when.toLocaleDateString("fr-FR")) + ". Sur cet appareil : " + jeux(store.sets().length) +
        ". Dans la sauvegarde : " + jeux(incoming) + ". Tu ne pourras pas revenir en arrière.",
      confirmLabel: "Tout remplacer",
      danger: true,
    });
    if (!ok) return;
    const r = store.restore(d);
    ui.toast("Sauvegarde restaurée : " + jeux(r.sets));
    ui.go("#/");
  }

  // File picker; onFile(file) errors are shown as a toast.
  let input = null;
  function choose(onFile) {
    if (input) input.remove();
    input = EMF.ui.h("input", { type: "file", accept: ".json,application/json", hidden: true });
    input.addEventListener("change", async () => {
      const file = input.files && input.files[0];
      input.remove();
      input = null;
      if (!file) return;
      try { await onFile(file); }
      catch (e) { EMF.ui.toast(e && String(e.message).startsWith("Ce fichier") ? e.message : BAD, { type: "error" }); }
    });
    document.body.append(input);
    input.click();
  }

  const pick = folderId => choose(async file => openSet(await read(file), folderId));
  const restoreFromFile = () => choose(async file => {
    try {
      const d = await read(file);
      await (isBackup(d) ? restore(d) : openSet(d, null));
    } catch (e) {
      // From Paramètres, "not a set" would make no sense for a broken backup.
      throw e && e.message === BAD ? new Error("Ce fichier n'est ni une sauvegarde ni un jeu EMFstudy.") : e;
    }
  });

  EMF.transfer = { exportSet, importFile, pick, exportAll, restoreFromFile };
})();
