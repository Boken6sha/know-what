// Stand-ins for pictures that are not painted yet: a quiet landscape in the colours of the world and a silhouette.
const made = new Map();
const once = (key, draw) => { if (!made.has(key)) made.set(key, `data:image/svg+xml,${encodeURIComponent(draw())}`); return made.get(key); };
const dice = (text) => { let s = 7; for (const c of text) s = (s * 31 + c.charCodeAt(0)) % 2147483647; return () => { s = (s * 16807) % 2147483647; return s / 2147483647; }; };
/** Mix two #rrggbb colours; t = 0 is the first. */
export const mix = (a, b, t) => `#${[1, 3, 5].map((i) => Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - t) + parseInt(b.slice(i, i + 2), 16) * t).toString(16).padStart(2, "0")).join("")}`;

/** A soft range of hills from the left to the right edge, filled down to the bottom. */
function range(random, y, high, steps, fill) {
  const at = Array.from({ length: steps + 1 }, (_, i) => [(i / steps) * 2000, y - random() * high]);
  let d = `M0 1125V${at[0][1].toFixed()}`;
  for (let i = 1; i < at.length; i++) { const mid = (at[i - 1][0] + at[i][0]) / 2; d += `C${mid.toFixed()} ${at[i - 1][1].toFixed()} ${mid.toFixed()} ${at[i][1].toFixed()} ${at[i][0].toFixed()} ${at[i][1].toFixed()}`; }
  return `<path d="${d}V1125z" fill="${fill}"/>`;
}
function peaks(random, y, high, steps, fill, snow) {
  let d = `M0 1125V${y}`, caps = "";
  for (let i = 0; i < steps; i++) {
    const x = ((i + .5) / steps) * 2000 + (random() - .5) * 90, top = y - high * (.55 + random() * .45), half = 1000 / steps;
    d += `L${x.toFixed()} ${top.toFixed()}L${(x + half).toFixed()} ${(y - high * .2).toFixed()}`;
    if (snow) caps += `<path d="M${x} ${top}l${half * .3} ${high * .2}-${half * .12}-${high * .03}-${half * .14} ${high * .06}-${half * .16}-${high * .06}-${half * .16} ${high * .04}z" fill="${snow}" opacity=".8"/>`;
  }
  return `<path d="${d}V1125z" fill="${fill}"/>${caps}`;
}
function houses(random, y, high, fill, light) {
  let out = "", x = -20;
  while (x < 2000) {
    const wide = 70 + random() * 110, tall = high * (.45 + random() * .55);
    out += `<path d="M${x.toFixed()} 1125V${(y - tall).toFixed()}l${(wide / 2).toFixed()}-${(18 + random() * 30).toFixed()} ${(wide / 2).toFixed()} ${(18 + random() * 10).toFixed()}V1125z" fill="${fill}"/>`;
    for (let n = 0; light && n < 4; n++) if (random() > .45) out += `<rect x="${(x + 14 + (n % 2) * (wide / 2 - 4)).toFixed()}" y="${(y - tall + 34 + Math.floor(n / 2) * 52).toFixed()}" width="16" height="24" rx="3" fill="${light}" opacity=".85"/>`;
    x += wide + 4;
  }
  return out;
}
/** part: karte, treffen, reden or date; each is a little later in the day than the one before. */
export const backdrop = (look, part) => once(`${look.id}-${part}`, () => {
  const [main, dark, light] = look.farbe, random = dice(look.id + part), late = { karte: .1, treffen: .2, reden: .22, date: .6 }[part] || 0, map = part === "karte";
  const night = "#141a38", tone = (t, n = late) => mix(mix(main, t < 0 ? light : dark, Math.abs(t)), night, n * .7), horizon = map ? 330 : 620;
  const sky = `<linearGradient id="s" x2="0" y2="1"><stop stop-color="${mix(mix(main, light, .35), night, late)}"/><stop offset="1" stop-color="${mix(light, main, late * .4)}"/></linearGradient>`;
  const sun = `<circle cx="${1300 + random() * 300}" cy="${horizon * .55}" r="${map ? 60 : 95}" fill="${mix(light, "#ffffff", .5)}" opacity=".9"/><circle cx="1450" cy="${horizon * .55}" r="420" fill="url(#g)"/>`;
  const stars = late > .3 ? Array.from({ length: 60 }, () => `<circle cx="${(random() * 2000).toFixed()}" cy="${(random() * horizon * .7).toFixed()}" r="${(1 + random() * 2.4).toFixed(1)}" fill="#fff" opacity="${(.3 + random() * .6).toFixed(2)}"/>`).join("") : "";
  const far = look.kulisse === "berge" ? peaks(random, horizon + 60, 260, 6, tone(-.3), mix(light, "#ffffff", .6)) : range(random, horizon + 40, 110, 6, tone(-.35));
  const middle = look.kulisse === "stadt" ? houses(random, horizon + 90, map ? 170 : 330, tone(.35), light)
    : look.kulisse === "meer" ? `<path d="M0 ${horizon + 30}h2000V1125H0z" fill="${tone(.05)}"/>${Array.from({ length: 26 }, () => `<path d="M${(random() * 1900).toFixed()} ${(horizon + 50 + random() * 240).toFixed()}q22-9 44 0t44 0" fill="none" stroke="${light}" stroke-width="4" stroke-linecap="round" opacity=".45"/>`).join("")}`
      : range(random, horizon + 130, 130, 5, tone(.2));
  const land = (t) => (look.kulisse === "meer" ? mix(mix(light, main, .28), dark, t) : tone(.25 + t)); // sand, not water, under the way
  const near = map ? range(random, 430, 40, 4, land(0)) + range(random, 660, 100, 4, land(.14)) + range(random, 930, 110, 3, land(.3)) : range(random, 900, 60, 3, tone(.55)) + range(random, 1040, 40, 3, tone(.75));
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 2000 1125" preserveAspectRatio="xMidYMid slice"><defs>${sky}<radialGradient id="g"><stop stop-color="${light}" stop-opacity=".55"/><stop offset="1" stop-color="${light}" stop-opacity="0"/></radialGradient></defs><path fill="url(#s)" d="M0 0h2000v1125H0z"/>${stars}${sun}${far}${middle}${near}</svg>`;
});
/** Head, hair and shoulders in her colour; nobody's face. */
export const silhouette = (look) => once(`${look.id}-figur`, () => {
  const c = look.figur.farbe, hair = mix(c, "#1a1430", .55), skin = mix(c, "#fff1e6", .62), coat = mix(c, "#ffffff", .12);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 800" width="600" height="800"><defs><linearGradient id="c" x2="0" y2="1"><stop stop-color="${coat}"/><stop offset="1" stop-color="${mix(c, "#1a1430", .35)}"/></linearGradient><linearGradient id="h" x1="0" x2="1"><stop stop-color="${mix(hair, c, .35)}"/><stop offset="1" stop-color="${hair}"/></linearGradient></defs>
<path d="M300 92c-92 0-146 66-146 160 0 96-6 178-46 262 54 34 118 46 192 46s138-12 192-46c-40-84-46-166-46-262 0-94-54-160-146-160z" fill="url(#h)"/>
<path d="M258 352h84v92c50 22 118 34 146 84 24 44 36 160 40 272H72c4-112 16-228 40-272 28-50 96-62 146-84z" fill="url(#c)"/>
<path d="M262 340h76v84c0 22-17 44-38 44s-38-22-38-44z" fill="${mix(skin, c, .22)}"/>
<path d="M300 146c-56 0-88 44-88 104 0 72 46 124 88 124s88-52 88-124c0-60-32-104-88-104z" fill="${skin}"/>
<path d="M300 112c-84 0-118 62-112 158 22-22 40-54 48-92 34 34 92 52 158 48 12 14 18 30 20 46 8-96-30-160-114-160z" fill="url(#h)"/>
<path d="M214 452c22 34 52 56 86 56s64-22 86-56l24 10c-24 44-62 72-110 72s-86-28-110-72z" fill="${mix(c, "#ffffff", .5)}"/></svg>`;
});
