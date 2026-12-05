/* EMF.transfer : moves one set between devices with a file (each device has its own localStorage).
   exportSet(setId)               share sheet on touch devices (when files can be shared), download otherwise
   importFile(file, folderId) -> Promise<set>   throws Error(message for the user)
   pick(folderId)                 file picker -> importFile -> toast + go to the new set
   File: { app: "EMFstudy", version: 1, exportedAt, set: { title, description, cards: [{ term, def, starred, info? }], exercises? } }
   Never progress, ids, settings or the AI key. Imported content is untrusted: it goes through the store API (cleaning + limits). */
(function () {
  const MAX_SIZE = 5 * 1024 * 1024, SUFFIX = " (importé)";
  const BAD = "Ce fichier n'est pas un jeu EMFstudy.";

  // Letters (any language), digits, spaces, - and _ only; max 60 chars.
  const fileName = title => (String(title || "").replace(/[^\p{L}\p{N} _-]+/gu, "").replace(/\s+/g, " ").trim().slice(0, 60).trim() || "jeu") + ".emfstudy.json";

  function payload(s) {
    const set = {
      title: s.title, description: s.description,
      cards: s.cards.map(c => Object.assign({ term: c.term, def: c.def, starred: c.starred }, c.info ? { info: c.info } : {})),
    };
    if (s.exercises) set.exercises = s.exercises;
    return { app: "EMFstudy", version: 1, exportedAt: new Date().toISOString(), set };
  }

  // Shape check + the store's own card filter (term/def strings, not both empty, 2000 max), so that
  // the created cards keep the same order as this list (needed to restore the stars).
  function parse(text) {
    let d;
    try { d = JSON.parse(text); } catch (e) { throw new Error(BAD); }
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

  function exportSet(setId) {
    const s = EMF.store.set(setId);
    if (!s) return;
    const name = fileName(s.title), json = JSON.stringify(payload(s), null, 1);
    const file = typeof File === "function" ? new File([json], name, { type: "application/json" }) : null;
    const touch = window.matchMedia && matchMedia("(pointer: coarse)").matches;
    if (touch && file && navigator.canShare && navigator.canShare({ files: [file] })) {
      // Called straight from the click: share() needs the user gesture.
      navigator.share({ files: [file], title: s.title })
        .then(() => EMF.ui.toast("Jeu exporté"))
        .catch(e => { if (!e || e.name !== "AbortError") download(json, name); });
      return;
    }
    download(json, name);
  }

  function download(json, name) {
    const url = URL.createObjectURL(new Blob([json], { type: "application/json" }));
    const a = EMF.ui.h("a", { href: url, download: name, hidden: true });
    document.body.append(a);
    a.click();
    a.remove();
    // Safari may still be reading the blob right after the click.
    setTimeout(() => URL.revokeObjectURL(url), 30000);
    EMF.ui.toast("Jeu exporté");
  }

  async function importFile(file, folderId) {
    if (!file) throw new Error(BAD);
    if (file.size > MAX_SIZE) throw new Error("Ce fichier est trop gros (5 Mo maximum).");
    const d = parse(await file.text());
    const { store } = EMF;
    let title = d.title || "Sans titre";
    if (store.sets().some(s => s.title === title)) title = title.slice(0, 120 - SUFFIX.length) + SUFFIX;
    // createSet cleans the info itself; exercises and stars only exist through updateSet / toggleStar.
    const s = store.createSet({ title, description: d.description, folderId: folderId || null, cards: d.cards.map(c => ({ term: c.term, def: c.def, info: c.info || undefined })) });
    if (d.exercises) store.updateSet(s.id, { exercises: d.exercises });
    s.cards.slice().forEach((c, i) => { if (d.cards[i] && d.cards[i].starred) store.toggleStar(s.id, c.id); });
    return store.set(s.id) || s;
  }

  let input = null;
  function pick(folderId) {
    if (input) input.remove();
    input = EMF.ui.h("input", { type: "file", accept: ".json,application/json", hidden: true });
    input.addEventListener("change", async () => {
      const file = input.files && input.files[0];
      input.remove();
      input = null;
      if (!file) return;
      try {
        const s = await importFile(file, folderId);
        EMF.ui.toast("Jeu importé : " + s.title);
        EMF.ui.go("#/jeu/" + encodeURIComponent(s.id));
      } catch (e) {
        EMF.ui.toast(e && String(e.message).startsWith("Ce fichier") ? e.message : BAD);
      }
    });
    document.body.append(input);
    input.click();
  }

  EMF.transfer = { exportSet, importFile, pick };
})();
