# Bilder für das japanische Spiel

Noch gibt es keines dieser Bilder. Solange etwas fehlt, zeichnet die App einen einfachen Ersatz. Die Texte sind zum Einfügen in Picsart oder Gemini gedacht.

## So geht es

1. **Stil:** Der Absatz unten kommt bei jedem Bild an den Anfang, danach der Text für das Bild. Am besten zusätzlich `web/spiel-1-karte.webp` (Karten, Szenen) oder `web/spiel-ray.webp` (Figuren) als Stilvorlage anhängen.
2. **Reihenfolge:** Erst die Karte, dann die drei Szenen, dann das Grundbild der Figur, zuletzt die Posen. Für jede Pose das fertige Grundbild als Vorlage anhängen.
3. **Größe:** Karten und Szenen 16:9, gespeichert mit 1920 × 1080. Figuren hochkant 3:4, freigestellt mit durchsichtigem Hintergrund, 1200 Pixel hoch. Alles als WebP in `web/`.
4. **Eintragen** in `web/spiel-japanisch.json`:
   - Karte und Szenen bei `bilder` der Welt: `"karte"`, `"treffen"`, `"reden"`, `"date"`
   - Grundbild bei `bilder`: `"figur"`
   - Posen bei `figur` unter `posen`: `["lachen", "scheu"]`
5. **Karte prüfen:** Der Weg liegt als Liste `weg` in derselben Datei, gerechnet auf 2000 × 1125. Kein Bildprogramm trifft ihn genau. Passt das Bild, werden die Punkte danach verschoben. Die Reihenfolge der Orte muss stimmen.

Worauf es bei den Figuren ankommt: Der ganze Kopf ist zu sehen, mit etwas Luft darüber. Alle drei sind erwachsen, das steht in jedem Text und soll drinbleiben. Keine Schrift im Bild, keine Brille.

## Stil für alle Bilder

```text
Style: high-quality hand-painted Japanese anime background and character art for a visual novel, clean dark ink outlines, soft two-tone cel shading with painterly texture, rich but natural colours, warm glowing light sources against cooler shadows, finely detailed buildings and plants, cosy and romantic mood. No text, no letters, no logos, no watermark, no frame.
```

## Welt 1: Bahnhof am Meer, mit Nagi (凪)

Frühsommer, früher Nachmittag. Das Date ist am nächsten Abend bei Sonnenuntergang.

### Karte: `spiel-ja1-karte.webp`

Der Weg: Vorn links Haltestelle, dann Hafenmauer, Boote, Netze, in der Bildmitte der Automat, zurück nach links über die Katzentreppe in die Hortensiengasse, wieder nach rechts über den Bahnübergang zum Bahnhof, Café, Bahnsteig, Bank ganz rechts.

```text
Game map, wide 16:9 landscape, high three-quarter bird's-eye view over a small Japanese seaside bay in early summer, early afternoon, clear blue sky with a few white clouds, sparkling turquoise sea in the upper right and along the right edge, green wooded hills in the upper left. One continuous, clearly visible light-coloured path, about the width of a small lane, leads from the near foreground to a little railway station in the distance. The path starts at the bottom left at a small bus shelter on a coast road, runs right along a low stone harbour wall, passes colourful wooden fishing boats pulled up on a slipway at the bottom, about one third from the left, then fishing nets hung up to dry on poles just left of the bottom centre. There it turns up to a single drinks vending machine beside a wall in the exact centre of the picture, a bit below the middle. From the machine it bends back to the left up a wide flight of old stone steps where three cats are sleeping, goes on to a narrow lane between wooden houses lined with blue and violet hydrangeas in the left third at mid-height, then turns right again and crosses a small railway level crossing with raised barriers just left of the centre, above the middle. Behind the crossing it reaches the forecourt of a small old wooden station with a tiled roof, slightly right of the centre. The right part of the station is a little café with wide open doors onto the platform. From there the platform itself, built directly above the sea on stone pillars, continues to the right and ends in the upper right with one single wooden bench facing the open water. Everything along the path stays unobstructed, no roof or tree covers it. No people, no train, no level markers, no icons, no arrows.
```

Wo die Orte im Bild liegen, in Prozent von links und von oben:

| Level | Ort | links | oben |
|--:|---|--:|--:|
| 1 | Haltestelle an der Küstenstraße | 12 | 92 |
| 2 | Hafenmauer | 24 | 85 |
| 3 | Bei den Fischerbooten | 35 | 89 |
| 4 | Trocknende Netze | 45 | 83 |
| 5 | Getränkeautomat | 51 | 71 |
| 6 | Treppe der Katzen | 43 | 63 |
| 7 | Gasse mit Hortensien | 34 | 54 |
| 8 | Bahnübergang | 42 | 45 |
| 9 | Vor dem Bahnhof | 53 | 44 |
| 10 | Café im Bahnhof | 64 | 40 |
| 11 | Bank am Ende des Bahnsteigs | 78 | 38 |

### Szene Vor dem Bahnhof: `spiel-ja1-treffen.webp`

```text
Visual novel background, wide 16:9. The forecourt of a small old wooden Japanese seaside railway station in early summer, early afternoon, seen at eye level. Tiled roof, a round clock without numbers above the entrance, a wooden shelf outside filled with lost things: many umbrellas, one straw hat, one single shoe, a teapot, each with a blank paper tag. Blue hydrangeas in pots, a sleeping cat on the step, blue sea and bright sky behind the platform. The middle of the picture is calm and empty from top to bottom, because a character will be placed there later; furniture and details stay at the sides. No people. All signs and labels are blank.
```

### Szene Café im Bahnhof: `spiel-ja1-reden.webp`

```text
Visual novel background, wide 16:9. Inside a tiny cosy kissaten café in an old Japanese station building, early afternoon, seen at eye level. Dark wooden counter with a siphon coffee maker and a hand grinder, a shelf of worn paperback crime novels with blank spines, green velvet chairs, a glass of lemonade on a table, a large open window looking out on the platform and the sparkling blue sea, a white curtain moving in the wind, an umbrella stand that is far too full. The middle of the picture is calm and empty from top to bottom, because a character will be placed there later; furniture and details stay at the sides. No people. All signs and labels are blank.
```

### Szene Bank am Ende des Bahnsteigs: `spiel-ja1-date.webp`

```text
Visual novel background, wide 16:9. The end of a small railway platform built directly above the calm sea, at sunset, seen at eye level. One simple wooden bench at the side, on it two cups of coffee and a small folded blanket, a warm platform lamp just switched on, empty rails leading to the horizon, golden and pink sky reflected in still water, first star. The middle of the picture is calm and empty from top to bottom, because a character will be placed there later; furniture and details stay at the sides. No people. All signs and labels are blank.
```

### Grundbild: `spiel-nagi.webp`

```text
Character art for a dating-sim, one adult Japanese woman, 25 years old, clearly an adult with mature facial features and an adult figure. She runs a café in a seaside railway station. Archetype: prickly outside, soft inside. Long deep ocean-blue hair in a high, slightly windblown ponytail with loose strands at the temples, sharp turquoise eyes, fine dark eyebrows, small silver wave-shaped earrings, no glasses. She wears a fitted navy-and-white striped boat-neck top with rolled-up sleeves, a dark brown leather barista apron with a small brass train pin, and high-waisted dark blue trousers. One hand on her hip, the other holding a blank paper tag, chin slightly raised, a sceptical look with the hint of a smile and a light blush. Portrait format 3:4, front view, visible from the hips up, the whole head with all hair completely inside the picture with free space above it, both arms and hands completely visible, correct hands with five fingers. Tasteful, fully dressed, nothing sexualised, no school uniform. Plain flat light-green background without shadow, for cutting out.
```

### Posen

Grundbild als Vorlage anhängen, je Text ein Bild.

**`spiel-nagi-gruss.webp`**

```text
Edit the attached picture. Keep exactly the same adult woman, 25 years old: same face, hair, clothes, colours, line style, size and position in the picture. Change only her pose and expression: she raises one hand in a short, casual greeting, looking a little to the side as if she had not been waiting at all. Objects from the attached picture that do not fit this pose are gone. The whole head stays inside the picture, same framing from the hips up, tasteful, correct hands, same plain flat light-green background, no text.
```

**`spiel-nagi-reden.webp`**

```text
Edit the attached picture. Keep exactly the same adult woman, 25 years old: same face, hair, clothes, colours, line style, size and position in the picture. Change only her pose and expression: she is talking, mouth slightly open, one hand open in an explaining gesture, relaxed shoulders. Objects from the attached picture that do not fit this pose are gone. The whole head stays inside the picture, same framing from the hips up, tasteful, correct hands, same plain flat light-green background, no text.
```

**`spiel-nagi-lachen.webp`**

```text
Edit the attached picture. Keep exactly the same adult woman, 25 years old: same face, hair, clothes, colours, line style, size and position in the picture. Change only her pose and expression: she laughs out loud, caught off guard, eyes closed, one hand in front of her stomach. Objects from the attached picture that do not fit this pose are gone. The whole head stays inside the picture, same framing from the hips up, tasteful, correct hands, same plain flat light-green background, no text.
```

**`spiel-nagi-scheu.webp`**

```text
Edit the attached picture. Keep exactly the same adult woman, 25 years old: same face, hair, clothes, colours, line style, size and position in the picture. Change only her pose and expression: she blushes strongly and looks away to the side, one hand playing with the end of her ponytail. Objects from the attached picture that do not fit this pose are gone. The whole head stays inside the picture, same framing from the hips up, tasteful, correct hands, same plain flat light-green background, no text.
```

**`spiel-nagi-denken.webp`**

```text
Edit the attached picture. Keep exactly the same adult woman, 25 years old: same face, hair, clothes, colours, line style, size and position in the picture. Change only her pose and expression: she looks up to the side, one finger at her chin, thoughtful and slightly suspicious. Objects from the attached picture that do not fit this pose are gone. The whole head stays inside the picture, same framing from the hips up, tasteful, correct hands, same plain flat light-green background, no text.
```

**`spiel-nagi-verwirrt.webp`**

```text
Edit the attached picture. Keep exactly the same adult woman, 25 years old: same face, hair, clothes, colours, line style, size and position in the picture. Change only her pose and expression: she tilts her head with one raised eyebrow, puzzled, small open mouth. Objects from the attached picture that do not fit this pose are gone. The whole head stays inside the picture, same framing from the hips up, tasteful, correct hands, same plain flat light-green background, no text.
```

**`spiel-nagi-liebe.webp`**

```text
Edit the attached picture. Keep exactly the same adult woman, 25 years old: same face, hair, clothes, colours, line style, size and position in the picture. Change only her pose and expression: a soft, open, loving smile straight at the viewer, light blush, both hands resting on her heart. Objects from the attached picture that do not fit this pose are gone. The whole head stays inside the picture, same framing from the hips up, tasteful, correct hands, same plain flat light-green background, no text.
```

**`spiel-nagi-schmollen.webp`**

```text
Edit the attached picture. Keep exactly the same adult woman, 25 years old: same face, hair, clothes, colours, line style, size and position in the picture. Change only her pose and expression: she pouts with crossed arms, puffed cheek, blushing, looking away but peeking back at the viewer. Objects from the attached picture that do not fit this pose are gone. The whole head stays inside the picture, same framing from the hips up, tasteful, correct hands, same plain flat light-green background, no text.
```

**`spiel-nagi-kaffee.webp`**

```text
Edit the attached picture. Keep exactly the same adult woman, 25 years old: same face, hair, clothes, colours, line style, size and position in the picture. Change only her pose and expression: she holds out a steaming white coffee cup on a saucer towards the viewer with both hands, proud little smile. Objects from the attached picture that do not fit this pose are gone. The whole head stays inside the picture, same framing from the hips up, tasteful, correct hands, same plain flat light-green background, no text.
```

## Welt 2: Sommerfest, mit Hibiki (響)

Hochsommer, Abenddämmerung mit rosa Himmel. Beim Date ist es dunkel, mit Feuerwerk.

### Karte: `spiel-ja2-karte.webp`

Der Weg: Vorn rechts das Straßentor, dann nach links die vier Stände (Nudeln, Wasserballons, Eis, Masken), links unten die Spielhalle, links der Platz mit der Trommelbühne, dann nach rechts oben am Badehaus vorbei zum Plattenladen und weiter zu den Steinstufen am Fluss.

```text
Game map, wide 16:9 landscape, high three-quarter bird's-eye view over an old Japanese shopping street during a small summer festival, hot dry evening at dusk, pink and violet sky with one huge summer cloud lit from below, first paper lanterns glowing in warm red and cream. Low retro shops from the 1960s with coloured awnings, wooden utility poles with small grey loudspeakers. One continuous, clearly visible pale paved street, free of obstacles, leads from the near foreground to a river in the distance. It starts at the bottom right under a wide decorated street gate with blank panels, runs left along the bottom of the picture past four festival stalls in this order: a stall with steaming fried noodles, a stall with colourful water balloons floating in a blue basin, a shaved-ice stall with bright syrup bottles in the bottom centre, a stall with animal masks left of the centre. Then it passes an old video game arcade with an open front and glowing coloured light in the lower left, and bends up to a small square with a wooden drum stage hung with lanterns in the left quarter, a little below mid-height. From there it turns to the right, passes a traditional public bathhouse with a tall chimney in the left third just above the middle, and reaches a corner record shop with wide open shutters just left of the centre, crates of records in front. The open side entrance of the same shop lies on the way a little further to the right, at the centre, with a table with a microphone inside. Behind the shop the street goes on up to the right and ends at broad stone steps leading down to a calm river, right of the centre in the upper third. Beyond the river dark hills and open sky for fireworks, but no fireworks yet. The stalls stand beside the street and never cover it. No people, no level markers, no icons, no arrows, all signs and banners blank.
```

Wo die Orte im Bild liegen, in Prozent von links und von oben:

| Level | Ort | links | oben |
|--:|---|--:|--:|
| 1 | Unter dem Straßentor | 88 | 92 |
| 2 | Stand mit den Bratnudeln | 78 | 86 |
| 3 | Stand mit den Wasserballons | 67 | 88 |
| 4 | Stand mit dem Schabeeis | 56 | 83 |
| 5 | Stand mit den Masken | 46 | 86 |
| 6 | Alte Spielhalle | 36 | 80 |
| 7 | Platz mit der Trommelbühne | 28 | 69 |
| 8 | Am Badehaus | 36 | 60 |
| 9 | Vor dem Plattenladen | 45 | 53 |
| 10 | Im Plattenladen | 54 | 46 |
| 11 | Steinstufen am Fluss | 64 | 33 |

### Szene Vor dem Plattenladen: `spiel-ja2-treffen.webp`

```text
Visual novel background, wide 16:9. In front of a small retro record shop on the corner of an old Japanese shopping street, summer festival at dusk, pink and violet sky, seen at eye level. Wide open shutters, wooden crates full of records with abstract covers without text, a loudspeaker on a utility pole, red and cream paper lanterns, wind chimes, a folding chair with a paper fan, warm light from inside. The middle of the picture is calm and empty from top to bottom, because a character will be placed there later; furniture and details stay at the sides. No people. All signs and labels are blank.
```

### Szene Im Plattenladen: `spiel-ja2-reden.webp`

```text
Visual novel background, wide 16:9. Inside a cosy retro record shop during a summer festival evening, seen at eye level. Shelves full of vinyl records with abstract covers without text, two turntables, a small broadcasting desk with a vintage microphone, headphones and a glowing lamp, an electric fan, a bowl of blue shaved ice on the desk, open door with festival lanterns and pink evening sky outside. The middle of the picture is calm and empty from top to bottom, because a character will be placed there later; furniture and details stay at the sides. No people. All signs and labels are blank.
```

### Szene Steinstufen am Fluss: `spiel-ja2-date.webp`

```text
Visual novel background, wide 16:9. Broad stone steps leading down to a calm river at night in high summer, seen at eye level. Large colourful fireworks in the dark blue sky, reflected in the water, a few paper lanterns along the steps, a picnic cloth with two bowls of shaved ice and a small portable record player at the side, fireflies in the grass, distant festival lights. The middle of the picture is calm and empty from top to bottom, because a character will be placed there later; furniture and details stay at the sides. No people. All signs and labels are blank.
```

### Grundbild: `spiel-hibiki.webp`

```text
Character art for a dating-sim, one adult Japanese woman, 23 years old, clearly an adult with mature facial features and an adult figure. She sells records and is the announcer of a shopping-street festival. Archetype: energetic whirlwind with secret stage fright. Shoulder-length wavy honey-blonde hair with a few turquoise strands, a loose half-up bun held by a red hairpin, bright amber-brown eyes, big coral headphones around her neck, no glasses. She wears an open indigo festival happi jacket with a white abstract wave pattern and no writing, sleeves pushed up, over a plain cream tank top, high-waisted wide coral trousers and a woven belt. One hand holds a vintage silver microphone, the other points cheerfully upwards, big open smile. Portrait format 3:4, front view, visible from the hips up, the whole head with all hair completely inside the picture with free space above it, both arms and hands completely visible, correct hands with five fingers. Tasteful, fully dressed, nothing sexualised, no school uniform. Plain flat light-green background without shadow, for cutting out.
```

### Posen

Grundbild als Vorlage anhängen, je Text ein Bild.

**`spiel-hibiki-gruss.webp`**

```text
Edit the attached picture. Keep exactly the same adult woman, 23 years old: same face, hair, clothes, colours, line style, size and position in the picture. Change only her pose and expression: she lifts both hands in an enthusiastic but slightly nervous greeting, wide smile, shoulders pulled up. Objects from the attached picture that do not fit this pose are gone. The whole head stays inside the picture, same framing from the hips up, tasteful, correct hands, same plain flat light-green background, no text.
```

**`spiel-hibiki-reden.webp`**

```text
Edit the attached picture. Keep exactly the same adult woman, 23 years old: same face, hair, clothes, colours, line style, size and position in the picture. Change only her pose and expression: she is talking fast and happily, leaning forward a little, one hand drawing a big gesture in the air. Objects from the attached picture that do not fit this pose are gone. The whole head stays inside the picture, same framing from the hips up, tasteful, correct hands, same plain flat light-green background, no text.
```

**`spiel-hibiki-lachen.webp`**

```text
Edit the attached picture. Keep exactly the same adult woman, 23 years old: same face, hair, clothes, colours, line style, size and position in the picture. Change only her pose and expression: she laughs heartily with closed eyes, head thrown back a little, one hand on her headphones. Objects from the attached picture that do not fit this pose are gone. The whole head stays inside the picture, same framing from the hips up, tasteful, correct hands, same plain flat light-green background, no text.
```

**`spiel-hibiki-scheu.webp`**

```text
Edit the attached picture. Keep exactly the same adult woman, 23 years old: same face, hair, clothes, colours, line style, size and position in the picture. Change only her pose and expression: she blushes strongly, looks down with a shy smile and hides her mouth behind the sleeve of her jacket. Objects from the attached picture that do not fit this pose are gone. The whole head stays inside the picture, same framing from the hips up, tasteful, correct hands, same plain flat light-green background, no text.
```

**`spiel-hibiki-denken.webp`**

```text
Edit the attached picture. Keep exactly the same adult woman, 23 years old: same face, hair, clothes, colours, line style, size and position in the picture. Change only her pose and expression: she presses one side of the headphones to her ear and looks upwards, thinking hard, lips pursed. Objects from the attached picture that do not fit this pose are gone. The whole head stays inside the picture, same framing from the hips up, tasteful, correct hands, same plain flat light-green background, no text.
```

**`spiel-hibiki-verwirrt.webp`**

```text
Edit the attached picture. Keep exactly the same adult woman, 23 years old: same face, hair, clothes, colours, line style, size and position in the picture. Change only her pose and expression: wide eyes, head tilted, one hand behind her ear as if she had not heard correctly. Objects from the attached picture that do not fit this pose are gone. The whole head stays inside the picture, same framing from the hips up, tasteful, correct hands, same plain flat light-green background, no text.
```

**`spiel-hibiki-liebe.webp`**

```text
Edit the attached picture. Keep exactly the same adult woman, 23 years old: same face, hair, clothes, colours, line style, size and position in the picture. Change only her pose and expression: a quiet, tender smile straight at the viewer, light blush, the headphones held against her chest with both hands. Objects from the attached picture that do not fit this pose are gone. The whole head stays inside the picture, same framing from the hips up, tasteful, correct hands, same plain flat light-green background, no text.
```

**`spiel-hibiki-mikro.webp`**

```text
Edit the attached picture. Keep exactly the same adult woman, 23 years old: same face, hair, clothes, colours, line style, size and position in the picture. Change only her pose and expression: she speaks into the vintage microphone like a professional announcer, confident wink, one finger raised. Objects from the attached picture that do not fit this pose are gone. The whole head stays inside the picture, same framing from the hips up, tasteful, correct hands, same plain flat light-green background, no text.
```

**`spiel-hibiki-verstecken.webp`**

```text
Edit the attached picture. Keep exactly the same adult woman, 23 years old: same face, hair, clothes, colours, line style, size and position in the picture. Change only her pose and expression: she hides the lower half of her face behind a square record sleeve with an abstract pattern, only her blushing cheeks and big eyes are visible above it. Objects from the attached picture that do not fit this pose are gone. The whole head stays inside the picture, same framing from the hips up, tasteful, correct hands, same plain flat light-green background, no text.
```

## Welt 3: Gasthaus im Schnee, mit Akane (茜)

Früher Winter, Nachmittag nach dem ersten Schnee. Das Date ist am Abend desselben Tages.

### Karte: `spiel-ja3-karte.webp`

Der Weg: Vorn in der Mitte die Haltestelle, nach links am Feldzaun und über die Holzbrücke zur Mühle und zum Kakibaum ganz links, dann nach rechts am Dorfladen und der Zeder vorbei zum Fußbad, die Laternentreppe hinauf, durchs Tor zum Gasthaus rechts oben.

```text
Game map, wide 16:9 landscape, high three-quarter bird's-eye view over a small Japanese mountain village after the first snow of the year, quiet winter afternoon, pale blue-grey light, light snow still falling, snowy cedar forests and high white mountains in the background, warm orange light in the windows. The snow is thin and fresh, a little grass still shows. One continuous, clearly visible path, cleared of snow and slightly darker than its surroundings, leads from the near foreground to an inn in the distance. It starts at the bottom centre at a small wooden bus shelter, runs left along a wooden fence beside a snow-covered field, crosses a simple wooden bridge over a dark clear stream in the lower left, passes an old water mill with a turning wheel in the left fifth a little below mid-height, and then a bare persimmon tree with bright orange fruit at the left edge. There it turns to the right, passes a small village shop with a smoking stovepipe in the left quarter at mid-height, one huge old cedar in the left third, and an open wooden shelter with a steaming footbath just left of the centre. From the footbath it climbs to the right up long stone steps with glowing snow-covered lanterns on both sides, right of the centre, reaches a simple wooden gate with a roof, and ends in the upper right at a traditional two-storey wooden inn with a wide veranda, a snowy garden with a small pond and steam rising from hot springs. The path stays unobstructed, no roof or branch covers it. A few tiny snowmen stand beside the path. No people, no level markers, no icons, no arrows, all signs blank.
```

Wo die Orte im Bild liegen, in Prozent von links und von oben:

| Level | Ort | links | oben |
|--:|---|--:|--:|
| 1 | Bushaltestelle im Tal | 49 | 92 |
| 2 | Zaun am verschneiten Feld | 39 | 88 |
| 3 | Holzbrücke | 28 | 83 |
| 4 | Wassermühle | 19 | 75 |
| 5 | Unter dem Kakibaum | 17 | 61 |
| 6 | Dorfladen | 26 | 55 |
| 7 | Alte Zeder | 35 | 58 |
| 8 | Fußbad am Weg | 45 | 53 |
| 9 | Treppe mit den Laternen | 54 | 46 |
| 10 | Tor zum Gasthaus | 64 | 41 |
| 11 | Veranda am Garten | 74 | 32 |

### Szene Bushaltestelle im Tal: `spiel-ja3-treffen.webp`

```text
Visual novel background, wide 16:9. A small wooden bus shelter in a snowy Japanese mountain valley, quiet winter afternoon after the first snow, seen at eye level. Pale blue-grey light, a few falling flakes, a bench with a knitted blanket, a small red snowmobile with an empty luggage sledge parked at the side, a snowman with a carrot nose and a blank wooden sign looking down the road, cedars and white mountains behind. The middle of the picture is calm and empty from top to bottom, because a character will be placed there later; furniture and details stay at the sides. No people. All signs and labels are blank.
```

### Szene Fußbad am Weg: `spiel-ja3-reden.webp`

```text
Visual novel background, wide 16:9. An open wooden shelter with a steaming hot-spring footbath of dark stone beside a village path in fresh snow, quiet winter afternoon, seen at eye level. Wooden benches around the basin, folded white towels, a basket of mandarins, a small lantern, a snowman without feet next to the basin, snow-covered cedars and the lights of an inn far up the slope. The middle of the picture is calm and empty from top to bottom, because a character will be placed there later; furniture and details stay at the sides. No people. All signs and labels are blank.
```

### Szene Veranda am Garten: `spiel-ja3-date.webp`

```text
Visual novel background, wide 16:9. The wide wooden veranda of a traditional Japanese inn on a winter evening, seen at eye level. Snowy garden with a small dark pond and glowing stone lanterns, soft steam in the background, gently falling snow, a low table with a teapot, two cups and a bowl of mandarins, a warm kotatsu blanket and cushions, open sliding doors with golden light behind them, a small snowman with a bow tie at the edge of the garden. The middle of the picture is calm and empty from top to bottom, because a character will be placed there later; furniture and details stay at the sides. No people. All signs and labels are blank.
```

### Grundbild: `spiel-akane.webp`

```text
Character art for a dating-sim, one adult Japanese woman, 28 years old, clearly an adult with mature, elegant facial features and an adult figure. She runs a small mountain hot-spring inn and used to be a ski racer. Archetype: graceful, unshakeable and dryly funny. Long chestnut-brown hair in a loose low side bun with soft strands, a simple dark-red lacquer hairpin, calm garnet-red eyes with long lashes, a small beauty mark under the left eye, athletic upright posture, no glasses. She wears a fitted cream turtleneck sweater under an open dark-red quilted hanten jacket with a subtle snowflake pattern, and slim dark-grey trousers. No kimono, no traditional make-up. One hand holds a small suitcase effortlessly, the other rests on her hip, a calm, knowing smile. Portrait format 3:4, front view, visible from the hips up, the whole head with all hair completely inside the picture with free space above it, both arms and hands completely visible, correct hands with five fingers. Tasteful, fully dressed, nothing sexualised, no school uniform. Plain flat light-green background without shadow, for cutting out.
```

### Posen

Grundbild als Vorlage anhängen, je Text ein Bild.

**`spiel-akane-gruss.webp`**

```text
Edit the attached picture. Keep exactly the same adult woman, 28 years old: same face, hair, clothes, colours, line style, size and position in the picture. Change only her pose and expression: she puts the suitcase down and greets with a slight, graceful nod, one hand on her chest, warm calm smile. Objects from the attached picture that do not fit this pose are gone. The whole head stays inside the picture, same framing from the hips up, tasteful, correct hands, same plain flat light-green background, no text.
```

**`spiel-akane-reden.webp`**

```text
Edit the attached picture. Keep exactly the same adult woman, 28 years old: same face, hair, clothes, colours, line style, size and position in the picture. Change only her pose and expression: she is talking calmly, one hand raised slightly with an open palm, attentive look. Objects from the attached picture that do not fit this pose are gone. The whole head stays inside the picture, same framing from the hips up, tasteful, correct hands, same plain flat light-green background, no text.
```

**`spiel-akane-lachen.webp`**

```text
Edit the attached picture. Keep exactly the same adult woman, 28 years old: same face, hair, clothes, colours, line style, size and position in the picture. Change only her pose and expression: she laughs quietly but heartily, eyes closed, the back of her hand in front of her mouth. Objects from the attached picture that do not fit this pose are gone. The whole head stays inside the picture, same framing from the hips up, tasteful, correct hands, same plain flat light-green background, no text.
```

**`spiel-akane-scheu.webp`**

```text
Edit the attached picture. Keep exactly the same adult woman, 28 years old: same face, hair, clothes, colours, line style, size and position in the picture. Change only her pose and expression: a rare moment: she blushes, looks down to the side and tucks a strand of hair behind her ear. Objects from the attached picture that do not fit this pose are gone. The whole head stays inside the picture, same framing from the hips up, tasteful, correct hands, same plain flat light-green background, no text.
```

**`spiel-akane-denken.webp`**

```text
Edit the attached picture. Keep exactly the same adult woman, 28 years old: same face, hair, clothes, colours, line style, size and position in the picture. Change only her pose and expression: arms loosely folded, one finger on her cheek, looking to the side with dry amusement. Objects from the attached picture that do not fit this pose are gone. The whole head stays inside the picture, same framing from the hips up, tasteful, correct hands, same plain flat light-green background, no text.
```

**`spiel-akane-verwirrt.webp`**

```text
Edit the attached picture. Keep exactly the same adult woman, 28 years old: same face, hair, clothes, colours, line style, size and position in the picture. Change only her pose and expression: she blinks in surprise, head slightly tilted, one eyebrow raised, still composed. Objects from the attached picture that do not fit this pose are gone. The whole head stays inside the picture, same framing from the hips up, tasteful, correct hands, same plain flat light-green background, no text.
```

**`spiel-akane-liebe.webp`**

```text
Edit the attached picture. Keep exactly the same adult woman, 28 years old: same face, hair, clothes, colours, line style, size and position in the picture. Change only her pose and expression: a deep, warm, loving smile straight at the viewer, light blush, one hand held out towards the viewer. Objects from the attached picture that do not fit this pose are gone. The whole head stays inside the picture, same framing from the hips up, tasteful, correct hands, same plain flat light-green background, no text.
```

**`spiel-akane-tee.webp`**

```text
Edit the attached picture. Keep exactly the same adult woman, 28 years old: same face, hair, clothes, colours, line style, size and position in the picture. Change only her pose and expression: she holds a steaming ceramic tea cup in both hands close to her face, content smile. Objects from the attached picture that do not fit this pose are gone. The whole head stays inside the picture, same framing from the hips up, tasteful, correct hands, same plain flat light-green background, no text.
```

**`spiel-akane-muede.webp`**

```text
Edit the attached picture. Keep exactly the same adult woman, 28 years old: same face, hair, clothes, colours, line style, size and position in the picture. Change only her pose and expression: she is falling asleep on her feet, eyes almost closed, blissful smile, cheek leaning on her hand, wrapped in her jacket. Objects from the attached picture that do not fit this pose are gone. The whole head stays inside the picture, same framing from the hips up, tasteful, correct hands, same plain flat light-green background, no text.
```
