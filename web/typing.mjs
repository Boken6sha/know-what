// Touch typing: keyboards, fingers, lessons and counting. No screen code, so it can be tested with node.
import { allKana, hasKana, romaji } from "./logic.mjs";

// Fingers: l or r for the hand, then P pinky, R ring, M middle, I index, T thumb.

const ROWS = [
  ["Backquote", "Digit1", "Digit2", "Digit3", "Digit4", "Digit5", "Digit6", "Digit7", "Digit8", "Digit9", "Digit0", "Minus", "Equal"],
  ["KeyQ", "KeyW", "KeyE", "KeyR", "KeyT", "KeyY", "KeyU", "KeyI", "KeyO", "KeyP", "BracketLeft", "BracketRight"],
  ["KeyA", "KeyS", "KeyD", "KeyF", "KeyG", "KeyH", "KeyJ", "KeyK", "KeyL", "Semicolon", "Quote", "Backslash"],
  ["IntlBackslash", "KeyZ", "KeyX", "KeyC", "KeyV", "KeyB", "KeyN", "KeyM", "Comma", "Period", "Slash"],
];
const FINGERS = {
  lP: "Backquote Digit1 KeyQ KeyA KeyZ IntlBackslash ShiftLeft", lR: "Digit2 KeyW KeyS KeyX", lM: "Digit3 KeyE KeyD KeyC", lI: "Digit4 Digit5 KeyR KeyT KeyF KeyG KeyV KeyB",
  rI: "Digit6 Digit7 KeyY KeyU KeyH KeyJ KeyN KeyM", rM: "Digit8 KeyI KeyK Comma", rR: "Digit9 KeyO KeyL Period",
  rP: "Digit0 Minus Equal KeyP BracketLeft BracketRight Semicolon Quote Backslash Slash Enter ShiftRight", rT: "Space AltRight",
};
export const fingerOf = Object.fromEntries(Object.entries(FINGERS).flatMap(([finger, codes]) => codes.split(" ").map((c) => [c, finger])));

// Each keyboard: its four rows without and with Shift, what AltGr adds, and the keys that wait for the next letter.
export const LAYOUTS = {
  de: { name: "Deutsch (QWERTZ)", words: "de", rows: ["^1234567890ß´", "qwertzuiopü+", "asdfghjklöä#", "<yxcvbnm,.-"], shift: ["°!\"§$%&/()=?`", "QWERTZUIOPÜ*", "ASDFGHJKLÖÄ'", ">YXCVBNM;:_"],
    altgr: { q: "@", e: "€", 7: "{", 8: "[", 9: "]", 0: "}", ß: "\\", "+": "~", "<": "|" }, dead: "^´`" },
  us: { name: "English US (QWERTY)", words: "en", rows: ["`1234567890-=", "qwertyuiop[]", "asdfghjkl;'\\", " zxcvbnm,./"], shift: ["~!@#$%^&*()_+", "QWERTYUIOP{}", "ASDFGHJKL:\"|", " ZXCVBNM<>?"], altgr: {}, dead: "" },
  uk: { name: "English UK (QWERTY)", words: "en", rows: ["`1234567890-=", "qwertyuiop[]", "asdfghjkl;'#", "\\zxcvbnm,./"], shift: ["¬!\"£$%^&*()_+", "QWERTYUIOP{}", "ASDFGHJKL:@~", "|ZXCVBNM<>?"], altgr: { 4: "€" }, dead: "" },
  es: { name: "Español (QWERTY)", words: "es", rows: ["º1234567890'¡", "qwertyuiop`+", "asdfghjklñ´ç", "<zxcvbnm,.-"], shift: ["ª!\"·$%&/()=?¿", "QWERTYUIOP^*", "ASDFGHJKLÑ¨Ç", ">ZXCVBNM;:_"],
    altgr: { 1: "|", 2: "@", 3: "#", e: "€", "`": "[", "+": "]", "´": "{", ç: "}" }, dead: "`^´¨" },
};
/** The keys of a layout, row by row: {code, base, shift}. */
export function keyRows(id) {
  const rows = ROWS.map((codes, r) => codes.map((code, i) => ({ code, base: LAYOUTS[id].rows[r][i], shift: LAYOUTS[id].shift[r][i] })).filter((k) => k.base !== " "));
  if (id === "us") rows[1].push(rows[2].pop()); // there the backslash is one row higher
  return rows;
}

const MARKS = { "\u0301": "´", "\u0300": "`", "\u0302": "^", "\u0308": "¨" };
const tables = new Map();
function table(id) {
  if (tables.has(id)) return tables.get(id);
  const { altgr, dead } = LAYOUTS[id], out = new Map([[" ", [{ code: "Space" }]], ["\n", [{ code: "Enter" }]]]), waiting = new Map();
  const put = (ch, stroke) => { if (dead.includes(ch)) waiting.set(ch, stroke); else if (!out.has(ch)) out.set(ch, [stroke]); };
  for (const row of keyRows(id)) for (const { code, base, shift } of row) {
    put(base, { code });
    put(shift, { code, shift: true });
    if (altgr[base]) put(altgr[base], { code, altgr: true });
  }
  tables.set(id, { out, waiting });
  return tables.get(id);
}
/** The presses for one letter, usually one; é can be two: the accent, then e. null if this keyboard cannot write it. */
export function strokes(ch, id) {
  const { out, waiting } = table(id);
  if (out.has(ch)) return out.get(ch);
  const [base, mark, more] = [...ch.normalize("NFD")];
  const first = !more && waiting.get(MARKS[mark]);
  return first && out.has(base) ? [first, ...out.get(base)] : null;
}
/** The fingers of one press. Shift is held by the other hand, AltGr by the right thumb. */
export function fingersFor(stroke) {
  const finger = fingerOf[stroke.code];
  return [finger, ...(stroke.shift ? [finger[0] === "l" ? "rP" : "lP"] : []), ...(stroke.altgr ? ["rT"] : [])];
}
export const shiftKey = (stroke) => (fingerOf[stroke.code][0] === "l" ? "ShiftRight" : "ShiftLeft");

/** Text as this keyboard can write it: plain quotes and dashes, single spaces. dropped: signs that had to go. */
export function prepareText(raw, id) {
  const plain = raw.normalize("NFC").replace(/\r\n?/g, "\n").replace(/[“”„«»]/g, '"').replace(/[‘’‚`´]/g, "'").replace(/[–—−]/g, "-").replace(/…/g, "...").replace(/[^\S\n]+/g, " ").replace(/ ?\n[ \n]*/g, "\n").trim();
  let text = "", dropped = 0;
  for (const ch of plain) {
    const simple = ch.normalize("NFD")[0];
    if (strokes(ch, id)) text += ch;
    else if (simple !== ch && strokes(simple, id)) text += simple;
    else dropped += 1;
  }
  return { text: text.replace(/ {2,}/g, " ").replace(/ ?\n[ \n]*/g, "\n").trim(), dropped };
}
/** Cut at spaces into pieces that fit on the screen: [[from, to], …] */
export function pieces(text, max = 210) {
  const out = [];
  for (let from = 0; from < text.length;) {
    let to = Math.min(text.length, from + max);
    if (to < text.length) {
      const cut = Math.max(text.lastIndexOf(" ", to - 1), text.lastIndexOf("\n", to - 1)) + 1;
      if (cut > from) to = cut;
    }
    out.push([from, to]);
    from = to;
  }
  return out;
}

// ---- What to type ----

export const WORDS = {
  de: `das als all da ja las falls lass fass saal ist sie die der und in zu den mit von auf für nicht ein eine auch es an werden aus er hat dass nach wird bei noch wie einem über einen so zum war haben nur oder aber vor zur bis mehr durch man sein wurde sei hatte kann gegen vom können schon wenn habe seine ihre dann unter wir soll ich eines jahr zwei jahre diese dieser wieder keine uhr seiner worden will zwischen immer was sagte gibt alle diesem seit muss doch jetzt drei neue damit bereits da ab ihr ohne sondern selbst erste nun etwa heute weil leben zeit tag haus frage hand weg stadt wasser buch lernen schule arbeit freund garten fenster straße lesen schreiben finden gehen kommen bleiben fragen helfen spielen sprechen verstehen wissen denken glauben schnell langsam klein groß gut schön früh spät warm kalt neu alt ruhig wichtig einfach möglich morgen abend woche monat sommer winter regen sonne brot apfel milch käse kaffee tisch stuhl tür küche zimmer wort satz seite taste finger text zahl fehler übung ziel pause musik klavier quelle quer qualität box text extra typ party jacke jeder jung zug platz ganz kurz herz satz jazz vogel vier voll brief`,
  en: `all as ask add fall sad lad glass a lass flask the of and to in is you that it he was for on are with his they at be this have from or one had by word but not what were we when your can said there use an each which she do how their if will up other about out many then them these so some her would make like him into time has look two more write go see number no way could people my than first water been call who oil its now find long down day did get come made may part over new sound take only little work know place year live me back give most very after thing our just name good sentence man think say great where help through much before line right too mean old any same tell boy follow came want show also around form three small set put end does another well large must big even such because turn here why asked went men read need land different home us move try kind hand picture again change off play spell air away animal house point page letter mother answer found study still learn should world quick quiet question box extra next fox exam lazy zero size jazz join major enjoy keyboard finger text`,
  es: `las al ala sal falda salsa añadas de la que el en y a los se del un por con no una su para es lo como más o pero sus le ha me si sin sobre este ya entre cuando todo esta ser son dos también fue había era muy años hasta desde está mi porque qué solo han yo hay vez puede todos así nos ni parte tiene él uno donde bien tiempo mismo ese ahora cada vida otro después te otros aunque esa eso hace otra gobierno tan durante siempre día tanto ella tres sí dijo sido gran país según menos mundo año antes estado quiero hacer casa agua libro ciudad mano camino amigo escuela trabajo ventana jardín calle leer escribir buscar hablar pensar jugar llegar comer beber dormir rápido lento pequeño grande bueno bonito temprano tarde calor frío nuevo viejo fácil importante posible mañana noche semana mes verano invierno lluvia sol pan leche queso café mesa silla puerta cocina palabra frase página tecla dedo texto número error meta pausa música piano niño señor español montaña quince quizá queso examen exacto taxi zapato zona jazz joven viaje kilo`,
};
/** Short texts, written for this app. */
export const STORIES = {
  de: [
    ["Der erste Schritt", "Wer mit zehn Fingern tippt, muss nicht mehr auf die Tasten schauen. Am Anfang geht das langsam, und das ist in Ordnung. Leg die Finger auf die Grundreihe und such mit den Zeigefingern die kleinen Erhebungen auf F und J. Von dort findest du jede andere Taste. Nach ein paar Wochen weiß die Hand den Weg von allein."],
    ["Regen am Fenster", "Am Nachmittag begann es zu regnen. Zuerst fielen nur einzelne Tropfen, dann wurde die ganze Straße grau. Clara stellte ihre Tasse auf den Tisch, zog den Stuhl ans Fenster und schlug ihr Buch auf. Draußen lief ein Hund ohne Eile durch die Pfützen. Er schien der Einzige zu sein, der das Wetter mochte."],
    ["Pausen helfen", "Unser Kopf lernt auch dann, wenn wir gerade nichts tun. Kurze Übungen an vielen Tagen bringen mehr als eine lange am Sonntag. Steh zwischendurch auf, trink ein Glas Wasser und schau in die Ferne. Danach geht vieles leichter, was vorher nicht klappen wollte."],
    ["Der Markt", "Jeden Samstag um 7 Uhr öffnet der Markt am alten Rathaus. Es gibt Käse, frisches Brot, Äpfel und 12 Sorten Honig. \"Probieren Sie ruhig!\", ruft eine Frau mit grüner Schürze. Wer spät kommt, findet oft nur noch Kartoffeln, dafür aber zum halben Preis."],
  ],
  en: [
    ["The first step", "If you type with ten fingers, you no longer have to look at the keys. It feels slow at first, and that is fine. Put your fingers on the home row and feel for the small bumps on F and J. From there you can reach every other key. After a few weeks your hands know the way on their own."],
    ["Rain at the window", "It began to rain in the afternoon. At first there were only a few drops, then the whole street turned grey. Clara put her cup on the table, pulled a chair to the window and opened her book. Outside, a dog walked through the puddles without any hurry. It seemed to be the only one who liked the weather."],
    ["Breaks help", "Your mind keeps learning while you do nothing at all. Short sessions on many days do more than one long session on Sunday. Stand up now and then, drink a glass of water and look into the distance. After that, many things that would not work before are suddenly easy."],
    ["The market", "Every Saturday at 7 the market opens next to the old town hall. There is cheese, fresh bread, apples and 12 kinds of honey. \"Go on, try some!\" calls a woman in a green apron. If you come late, you will often find only potatoes, but at half the price."],
  ],
  es: [
    ["El primer paso", "Quien escribe con diez dedos ya no tiene que mirar las teclas. Al principio va despacio, y no pasa nada. Pon los dedos en la fila central y busca con los índices las pequeñas marcas de la F y la J. Desde allí llegas a todas las demás teclas. Después de unas semanas, las manos conocen el camino."],
    ["Lluvia en la ventana", "Por la tarde empezó a llover. Primero cayeron solo unas gotas, luego toda la calle se volvió gris. Clara dejó su taza en la mesa, acercó una silla a la ventana y abrió su libro. Fuera, un perro caminaba sin prisa entre los charcos. Parecía el único a quien le gustaba el tiempo."],
    ["Las pausas ayudan", "La cabeza también aprende cuando no hacemos nada. Practicar un poco muchos días sirve más que una sesión larga el domingo. Levántate de vez en cuando, bebe un vaso de agua y mira a lo lejos. Después, muchas cosas que antes no salían resultan más fáciles."],
    ["El mercado", "Cada sábado a las 7 abre el mercado junto al viejo ayuntamiento. Hay queso, pan fresco, manzanas y 12 tipos de miel. \"¡Pruebe sin miedo!\", dice una mujer con delantal verde. Quien llega tarde solo encuentra patatas, pero a mitad de precio."],
  ],
};

const STEPS = ["KeyF KeyJ", "KeyD KeyK", "KeyS KeyL", "KeyA Semicolon", "KeyG KeyH", "KeyE KeyI", "KeyR KeyU", "KeyT KeyY", "KeyW KeyO", "KeyQ KeyP", "KeyV KeyM", "KeyB KeyN", "KeyC Comma", "KeyX Period", "KeyZ Slash"];
const EXTRA = { de: "üäß", us: "'", uk: "'", es: "áéíóú" };
/** The course for a keyboard: [{id, chars, kind}], one or two new keys at a time. */
export function lessons(id) {
  const base = new Map(keyRows(id).flat().map((k) => [k.code, k.base]));
  return [...STEPS.map((codes) => ({ id: codes.replaceAll(" ", "+"), chars: codes.split(" ").map((c) => base.get(c)), kind: "keys" })),
    { id: "extra", chars: [...EXTRA[id]], kind: "keys" }, { id: "shift", chars: ["A", "Z"], kind: "shift" },
    { id: "digits1", chars: [..."12345"], kind: "digits" }, { id: "digits2", chars: [..."67890"], kind: "digits" }, { id: "signs", chars: [...(id === "es" ? "¿?¡!:;\"()" : "?!:;\"()")], kind: "signs" }];
}
const pick = (list, random) => list[Math.floor(random() * list.length)];
export const words = (id) => [...new Set(WORDS[LAYOUTS[id].words].split(/\s+/))].filter((w) => [...w].every((ch) => strokes(ch, id)));
function fill(length, next) {
  const out = [];
  for (let size = 0; size < length;) { let word = next(); if (word === out.at(-1)) word = next(); out.push(word); size += word.length + 1; }
  return out.join(" ");
}
/** Practice for some keys: patterns with them, and words that use them and only letters already known. */
function drill(chars, known, id, length, random) {
  const able = new Set([...known, ...chars]), fits = words(id).filter((w) => [...w].every((ch) => able.has(ch)) && chars.some((ch) => w.includes(ch)));
  const others = known.filter((ch) => /\p{L}/u.test(ch));
  const pattern = () => Array.from({ length: 3 + Math.floor(random() * 2) }, () => pick(others.length && random() < 0.4 ? others : chars, random)).join("");
  let n = 0;
  return fill(length, () => (n++ < 6 || !fits.length || random() < (fits.length < 5 ? 0.7 : 0.25) ? pattern() : pick(fits, random)));
}
export function lessonText(id, n, random = Math.random, length = 150) {
  const all = lessons(id), { chars, kind } = all[n], known = all.slice(0, n).filter((l) => l.kind === "keys").flatMap((l) => l.chars), list = words(id);
  if (kind === "keys") return drill(chars, known, id, length, random);
  if (kind === "shift") return fill(length, () => { const w = pick(list, random); return random() < 0.75 ? w[0].toUpperCase() + w.slice(1) : w; });
  if (kind === "digits") return fill(length, () => (random() < 0.75 ? Array.from({ length: 1 + Math.floor(random() * 4) }, () => pick(chars, random)).join("") : pick(list, random)));
  const around = id === "es" ? ["¿_?", "¡_!", "_:", "_;", "\"_\"", "(_)"] : ["_?", "_!", "_:", "_;", "\"_\"", "(_)"];
  return fill(length, () => pick(around, random).replace("_", pick(list, random)));
}
export const wordsText = (id, random = Math.random, length = 260) => { const list = words(id); return fill(length, () => pick(list, random)); };
/** The keys with the most mistakes, worst first. counts: letter -> [right, wrong] */
export const weakKeys = (counts, id, max = 5) => Object.entries(counts || {}).filter(([ch, c]) => ch.trim() && Array.isArray(c) && c[0] + c[1] >= 8 && c[1] / (c[0] + c[1]) > 0.03 && strokes(ch, id))
  .sort(([, a], [, b]) => b[1] / (b[0] + b[1]) - a[1] / (a[0] + a[1])).slice(0, max).map(([ch]) => ch);
export const weakText = (weak, id, random = Math.random) => drill(weak, [...new Set(words(id).join(""))], id, 200, random);

// ---- Vocabulary: type sentences about the words, then the words from memory ----

const SPELL = { ß: "ss", æ: "ae", œ: "oe", ø: "o", ł: "l", đ: "d", ı: "i", þ: "th", ð: "d" };
/**
 * A word the way this keyboard can type it: {type: "xiexie", show: ["x", "i", "è", …]}. show has one entry per key.
 * accents: "type" them where the keyboard can, only "show" them, or "none" at all. Letters with a key of their own, like
 * ñ in Spain, always stay. pinyin: v stands for ü if there is no such key. null if a letter cannot be typed at all.
 */
export function typable(raw, id, accents = "type", pinyin = false) {
  const out = { type: "", show: [] };
  const put = (type, show) => [...type].forEach((ch, i) => { out.type += ch; out.show.push(i ? "" : show); });
  for (const seen of raw.normalize("NFC").replace(/\s+/g, " ").trim()) {
    const quote = { "’": "'", "‘": "'", "“": '"', "”": '"', "„": '"', "–": "-", "—": "-" }[seen] || seen;
    if (quote === " " && (!out.type || out.type.endsWith(" "))) continue; // a sign before it was left out
    const base = quote.normalize("NFD").replace(/[\u0300-\u036f]/g, ""), umlaut = /u\p{M}*\u0308/u.test(quote.normalize("NFD")) ? "ü" : "";
    const keys = strokes(quote, id), ue = pinyin && umlaut && (strokes("ü", id)?.length === 1 ? "ü" : "v");
    if (ue) put(ue, accents === "none" ? ue : seen);
    else if (keys && (accents === "type" || keys.length === 1)) put(quote, seen);
    else if (/^[a-z]$/i.test(base)) put(base, accents === "none" ? base : seen);
    else if (SPELL[quote.toLowerCase()]) { const s = SPELL[quote.toLowerCase()]; put(quote === quote.toLowerCase() ? s : s[0].toUpperCase() + s.slice(1), seen); }
    else if (/\p{L}|\p{N}/u.test(quote)) return null;
  }
  if (out.type.endsWith(" ")) { out.type = out.type.slice(0, -1); out.show.pop(); }
  return out.type ? out : null;
}
const firstOf = (text) => text.replace(/\([^)]*\)/g, " ").split(/[,;/、]/).map((x) => x.replace(/\s+/g, " ").trim()).find(Boolean) || text.replace(/[()]/g, "").trim();
const PERSON = /^(the |der |die |das |el |la )?(ich|i|yo|mama|papa|mutter|vater|eltern|oma|opa|großmutter|großvater|bruder|schwester|.*(bruder|schwester)|sohn|tochter|kind|onkel|tante|freund|freundin|lehrer|lehrerin|arzt|ärztin|frau|mann|chef|chefin|nachbar|kellner|mum|mom|dad|mother|father|grandma|grandpa|grandmother|grandfather|.*(brother|sister)|son|daughter|child|uncle|aunt|friend|teacher|doctor|woman|man|boss|neighbour|neighbor|waiter|mamá|papá|madre|padre|abuela|abuelo|hermano|hermana|hijo|hija|niño|niña|tío|tía|amigo|amiga|profesor|profesora|maestro|maestra|médico|mujer|hombre|jefe|vecino|camarero)$/i;
/** Japanese is typed as Rōmaji. A long vowel is seen with its line and typed as one letter: tōkyō is tokyo, hon'ya is honya. */
function typableKana(card, id) {
  const out = typable(romaji(firstOf(card.reading), card.front).replace(/~/g, ""), id, "show");
  if (!out) return null;
  for (let i = out.type.length - 1; i > 0; i--) if (out.type[i] === "'") { out.type = out.type.slice(0, i) + out.type.slice(i + 1); out.show[i - 1] += out.show.splice(i, 1)[0]; }
  return out;
}
/** What typing needs from a flashcard, or null if this keyboard cannot write it. */
export function vocabItem(card, id, accents = !card.reading) {
  if (!card.reading && allKana(card.front)) card = { ...card, reading: card.front };
  const how = !accents ? "none" : card.reading ? "show" : "type"; // the tones of Pinyin are never typed
  const word = hasKana(card.reading) ? typableKana(card, id) : typable(card.reading ? firstOf(card.reading) : firstOf(card.front), id, how, Boolean(card.reading)), back = firstOf(card.back), mean = typable(back, id);
  if (!word || !mean || word.type.length > 40 || mean.type.length > 60) return null;
  const example = !card.reading && card.example && card.exampleBack && card.example.length + card.exampleBack.length < 110 ? [typable(card.example, id, how), typable(card.exampleBack, id)] : [];
  return { id: card.id, word, mean, example: example[0] && example[1] ? example : null, person: PERSON.test(back) && !/^(ich|i|yo)$/i.test(back) };
}
/** Fisher-Yates. Never the same order as before if there are enough. */
function shuffle(list, random) {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) { const j = Math.floor(random() * (i + 1)); [out[i], out[j]] = [out[j], out[i]]; }
  return out;
}
/**
 * One round. items: what is learned; people: words for persons, who say things.
 * say: sentences with {word} {meaning} {word2} {meaning2} {who} {whom}: {one: […], two: […], said: […]}
 * Gives {text, show, cuts, words: [{from, to, id, blank}]}. show[i] is what stands on the page for text[i].
 */
export function vocabText(items, people, say, id, random = Math.random) {
  const out = { text: "", show: [], cuts: [], words: [] };
  const add = (part, word, blank = false) => {
    const from = out.text.length;
    out.text += part.type;
    out.show.push(...part.show);
    if (word) out.words.push({ from, to: out.text.length, id: word.id, blank });
  };
  const plain = (text) => { const lead = /^\s/.test(text), trail = /\s$/.test(text), t = typable(text, id); if (lead) add({ type: " ", show: [" "] }); if (t) add(t); if (trail && text.trim()) add({ type: " ", show: [" "] }); };
  const cut = (from) => { if (out.text.length > from) out.cuts.push([from, out.text.length]); };
  const sentence = (template, values) => {
    if (out.text && !out.text.endsWith(" ")) add({ type: " ", show: [" "] });
    for (const part of template.split(/(\{\w+\})/).filter(Boolean)) {
      const value = values[part.slice(1, -1)];
      if (!value || part[0] !== "{") plain(part); else add(value.part, value.item);
    }
  };
  const pair = (item, word, meaning) => ({ [word]: { part: item.word, item }, [meaning]: { part: item.mean } });
  let from = 0;
  const rest = shuffle(items, random);
  while (rest.length) {
    const item = rest.shift(), other = people.filter((p) => p.id !== item.id), one = pair(item, "word", "meaning");
    if (other.length && !item.person && random() < 0.5) { const who = pick(other, random); sentence(pick(say.said, random), { ...one, ...pair(who, "who", "whom") }); }
    else if (rest.length && random() < 0.5) sentence(pick(say.two, random), { ...one, ...pair(rest.shift(), "word2", "meaning2") });
    else sentence(pick(say.one, random), one);
    if (item.example) { add({ type: " ", show: [" "] }); add(item.example[0], item); add({ type: " = ", show: [" ", "=", " "] }); add(item.example[1]); }
    if (out.text.length - from > 130 && rest.length) { add({ type: " ", show: [" "] }); cut(from); from = out.text.length; }
  }
  add({ type: "\n", show: ["\n"] });
  cut(from);
  from = out.text.length;
  const asked = shuffle(items, random);
  asked.forEach((item, i) => { // from memory, a few at a time
    add(item.mean); add({ type: ": ", show: [":", " "] }); add(item.word, item, true);
    if (i < asked.length - 1) add({ type: "\n", show: ["\n"] });
    if (i % 4 === 3 || i === asked.length - 1) { cut(from); from = out.text.length; }
  });
  return out;
}
/** How a word went when it was typed from memory: "right", "almost" (one slip in a longer word), "wrong", or null if it was not reached. */
export function recalled(run, { from, to }) {
  if (run.far < to) return null;
  let slips = 0;
  for (let i = from; i < to; i++) if (run.missed.has(i)) slips += 1;
  return !slips ? "right" : slips === 1 && to - from >= 4 ? "almost" : "wrong";
}

// ---- Counting ----

const PAUSE = 5000; // longer gaps are breaks and do not make anyone slower
/** One practice. strict: only the right key leads on. Otherwise mistakes stay until Backspace. */
/** quiet: places typed from memory. A slip there is no slip of the finger, so it does not count for the keys and the accuracy. */
export function newRun(text, strict = true, quiet = new Set()) {
  return { text, strict, quiet, pos: 0, far: 0, marks: [], missed: new Set(), keys: {}, ms: 0, last: null };
}
export function typeChar(run, ch, now) {
  if (run.pos >= run.text.length) return null;
  if (run.last !== null) run.ms += Math.min(PAUSE, Math.max(0, now - run.last));
  run.last = now;
  const want = run.text[run.pos], right = ch === want, again = run.missed.has(run.pos), key = want.toLowerCase();
  if (run.pos >= run.far && !again && !run.quiet.has(run.pos)) (run.keys[key] ||= [0, 0])[right ? 0 : 1] += 1; // only the first try counts
  if (!right) run.missed.add(run.pos);
  if (right || !run.strict) {
    run.marks[run.pos] = !right ? "wrong" : again ? "fixed" : "right";
    run.pos += 1;
    run.far = Math.max(run.far, run.pos);
  }
  return right;
}
export function backspace(run) {
  if (run.strict || !run.pos) return;
  run.pos -= 1;
  run.marks[run.pos] = undefined;
}
/** Words per minute (five letters are a word), the share of letters that were right at once, and seconds. */
export function result(run) {
  const missed = [...run.missed].filter((i) => !run.quiet.has(i));
  const reached = Math.max(run.far, missed.length ? Math.max(...missed) + 1 : 0), tried = reached - [...run.quiet].filter((i) => i < reached).length, good = run.marks.filter((m) => m && m !== "wrong").length;
  return { wpm: run.ms < 1000 ? 0 : Math.round(good / 5 / (run.ms / 60000)), accuracy: tried ? Math.floor((1 - missed.length / tried) * 1000) / 10 : 100, seconds: Math.round(run.ms / 1000), chars: run.far };
}
export const GOOD = 95; // percent right at once, from which a lesson counts as learned
/** Add the counts of a run; old ones fade, so a key can recover. */
export function addKeys(counts, keys) {
  const out = { ...counts };
  for (const [ch, [right, wrong]] of Object.entries(keys)) {
    let [a, b] = Array.isArray(out[ch]) ? out[ch] : [0, 0];
    if (a + b > 120) { a /= 2; b /= 2; }
    out[ch] = [Math.round(a) + right, Math.round(b) + wrong];
  }
  return out;
}
/** The keyboard someone has, from what the browser says about three telling keys. */
export function guessLayout(map, language) {
  const get = (code) => map?.get(code);
  if (get("KeyY") === "z") return "de";
  if (get("Semicolon") === "ñ") return "es";
  if (map?.size) return get("Backslash") === "#" ? "uk" : "us";
  return { de: "de", es: "es" }[language] || "us";
}
