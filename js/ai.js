/* EMF.ai : the pupil's own AI account (Claude or Gemini) reads photos of vocabulary pages and suggests cards.
   The only file that talks to the network or touches the API key. Config in localStorage["emfstudy.ai.v1"]
   = { provider, keys: { claude, gemini }, models: { claude, gemini } }, never in the store.
   providers  config() -> { provider, model, hasKey, keyHint: "••••" + last 4 chars | "", anyKey (a key is saved for some provider) }
   setProvider(id) setModel(id) setKey(key) (throws { code: "bad_key", message } if malformed) clearKey() clearAll()
   ready() test({ signal }) -> Promise<{ ok: true }>
   extractCards(files, { signal, onProgress }) -> Promise<{ title, cards: [{ term, def, info? }], warnings: [string] }>
   makeExercises(cards, { want: { cloze, exam }, title, signal }) -> Promise<{ lang, texts, quiz, verbs }>  (one text-only request)
   subscribe(fn) -> unsubscribe()   MAX_PHOTOS
   Cost (Claude only, from the usage the API returns): extractCards and makeExercises results, and the errors they throw, carry cost (USD, 0 if unknown);
   spent() -> USD spent from this browser   resetSpent()   price(usd) -> "6,2 ct" | "1,25 $"
   Errors are { code, message }: message is a French sentence to show as is; it never contains the key, and the provider's
   text only as a short "Détail technique" on an HTTP 400. */
(function () {
  const KEY = "emfstudy.ai.v1";
  const MAX_PHOTOS = 6, MAX_SIDE = 1568, MAX_TITLE = 120, MAX_TEXT = 2000, MAX_CARDS = 2000;
  const TEST_MS = 20000, PHOTO_MS = 240000; // longest wait for the key test / for one photo
  // Printable ASCII only: anything else would make fetch() throw on the header.
  const KEY_RE = /^[\x21-\x7e]{8,500}$/;

  const providers = [
    {
      id: "claude", name: "Claude", free: false,
      keyUrl: "https://platform.claude.com/settings/keys",
      billUrl: "https://platform.claude.com/settings/billing",
      keyHelp: "Crée une clé dans la Claude Console. C'est payant : il faut du crédit prépayé sur ton compte (l'abonnement claude.ai ne suffit pas).",
      models: [
        { id: "claude-opus-5-5", label: "Claude Opus 5.5 (le plus précis)" },
        { id: "claude-sonnet-5-5", label: "Claude Sonnet 5.5 (plus rapide, moins cher)" },
        { id: "claude-haiku-5-5", label: "Claude Haiku 5.5 (le plus rapide, le moins cher)" },
      ],
    },
    {
      id: "gemini", name: "Gemini", free: true,
      keyUrl: "https://aistudio.google.com/apikey",
      keyHelp: "Crée une clé dans Google AI Studio avec ton compte Google. Une clé gratuite suffit, sans carte bancaire.",
      models: [
        { id: "gemini-flash-latest", label: "Gemini Flash (dernière version)" },
        { id: "gemini-3.5-flash-lite", label: "Gemini 3.5 Flash-Lite (plus rapide, plus léger)" },
      ],
    },
  ];

  const PROMPT = [
    "These are photos of vocabulary or course pages. Turn every item to learn into a flashcard.",
    "- term: the word or notion to learn, copied exactly from the page. For a language vocabulary list, the foreign-language word; for a noun, with its article (e.g. \"die Freiheit\").",
    "- definition: its translation or its definition, copied exactly from the page.",
    "- info: extra facts about the term, \"\" or [] when unknown or not printed:",
    "  - kind: nom (noun), verbe (verb), adjectif (adjective), expression (phrase, idiom) or autre (anything else, or not a language item).",
    "  - article: the article of a noun, the same as in term.",
    "  - plural: the plural of a noun as printed; if only an ending is printed (\"-en\"), write the whole plural word (\"Freiheiten\").",
    "  - forms: for a verb, its principal forms as printed (e.g. \"er gewinnt, gewann, hat gewonnen\").",
    "  - examples: example sentences printed on the page for this term, copied exactly, at most 3.",
    "  - alt: other accepted forms of term printed on the page (e.g. the feminine \"die Zuschauerin\"), at most 4.",
    "- Only when the page is clearly a language vocabulary list and the article or the plural of a noun is not printed, you may add it (article in term and info.article, or info.plural) if it is a certain dictionary fact. Never invent examples.",
    "- Keep the order of the page.",
    "- Apart from that, never invent, complete or correct anything. Skip what is unreadable.",
    "- title: a short name for the set, in the main language of the page.",
    "Answer in the language of the page. Reply with JSON only, nothing else:",
    '{"title": string, "cards": [{"term": string, "definition": string, "info": {"kind": string, "article": string, "plural": string, "forms": string, "examples": [string], "alt": [string]}}]}',
    'If there is nothing to learn on the photo, reply {"title": "", "cards": []}.',
  ].join("\n");

  // Strict structured outputs (Claude) and responseJsonSchema (Gemini): every property required, no min/max, "" or [] when unknown.
  const S = { type: "string" }, LIST = { type: "array", items: S };
  const obj = props => ({ type: "object", properties: props, required: Object.keys(props), additionalProperties: false });
  const arrayOf = props => ({ type: "array", items: obj(props) });
  const SCHEMA = obj({
    title: S,
    cards: arrayOf({
      term: S, definition: S,
      // No "" in the enum: some Gemini versions reject empty enum values; "autre" stands for unknown.
      info: obj({ kind: { type: "string", enum: ["nom", "verbe", "adjectif", "expression", "autre"] }, article: S, plural: S, forms: S, examples: LIST, alt: LIST }),
    }),
  });
  const EX_SCHEMA = obj({
    lang: S,
    texts: arrayOf({ title: S, text: S }),
    quiz: arrayOf({ q: S, options: LIST, answer: { type: "integer" } }),
    verbs: arrayOf({ hint: S, sentence: S, answer: S, infinitive: S }),
  });

  // Text-only prompt for makeExercises; cards are capped so a huge set stays one reasonable request.
  function exPrompt(cards, want, title) {
    const lines = cards.slice(0, 300).map(c => {
      const i = c.info || {};
      const extra = [i.kind, i.plural && "plural " + i.plural, i.forms].concat((i.alt || []).map(a => "also " + a)).filter(Boolean).join("; ");
      return "- " + str(c.term, 200) + " = " + str(c.def, 200) + (extra ? " (" + str(extra, 300) + ")" : "");
    });
    return [
      "You write revision exercises for a pupil from the flashcards below (term = definition (extra facts)).",
      title ? "Set title: " + title : null,
      "1. lang: detect the language of the terms. If the set is a foreign-language vocabulary, give its BCP-47 code (e.g. \"de\", \"en\"). Otherwise (e.g. definitions of a school subject written in French) give \"\" and write everything in the language of the cards.",
      "2. Use ONLY the vocabulary of the list plus very simple common words of the same school level.",
      `3. texts: exactly ${want.cloze ? 3 : 1} short coherent text${want.cloze ? "s" : ""}, each with a title, written in the language of the terms. Each text has 8 to 11 blanks. A blank is the expected word in square brackets: "Am Samstag habe ich [frei]." Each blank is a word or form from the list; conjugated or declined forms are allowed. When several answers fit, separate them with "/" inside the brackets, the best first: "[Zuschauer/Zuschauerin]". Never repeat the same blank in one text. No other square brackets.`,
      want.exam
        ? "4. quiz: 8 to 12 items. q is a sentence in the language of the terms with ___ where one word is missing; options are 4 different words taken from the list; exactly one option fits; answer is the index (0 to 3) of that option. Vary the position of the right answer."
        : "4. quiz: [].",
      want.exam
        ? "5. verbs: only if the list contains verbs and lang is not \"\": up to 10 items. hint = tense, person, written in the language of the terms (e.g. \"Präsens, er\"); sentence in that language with ___ where the conjugated verb goes; answer = the conjugated form; infinitive = the verb from the list. Otherwise []."
        : "5. verbs: [].",
      "Every sentence must be correct and natural. Reply with JSON only, nothing else:",
      '{"lang": string, "texts": [{"title": string, "text": string}], "quiz": [{"q": string, "options": [string], "answer": integer}], "verbs": [{"hint": string, "sentence": string, "answer": string, "infinitive": string}]}',
      "",
      "Flashcards:",
    ].filter(l => l !== null).concat(lines).join("\n");
  }

  const MESSAGES = {
    no_key: () => "Aucune clé enregistrée : va dans « Mon IA » pour coller ta clé.",
    bad_key: p => `Ta clé est refusée par ${p.name} : vérifie qu'elle est complète et toujours active.`,
    no_credit: p => `Ton compte ${p.name} n'a plus de crédit : recharge-le ou vérifie sa facturation.`,
    rate_limit: () => "Trop de demandes d'un coup : attends une minute puis réessaie.",
    too_large: () => "Cette photo est trop lourde pour l'IA : essaie avec une photo plus petite.",
    bad_image: () => "Impossible de lire cette image : choisis une photo (JPEG, PNG…).",
    refused: () => "L'IA a refusé de lire cette photo.",
    empty: () => "Aucune carte trouvée : vérifie que les photos sont nettes et bien cadrées.",
    network: p => `Impossible de joindre ${p.name} : vérifie ta connexion Internet. À l'école, le réseau bloque peut-être ce site.`,
    server: p => `${p.name} est surchargé ou en panne : réessaie dans quelques minutes.`,
    aborted: () => "Analyse annulée.",
    unknown: () => "Une erreur inattendue s'est produite : réessaie un peu plus tard.",
  };
  const STOP_ALL = ["no_key", "bad_key", "no_credit", "aborted"];

  let cfg, subs = [], warned = false;
  const find = id => providers.find(p => p.id === id) || null;
  const cur = () => find(cfg.provider);
  const err = (code, message) => ({ code, message: message || MESSAGES[code](cur()) });
  const str = (v, max) => (typeof v === "string" ? v.trim().slice(0, max) : "");

  // USD per million tokens [input, output], Claude price list of 2026-11. No entry (Gemini) = no cost shown.
  const PRICES = { "claude-opus-5-5": [4, 20], "claude-sonnet-5-5": [2, 10], "claude-haiku-5-5": [0.1, 0.5] };
  const COST_KEY = "emfstudy.cost.v1"; // its own entry: erasing the key must not erase what was spent
  let session = 0; // USD since the page was loaded
  const usd = (model, u) => { const p = PRICES[model]; return p && u ? ((+u.input_tokens || 0) * p[0] + (+u.output_tokens || 0) * p[1]) / 1e6 : 0; };
  console.assert(Math.abs(usd("claude-opus-5-5", { input_tokens: 1e6, output_tokens: 1e6 }) - 24) < 1e-9 && usd("gemini-flash-latest", {}) === 0, "EMF.ai cost");
  // Never less than this page's own counter: still right when localStorage is blocked or full.
  const spent = () => { let v = 0; try { v = Math.max(0, +localStorage.getItem(COST_KEY)) || 0; } catch (e) {} return Math.max(v, session); };
  function charge(model, usage) {
    const c = usd(model, usage);
    if (!c) return;
    const before = spent();
    session += c;
    try { localStorage.setItem(COST_KEY, String(before + c)); } catch (e) {}
    notify();
  }
  // A failed, refused or cancelled run is billed too: its error carries what was spent, like a result does.
  async function costed(run) {
    const t0 = session;
    try { const r = await run(); r.cost = session - t0; return r; }
    catch (e) { if (e && typeof e === "object") e.cost = session - t0; throw e; }
  }

  function load() {
    let d = null;
    try { d = JSON.parse(localStorage.getItem(KEY)); } catch (e) {}
    if (!d || typeof d !== "object") d = {};
    const field = (o, id) => (o && typeof o === "object" && typeof o[id] === "string" ? o[id] : "");
    cfg = { provider: find(d.provider) ? d.provider : providers[0].id, keys: {}, models: {} };
    providers.forEach(p => {
      const k = field(d.keys, p.id), m = field(d.models, p.id);
      cfg.keys[p.id] = KEY_RE.test(k) ? k : "";
      cfg.models[p.id] = p.models.some(x => x.id === m) ? m : p.models[0].id;
    });
  }

  function change(fn) {
    fn();
    try { localStorage.setItem(KEY, JSON.stringify(cfg)); }
    catch (e) {
      if (!warned) {
        warned = true;
        EMF.ui && EMF.ui.toast("Impossible d'enregistrer ta configuration sur cet appareil : elle sera oubliée en fermant la page.", { type: "error" });
      }
    }
    notify();
  }
  const notify = () => subs.slice().forEach(f => { if (subs.includes(f)) f(); });

  function headers(p, key) {
    return p.id === "claude"
      ? { "x-api-key": key, "anthropic-version": "2023-06-01", "content-type": "application/json", "anthropic-dangerous-direct-browser-access": "true" }
      : { "x-goog-api-key": key, "content-type": "application/json" };
  }

  // Maps an HTTP error to our codes; the provider's own text is only matched, never shown.
  function httpError(p, status, body, key) {
    const e = (body && body.error) || {}, text = String(e.message || "") + " " + JSON.stringify(e.details || "");
    // 400 = our request was refused: a short, key-free piece of the provider's message helps diagnose the first real test.
    const detail = () => {
      let d = String(e.message || "");
      if (key) d = d.split(key).join("…");
      d = d.replace(/sk-ant-[\w-]*|AIza[\w-]*|[\w-]{32,}/g, "…").replace(/\s+/g, " ").trim().slice(0, 200);
      return d ? " Détail technique : " + d : "";
    };
    if (status === 401 || (status === 403 && /api.?key|leaked/i.test(text)) || (p.id === "gemini" && status === 400 && /api.?key/i.test(text))) return err("bad_key");
    // Other 403s are about the account (verification, billing, access), not the key: a new key would not help.
    if (status === 403) return err("no_credit", `Ton compte ${p.name} doit être vérifié ou activé (vérification ou facturation) : ouvre la page où tu as créé ta clé et suis les indications.`);
    if (status === 429 && /per ?day|daily/i.test(text)) return err("rate_limit", "Ta clé a atteint sa limite du jour : réessaie demain ou choisis l'autre modèle dans « Mon IA ».");
    if (status === 429) return err("rate_limit");
    if (status === 402 || /credit balance|billing/i.test(text)) return err("no_credit");
    if (status === 413) return err("too_large");
    if (status === 404) return err("unknown", "Ce modèle n'est pas disponible avec ta clé : choisis-en un autre dans « Mon IA ».");
    if (status >= 500) return err("server");
    if (status === 400) { const c = /image/i.test(text) ? "bad_image" : "unknown"; return err(c, MESSAGES[c](p) + detail()); }
    if (/image/i.test(text)) return err("bad_image");
    return err("unknown");
  }

  // Raw fetch on purpose: no-build classic-script app, two providers, no SDK.
  // A request still unanswered after `ms` (unstable Wi-Fi) is stopped and reported as a network error.
  async function call(p, url, init, signal, ms) {
    const ac = new AbortController(), stop = () => ac.abort();
    if (signal && signal.aborted) stop(); else if (signal) signal.addEventListener("abort", stop);
    const timer = setTimeout(stop, ms);
    const fail = () => err(signal && signal.aborted ? "aborted" : "network");
    let res, body = null;
    try {
      try { res = await fetch(url, Object.assign({}, init, { signal: ac.signal })); }
      catch (e) { throw fail(); }
      try { body = await res.json(); } catch (e) {}
      if (ac.signal.aborted) throw fail();
    } finally {
      clearTimeout(timer);
      if (signal) signal.removeEventListener("abort", stop);
    }
    if (!res.ok) throw httpError(p, res.status, body, init.headers && (init.headers["x-api-key"] || init.headers["x-goog-api-key"]));
    if (!body || typeof body !== "object") throw err("server");
    return body;
  }

  // Decodes, scales the long side down to MAX_SIDE and re-encodes as JPEG; returns base64 without the data: prefix.
  async function toJpeg(file) {
    const bad = () => err("bad_image", `Impossible de lire l'image « ${str(file && file.name, 80) || "sans nom"} » : choisis une photo (JPEG, PNG…).`);
    let img;
    try { img = await createImageBitmap(file); } catch (e) { throw bad(); }
    const s = Math.min(1, MAX_SIDE / Math.max(img.width, img.height));
    const c = document.createElement("canvas");
    c.width = Math.max(1, Math.round(img.width * s));
    c.height = Math.max(1, Math.round(img.height * s));
    const g = c.getContext("2d");
    g.fillStyle = "#fff"; // transparent PNGs would turn black in JPEG
    g.fillRect(0, 0, c.width, c.height);
    g.drawImage(img, 0, 0, c.width, c.height);
    if (img.close) img.close();
    const blob = await new Promise(r => c.toBlob(r, "image/jpeg", 0.85));
    if (!blob) throw bad();
    const url = await new Promise((r, j) => { const fr = new FileReader(); fr.onload = () => r(fr.result); fr.onerror = j; fr.readAsDataURL(blob); });
    return url.slice(url.indexOf(",") + 1);
  }

  // The model text is untrusted: first {...} block parsed, anything else is an error.
  function readJson(text, truncated, cutMessage) {
    const t = String(text || "").replace(/```[a-z]*/gi, "");
    const a = t.indexOf("{"), b = t.lastIndexOf("}");
    let d = null;
    if (a >= 0 && b > a) try { d = JSON.parse(t.slice(a, b + 1)); } catch (e) {}
    if (!d || typeof d !== "object") throw truncated ? err("too_large", cutMessage) : err("unknown", "La réponse de l'IA est illisible : réessaie.");
    return d;
  }

  // Strings only, trimmed, capped like the editor, empty pairs dropped; info cleaned by the store's own rules.
  function parse(text, truncated) {
    const d = readJson(text, truncated, "Il y a trop de texte sur cette photo : photographie la page en deux parties.");
    const cards = (Array.isArray(d.cards) ? d.cards : [])
      .map(c => (c && typeof c === "object" ? { term: str(c.term, MAX_TEXT), def: str(c.definition, MAX_TEXT), info: EMF.store.clean.info(c.info) } : null))
      .filter(c => c && (c.term || c.def));
    return { title: str(d.title, MAX_TITLE), cards };
  }

  // One request (with or without a photo) -> { text, truncated }. data: base64 JPEG or null.
  async function generate(p, key, model, { prompt, data, effort }, schema, signal) {
    if (p.id === "claude") {
      const content = [{ type: "text", text: prompt }];
      if (data) content.unshift({ type: "image", source: { type: "base64", media_type: "image/jpeg", data } });
      const body = await call(p, "https://api.anthropic.com/v1/messages", {
        method: "POST", headers: headers(p, key),
        body: JSON.stringify({
          model, max_tokens: 16000,
          output_config: { effort, format: { type: "json_schema", schema } },
          messages: [{ role: "user", content }],
        }),
      }, signal, PHOTO_MS);
      charge(model, body.usage);
      if (body.stop_reason === "refusal") throw err("refused");
      const text = (Array.isArray(body.content) ? body.content : []).filter(b => b && b.type === "text" && typeof b.text === "string").map(b => b.text).join("");
      return { text, truncated: body.stop_reason === "max_tokens" };
    }
    const parts = [{ text: prompt }];
    if (data) parts.unshift({ inline_data: { mime_type: "image/jpeg", data } });
    const body = await call(p, `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
      method: "POST", headers: headers(p, key),
      body: JSON.stringify({
        contents: [{ parts }],
        generationConfig: { responseMimeType: "application/json", responseJsonSchema: schema },
      }),
    }, signal, PHOTO_MS);
    if (body.promptFeedback && body.promptFeedback.blockReason) throw err("refused");
    const cand = (Array.isArray(body.candidates) && body.candidates[0]) || {};
    const out = (cand.content && Array.isArray(cand.content.parts)) ? cand.content.parts : [];
    const text = out.filter(x => x && !x.thought && typeof x.text === "string").map(x => x.text).join("");
    if (!text.trim() && cand.finishReason && !["STOP", "MAX_TOKENS"].includes(cand.finishReason)) throw err("refused");
    return { text, truncated: cand.finishReason === "MAX_TOKENS" };
  }

  async function readPhoto(p, key, model, data, signal) {
    const r = await generate(p, key, model, { prompt: PROMPT, data, effort: "low" }, SCHEMA, signal);
    return parse(r.text, r.truncated);
  }

  load();
  // Another tab changed or erased the config: follow it, so this tab never writes an erased key back.
  window.addEventListener("storage", e => { if (e.key === KEY || e.key === null) { load(); notify(); } else if (e.key === COST_KEY) notify(); });

  EMF.ai = {
    providers,
    MAX_PHOTOS,
    config() {
      const k = cfg.keys[cfg.provider];
      return { provider: cfg.provider, model: cfg.models[cfg.provider], hasKey: !!k, keyHint: k ? "••••" + k.slice(-4) : "",
        anyKey: providers.some(p => !!cfg.keys[p.id]) };
    },
    setProvider(id) { if (find(id)) change(() => { cfg.provider = id; }); },
    setModel(id) { if (cur().models.some(m => m.id === id)) change(() => { cfg.models[cfg.provider] = id; }); },
    setKey(key) {
      const k = typeof key === "string" ? key.trim() : "";
      if (!KEY_RE.test(k)) throw err("bad_key", "Cette clé n'a pas l'air valide : copie-la en entier, sans espace.");
      if (cfg.provider === "claude" && /^AIza/.test(k)) throw err("bad_key", "C'est une clé Gemini : choisis Gemini plus haut.");
      if (cfg.provider === "gemini" && /^sk-ant-/.test(k)) throw err("bad_key", "C'est une clé Claude : choisis Claude plus haut.");
      change(() => { cfg.keys[cfg.provider] = k; });
    },
    clearKey() { change(() => { cfg.keys[cfg.provider] = ""; }); },
    clearAll() {
      try { localStorage.removeItem(KEY); } catch (e) {}
      load();
      notify();
    },
    ready: () => !!cfg.keys[cfg.provider],
    spent,
    resetSpent() { session = 0; try { localStorage.removeItem(COST_KEY); } catch (e) {} notify(); },
    price: v => (v >= 0.9995 ? v.toFixed(2).replace(".", ",") + " $" : (v * 100).toFixed(v < 0.01 ? 2 : 1).replace(".", ",") + " ct"),

    async test({ signal } = {}) {
      const p = cur(), key = cfg.keys[p.id];
      if (!key) throw err("no_key");
      const url = p.id === "claude" ? "https://api.anthropic.com/v1/models" : "https://generativelanguage.googleapis.com/v1beta/models";
      await call(p, url, { headers: headers(p, key) }, signal, TEST_MS);
      return { ok: true };
    },

    extractCards(files, { signal, onProgress } = {}) { return costed(async () => {
      const p = cur(), key = cfg.keys[p.id], model = cfg.models[p.id];
      if (!key) throw err("no_key");
      const list = Array.from(files || []);
      if (!list.length) throw err("empty", "Choisis au moins une photo.");
      if (list.length > MAX_PHOTOS) throw err("too_large", `${MAX_PHOTOS} photos au maximum à la fois.`);
      const cards = [], seen = new Set(), warnings = [];
      let title = "", first = null;
      for (let i = 0; i < list.length; i++) {
        if (signal && signal.aborted) throw err("aborted");
        try {
          const r = await readPhoto(p, key, model, await toJpeg(list[i]), signal);
          if (!r.cards.length) throw err("empty", "aucune carte trouvée sur cette photo.");
          title = title || r.title;
          r.cards.forEach(c => {
            const id = (c.term + "\n" + c.def).toLowerCase();
            if (seen.has(id) || cards.length >= MAX_CARDS) return;
            seen.add(id);
            cards.push(c);
          });
        } catch (e) {
          if (signal && signal.aborted) throw err("aborted");
          const x = e && MESSAGES[e.code] ? e : err("unknown");
          if (STOP_ALL.includes(x.code)) throw x;
          first = first || x;
          warnings.push(`Photo ${i + 1} : ${x.message}`);
        }
        if (onProgress) onProgress({ done: i + 1, total: list.length });
      }
      if (!cards.length) throw first && first.code !== "empty" ? first : err("empty");
      return { title, cards, warnings };
    }); },

    makeExercises(cards, { want, title, signal } = {}) { return costed(async () => {
      const p = cur(), key = cfg.keys[p.id], model = cfg.models[p.id];
      const w = { cloze: !!(want && want.cloze), exam: !!(want && want.exam) };
      if (!w.cloze && !w.exam) w.cloze = true;
      const list = (Array.isArray(cards) ? cards : []).filter(c => c && str(c.term, MAX_TEXT) && str(c.def, MAX_TEXT));
      if (list.length < 4) throw err("empty", "Il faut au moins 4 cartes avec un terme et une définition pour créer des exercices.");
      if (!key) throw err("no_key");
      if (signal && signal.aborted) throw err("aborted");
      let r;
      try { r = await generate(p, key, model, { prompt: exPrompt(list, w, str(title, MAX_TITLE)), data: null, effort: "medium" }, EX_SCHEMA, signal); }
      catch (e) {
        if (e && e.code === "refused") throw err("refused", "L'IA a refusé de créer ces exercices.");
        throw e && MESSAGES[e.code] ? e : err("unknown");
      }
      const x = EMF.store.clean.exercises(readJson(r.text, r.truncated, "La réponse de l'IA a été coupée : réessaie avec moins de cartes."));
      if (!x || !x.texts.length && (w.cloze || !x.quiz.length)) throw err("empty", "L'IA n'a pas renvoyé d'exercice utilisable : réessaie.");
      return { lang: x.lang, texts: x.texts, quiz: w.exam ? x.quiz : [], verbs: w.exam ? x.verbs : [] };
    }); },

    subscribe(fn) {
      subs.push(fn);
      return () => { subs = subs.filter(f => f !== fn); };
    },
  };
})();
