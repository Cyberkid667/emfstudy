/* EMF.speak : read a word aloud with the browser's speech synthesis (no network, no key).
   can()               -> true when the browser can speak
   langOf(set)         -> BCP-47 code of the cards' language: set.exercises.lang, else "de" when a card has der/die/das, else "fr" when the set has exercises, else "" (unknown: no speech)
   say(text, lang)     stops the current speech and speaks text ("|" and parentheses are not read); on iOS a bare code gets a region and an installed voice
   button(text, lang)  -> small round "Écouter" button, or null when speech is unavailable / lang or text empty. A click does not reach the parent (card, row). */
EMF.speak = (function () {
  const can = () => "speechSynthesis" in window;
  const clean = t => String(t == null ? "" : t).replace(/[|()]/g, " ").replace(/\s+/g, " ").trim();

  function langOf(set) {
    const ex = set && set.exercises, l = ex && typeof ex.lang === "string" ? ex.lang.trim() : "";
    if (l) return l;
    if (set && (set.cards || []).some(c => c.info && /^(der|die|das)$/i.test(String(c.info.article || "").trim()))) return "de";
    return ex ? "fr" : "";
  }

  // iPhone / iPad (iPadOS says "Macintosh"): a bare "de" may get no voice, and speak() right after cancel() can be dropped.
  // Desktop keeps the plain path the user validated.
  const IOS = /iP(hone|ad|od)/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
  const REGION = { de: "de-DE", fr: "fr-FR", en: "en-GB", it: "it-IT", es: "es-ES" };
  const low = l => String(l || "").toLowerCase().replace("_", "-");
  // Best installed voice for the code: same region first, else same language. Novelty voices (Eloquence, "Bells"...) are skipped.
  function voiceFor(code) {
    const base = code.split("-")[0];
    const list = speechSynthesis.getVoices().filter(v => !/eloquence|speech\.synthesis\.voice/i.test(v.voiceURI || ""));
    return list.find(v => low(v.lang) === code) || list.find(v => low(v.lang).split("-")[0] === base) || null;
  }
  if (IOS && can()) try { speechSynthesis.getVoices(); } catch (e) { /* the list loads late: ask early */ }

  function say(text, lang) {
    const t = clean(text);
    if (!can() || !t) return;
    try {
      const busy = speechSynthesis.speaking || speechSynthesis.pending;
      if (busy || !IOS) speechSynthesis.cancel(); // desktop: always, as before (also unsticks Chrome)
      const u = new SpeechSynthesisUtterance(t);
      u.lang = lang; u.rate = 0.9;
      if (IOS) {
        const code = low(lang).includes("-") ? low(lang) : low(REGION[low(lang)] || lang), v = voiceFor(code);
        u.lang = v ? v.lang : code;
        if (v) u.voice = v;
      }
      if (busy && IOS) setTimeout(() => speechSynthesis.speak(u), 120); else speechSynthesis.speak(u);
    } catch (e) { /* speech unavailable: stay silent */ }
  }

  function button(text, lang) {
    if (!can() || !lang || !clean(text)) return null;
    const b = EMF.ui.h("button", { type: "button", class: "btn btn--ghost btn--icon btn--sm speak-btn", "aria-label": "Écouter", title: "Écouter" }, EMF.ui.icon("speaker"));
    b.addEventListener("click", e => { e.stopPropagation(); say(text, lang); });
    return b;
  }

  return { can, langOf, say, button };
})();
