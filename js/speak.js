/* EMF.speak : read a word aloud with the browser's speech synthesis (no network, no key).
   can()               -> true when the browser can speak
   langOf(set)         -> BCP-47 code of the cards' language: set.exercises.lang, else "de" when a card has der/die/das, else "fr" when the set has exercises, else "" (unknown: no speech)
   say(text, lang, btn?) stops the current speech and speaks text ("|" and parentheses are not read); on iOS a bare code gets a region and an installed voice.
                       No installed voice for the language (decided only once the voice list is loaded): a toast says so once per language (speech is still tried).
                       btn gets .is-speaking + aria-pressed="true" from the utterance's start to its end / error / stop()
   stop()              stops the speech (also done on every route change)
   button(text, lang)  -> small round "Écouter" button (aria-pressed = speaking), or null when speech is unavailable / lang or text empty.
                       Click while speaking = stop. A click does not reach the parent (card, row). */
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

  // cur = the utterance asked last and its button; events of older (cancelled) utterances are ignored.
  let cur = null;
  const warned = new Set();
  const mark = (b, on) => { if (b) { b.classList.toggle("is-speaking", on); b.setAttribute("aria-pressed", on ? "true" : "false"); } };
  function stop() {
    if (cur) { mark(cur.b, false); cur = null; }
    try { if (can() && (!IOS || speechSynthesis.speaking || speechSynthesis.pending)) speechSynthesis.cancel(); } catch (e) { /* nothing to stop */ }
  }
  // On iOS the list loads late: while it is empty nothing is decided. Once per language per session, the speech is still tried.
  function noVoice(lang) {
    const list = speechSynthesis.getVoices(), base = low(lang).split("-")[0];
    if (!list.length || warned.has(base) || list.some(v => low(v.lang).split("-")[0] === base)) return;
    warned.add(base);
    EMF.ui.toast("Aucune voix n'est installée pour cette langue sur cet appareil.", { type: "error", duration: 4000 });
  }

  function say(text, lang, b) {
    const t = clean(text);
    if (!can() || !t) return;
    try {
      noVoice(lang);
      const busy = speechSynthesis.speaking || speechSynthesis.pending;
      if (busy || !IOS) speechSynthesis.cancel(); // desktop: always, as before (also unsticks Chrome)
      const u = new SpeechSynthesisUtterance(t);
      u.lang = lang; u.rate = 0.9;
      if (IOS) {
        const code = low(lang).includes("-") ? low(lang) : low(REGION[low(lang)] || lang), v = voiceFor(code);
        u.lang = v ? v.lang : code;
        if (v) u.voice = v;
      }
      if (cur && cur.b !== b) mark(cur.b, false);
      cur = { u, b };
      u.onstart = () => { if (cur && cur.u === u) mark(b, true); };
      u.onend = u.onerror = () => { if (cur && cur.u === u) { mark(b, false); cur = null; } };
      // iOS: a stop() during the 120 ms wait cancels the delayed speak too.
      if (busy && IOS) setTimeout(() => { if (cur && cur.u === u) speechSynthesis.speak(u); }, 120); else speechSynthesis.speak(u);
    } catch (e) { /* speech unavailable: stay silent */ }
  }

  function button(text, lang) {
    if (!can() || !lang || !clean(text)) return null;
    const b = EMF.ui.h("button", { type: "button", class: "btn btn--ghost btn--icon btn--sm speak-btn", "aria-label": "Écouter", "aria-pressed": "false", title: "Écouter" }, EMF.ui.icon("speaker"));
    b.addEventListener("click", e => { e.stopPropagation(); if (b.classList.contains("is-speaking")) stop(); else say(text, lang, b); });
    return b;
  }
  window.addEventListener("hashchange", stop);

  return { can, langOf, say, stop, button };
})();
