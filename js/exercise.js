/* EMF.exercise : shared helpers for the fill-in-the-blank text and the mock exam (styles in css/views/cloze.css).
   norm(s) -> lowercase, NFC, ß -> ss, punctuation removed, spaces collapsed
   grade(input, answers) -> 2 exact, 1 accepted with a small tolerance (ae/oe/ue for ä/ö/ü, missing or wrong accent), 0 wrong. Case is ignored.
   makeCloze(host, text, prefix) -> items [{ inp, wrap, ans }]   text "Am Samstag habe ich [frei]." : one blank per [...], "/" separates accepted answers (the first is the fix)
   makeBank(host, items)         fills host with shuffled word chips; a tap fills the focused empty blank, else the next empty one
   gradeItems(items) -> number of correct blanks   marks inputs .ok / .bad, locks them and shows the fix under wrong ones
   charBar(host, chars)          row of buttons inserting a character at the caret of the last focused input inside the closest [data-charscope]; host hidden when chars is empty
   specialChars(strings) -> sorted unique lowercase non-ASCII letters found in the strings (ß last), [] if none
   Everything is built with createElement / textContent: answers and texts may come from the AI. */
EMF.exercise = (function () {
  const norm = s => String(s == null ? "" : s).toLowerCase().normalize("NFC").replace(/ß/g, "ss").replace(/[|()[\]«»"“”'’.,!?…:;]/g, " ").replace(/\s+/g, " ").trim();
  // Two lenient keys: umlauts spelled out and accents dropped (ü = ue = ue), or every diacritic dropped (ü = u, é = e).
  const strip = s => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  const keyA = s => strip(s.replace(/ä/g, "ae").replace(/ö/g, "oe").replace(/ü/g, "ue"));
  const same = (a, b) => (a === b ? 2 : keyA(a) === keyA(b) || strip(a) === strip(b) ? 1 : 0);

  function grade(input, answers) {
    const x = norm(input);
    if (!x) return 0;
    let best = 0;
    for (const a of answers || []) best = Math.max(best, same(x, norm(a)));
    return best;
  }

  const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

  // The last text input the user touched: chips and the character bar write into it.
  let last = null;
  document.addEventListener("focusin", e => { if (e.target instanceof HTMLInputElement && e.target.type === "text") last = e.target; });
  // Keeps the keyboard (and the caret) where it is when a chip or a character key is pressed.
  const KEYS = ".charbar button, .bank .chip";
  document.addEventListener("mousedown", e => { if (e.target.closest && e.target.closest(KEYS)) e.preventDefault(); });
  // Touch: iOS may still blur the field before the click, so remember it at pointerdown and give it back (keyboard included).
  let held = null;
  document.addEventListener("pointerdown", e => {
    const a = document.activeElement;
    held = e.target.closest && e.target.closest(KEYS) && a instanceof HTMLInputElement ? a : null;
  }, true);
  const refocus = e => { // e.detail is 0 for a keyboard "click": nothing to give back then
    const x = held;
    held = null;
    if (e.detail && x && x.isConnected && !x.readOnly && document.activeElement !== x) x.focus({ preventScroll: true });
  };

  const open = it => !it.inp.value && !it.inp.readOnly;

  function makeCloze(host, text, prefix) {
    host.replaceChildren();
    const items = [];
    String(text).split(/\[([^\]]+)\]/).forEach((part, i) => {
      if (i % 2 === 0) return host.append(document.createTextNode(part));
      const ans = part.split("/").map(s => s.trim()).filter(Boolean);
      if (!ans.length) return host.append(document.createTextNode("[" + part + "]"));
      const wrap = document.createElement("span"), inp = document.createElement("input");
      wrap.className = "bw";
      inp.type = "text"; inp.className = "blank"; inp.autocomplete = "off"; inp.spellcheck = false;
      inp.setAttribute("autocapitalize", "off"); inp.setAttribute("autocorrect", "off"); inp.enterKeyHint = "next"; // phone keyboard: "suivant"
      inp.id = prefix + "-" + items.length; inp.setAttribute("aria-label", "Trou " + (items.length + 1));
      inp.style.width = Math.max(4, ...ans.map(a => a.length)) + 2 + "ch";
      wrap.append(inp); host.append(wrap);
      items.push({ inp, wrap, ans });
    });
    // Enter goes to the next blank, or leaves the last one.
    items.forEach((it, i) => it.inp.addEventListener("keydown", e => {
      if (e.key !== "Enter") return;
      e.preventDefault();
      const next = items.slice(i + 1).find(x => !x.inp.readOnly);
      if (next) next.inp.focus(); else it.inp.blur();
    }));
    return items;
  }

  function gradeItems(items) {
    let ok = 0;
    for (const it of items) {
      const good = grade(it.inp.value, it.ans) > 0;
      const old = it.wrap.querySelector(".fix");
      if (old) old.remove();
      it.inp.classList.remove("ok", "bad");
      it.inp.classList.add(good ? "ok" : "bad");
      it.inp.readOnly = true;
      if (good) ok++;
      else {
        const f = document.createElement("span");
        f.className = "fix"; f.textContent = it.ans[0];
        it.wrap.append(f);
      }
    }
    return ok;
  }

  function makeBank(host, items) {
    host.replaceChildren(...shuffle(items.map(it => it.ans[0])).map(w => {
      const c = document.createElement("button");
      c.type = "button"; c.className = "chip"; c.textContent = w;
      return c;
    }));
    const chips = [...host.children];
    // A chip is "used" as many times as a blank holds its word.
    const refresh = () => {
      const vals = items.map(it => norm(it.inp.value));
      chips.forEach(c => {
        const k = vals.indexOf(norm(c.textContent));
        if (k > -1) vals[k] = null;
        c.classList.toggle("used", k > -1);
      });
    };
    items.forEach(it => it.inp.addEventListener("input", refresh));
    host.onclick = e => {
      const c = e.target.closest(".chip");
      if (!c) return;
      refocus(e);
      const mine = items.find(it => it.inp === last);
      let t = mine && open(mine) ? mine : items.find(open);
      if (!t && mine && !mine.inp.readOnly) t = mine; // everything is full: replace the focused word
      if (!t) return;
      t.inp.value = c.textContent;
      refresh();
      t.inp.classList.remove("pop"); void t.inp.offsetWidth; t.inp.classList.add("pop");
      const next = items.find(open);
      last = (next || t).inp;
    };
  }

  function specialChars(strings) {
    const set = new Set();
    for (const s of strings || []) for (const ch of String(s == null ? "" : s).toLowerCase()) if (ch > "~" && /\p{L}/u.test(ch)) set.add(ch);
    return [...set].sort((a, b) => (a === "ß") - (b === "ß") || (a < b ? -1 : 1));
  }

  function charBar(host, chars) {
    host.classList.add("charbar");
    host.replaceChildren();
    host.hidden = !chars || !chars.length;
    if (host.hidden) return;
    host.append(Object.assign(document.createElement("span"), { className: "charbar-label", textContent: "Caractères" }));
    for (const ch of chars) {
      const b = document.createElement("button");
      b.type = "button"; b.className = "charkey"; b.textContent = ch; b.setAttribute("aria-label", "Insérer " + ch);
      b.addEventListener("click", () => {
        held = null; // the focus below gives the field back
        const scope = host.closest("[data-charscope]");
        const t = last && scope && scope.contains(last) && !last.readOnly ? last : null;
        if (!t) return;
        const s = t.selectionStart == null ? t.value.length : t.selectionStart, e = t.selectionEnd == null ? s : t.selectionEnd;
        t.value = t.value.slice(0, s) + ch + t.value.slice(e);
        t.focus();
        try { t.setSelectionRange(s + ch.length, s + ch.length); } catch (err) { /* type without selection */ }
        t.dispatchEvent(new Event("input", { bubbles: true }));
      });
      host.append(b);
    }
  }

  return { norm, grade, makeCloze, makeBank, gradeItems, charBar, specialChars };
})();
