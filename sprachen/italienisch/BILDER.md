# Bilder für das italienische Spiel

Noch gibt es keine Bilder, die App zeichnet einen einfachen Ersatz. Hier stehen die Texte zum Einfügen in Picsart oder Gemini. Die Erklärungen sind deutsch, die Prompts englisch.

## So geht es

1. **Reihenfolge je Welt:** erst das Grundbild der Figur, dann die Posen, dann Karte und Szenen.
2. **Jeder Prompt beginnt mit dem gemeinsamen Stil.** Bei Karten und Szenen „Stil für Orte“ davorsetzen, bei Figuren „Stil für Figuren“.
3. **Posen** entstehen aus dem Grundbild: Grundbild als Referenz hochladen, dann „Zusatz für jede Pose“ und den Pose-Prompt einfügen. So bleiben Gesicht, Haare und Kleidung gleich.
4. **Karte:** Der Weg muss zu den Punkten in `web/spiel-italienisch.json` passen (`weg`, gezählt in 2000 × 1125). Die Stellen stehen unten in Prozent von links und von oben. Weicht das fertige Bild ab, werden die Punkte im Spiel verschoben. Das ist leichter, als das Bild neu zu machen.
5. **Szenen** können die fertige Karte als Referenz bekommen, damit Häuser und Farben gleich bleiben.
6. **Ablegen:** als WebP in `web/spiel/`, Karten und Szenen in 1920 × 1080, Figuren freigestellt (durchsichtiger Hintergrund), etwa 1200 Pixel hoch. Dann in `web/spiel-italienisch.json` eintragen: bei `bilder` die Namen `karte`, `treffen`, `reden`, `date` und `figur`, bei `figur.posen` jede fertige Pose.

Vor dem Einbauen prüfen: keine Schrift im Bild, richtige Zahl der Finger, ganzer Kopf im Bild, keine Brille, deutlich erwachsen.

## Gemeinsamer Stil

**Stil für Orte** (Karten und Szenen)

```
Hand-painted anime background art in the style of a high-end visual novel: fine dark ink outlines, soft watercolour-like shading, rich detail in stone, wood and roof tiles, warm glowing light against cooler shadows, gentle atmospheric haze in the distance. 16:9 landscape format. No people, no text, no letters, no numbers, no signs with writing, no logos, no watermark, no frame, no user interface.
```

**Stil für Figuren** (Grundbild und Posen)

```
Polished modern anime character art in the style of a high-end romance visual novel: crisp dark line art, clean cel shading with two tones and soft highlights, expressive detailed eyes, glossy hair. One single adult woman in her mid-twenties with clearly adult face and proportions, stylish and attractive, tasteful, fully dressed. No glasses. Correct hands with five fingers. Upper body from the head down to the upper thighs, facing the viewer, the whole head and all of the hair inside the picture with free space above it. Plain flat pure white background, no shadow on the background, no text, no watermark. Portrait format 3:4.
```

**Zusatz für jede Pose**

```
Use the attached picture as the exact reference. Keep the same adult woman: identical face, age, hairstyle, hair colour, eye colour, outfit, accessories, line art, colours, size in the frame and plain white background. Change only the expression, the arms and the pose as described. The whole head stays inside the picture. No text, no glasses.
```

---

## Welt 1: Nina und die Bootswerkstatt (`it1`)

Sommer. Die Karte zeigt den Morgen, das Date ist am Abend desselben Tages. Man schaut vom obersten Dorfrand hinunter: Der Weg beginnt vorn links oben im Dorf und führt den Hang hinab zum Hafen.

### Karte: `spiel-it1-karte.webp`

| Level | Ort | von links | von oben |
|---|---|---|---|
| 1 | Oberste Gasse | 12 % | 92 % |
| 2 | Zitronentreppe | 20 % | 84 % |
| 3 | Dorfbrunnen | 30 % | 82 % |
| 4 | Unter den Wäscheleinen | 39 % | 77 % |
| 5 | Vor der Bäckerei | 45 % | 68 % |
| 6 | Kleine Kapelle | 40 % | 58 % |
| 7 | Bei den Fischernetzen | 47 % | 51 % |
| 8 | Bootswerkstatt | 56 % | 50 % |
| 9 | Rampe zum Wasser | 66 % | 48 % |
| 10 | Hafenmauer | 74 % | 42 % |
| 11 | Blaues Boot am Steg | 83 % | 36 % |

```
Bird's-eye view from the top of a steep Italian fishing village down to its small harbour, on a clear summer morning. Pastel houses in ochre, coral and cream with terracotta roofs and green shutters, lemon trees in pots, a smooth turquoise sea with a hazy headland on the horizon. One continuous, clearly visible pale stone path, wide enough to walk on and never hidden by roofs, leads from the near foreground to the harbour: it starts in a narrow lane at the bottom left, goes right down a short flight of steps between lemon trees, passes a round stone fountain, runs under washing lines with laundry, bends upwards in the picture past a small bakery with a striped awning just left of the centre, swings back to the left to a tiny white chapel with a bell, then turns right again to the harbour with fishing nets drying on the ground. In the middle of the picture stands an open wooden boat workshop with a wide gate. From there the path continues to the right over a wooden slipway into the water, along a curved harbour wall and out onto a wooden jetty at the upper right, where one small, freshly painted blue wooden boat is moored. Quiet, sunny, inviting.
```

### Szenen

Rechts bleibt Platz für Nina, unten liegt im Spiel das Textfeld.

**`spiel-it1-treffen.webp`** – oberste Gasse, Morgen

```
Eye-level view into the narrow topmost lane of a steep Italian fishing village on a summer morning. Pastel house walls close together on both sides, worn stone paving, lemon trees in pots, fresh scratches on one wall, a very long, light-coloured wooden plank stuck diagonally between the two walls in the background. Between the houses a glimpse of the turquoise sea far below. Low golden morning sun. Calm open space in the right half of the foreground where a character will be added later.
```

**`spiel-it1-reden.webp`** – in der Bootswerkstatt, Mittag

```
Interior of a small wooden boat workshop by the sea on a bright summer midday. A half-finished wooden rowing boat on trestles at the left, curls of wood shavings on the floor, hand tools hung neatly on the wall, tins of blue paint, a workbench with two cups and a paper bag from the bakery. The wide gate at the back is open to the sparkling harbour, sunbeams with floating dust. Calm open floor space in the right half where a character will be added later.
```

**`spiel-it1-date.webp`** – Steg mit dem blauen Boot, Abend. Das Boot bleibt angebunden, das gehört zur Geschichte.

```
End of a wooden jetty in a small Italian harbour just after sunset in summer. A small, freshly painted blue wooden boat is tied firmly to the jetty with two thick ropes, inside it cushions, a folded blanket and a basket with bread. A few warm lanterns on the jetty posts, the lit windows of the steep pastel village rising behind, a pink and deep blue sky, soft reflections on calm water. Calm open space on the jetty in the right half where a character will be added later.
```

### Nina: `spiel-nina.webp` (Grundbild)

```
Nina, an adult Italian woman of 24, boat builder. Sun-tanned skin, freckles across the nose, bright turquoise eyes, honey-blonde hair with sun-bleached tips in a messy high ponytail tied with a turquoise bandana, a few loose strands, a carpenter's pencil behind one ear, tiny curls of wood in her hair. Athletic build, strong shoulders. Fitted white ribbed tank top, navy work overalls with the top part tied around the waist, brown leather tool belt with a small wooden plane, a braided rope bracelet. Confident wide grin, one hand on her hip, the other arm hanging relaxed.
```

### Posen von Nina

| Datei | Prompt |
|---|---|
| `spiel-nina-gruss.webp` | `The adult woman waves with one arm raised high above her shoulder, as if calling across a harbour, big open smile.` |
| `spiel-nina-reden.webp` | `The adult woman talks and points over her shoulder with her thumb, one eyebrow raised, lively friendly expression.` |
| `spiel-nina-lachen.webp` | `The adult woman laughs out loud with closed eyes, head tilted back a little, one hand on her stomach.` |
| `spiel-nina-scheu.webp` | `The adult woman blushes and looks to the side, rubbing the back of her neck with one hand, embarrassed half smile.` |
| `spiel-nina-denken.webp` | `The adult woman taps the carpenter's pencil against her chin and looks up, squinting with concentration.` |
| `spiel-nina-verwirrt.webp` | `The adult woman tilts her head and scratches it with one finger, eyebrows raised, puzzled crooked smile.` |
| `spiel-nina-liebe.webp` | `The adult woman smiles softly with a warm blush and shining eyes, both hands holding her turquoise bandana against her chest, her honey-blonde hair now loose over her shoulders.` |
| `spiel-nina-werkzeug.webp` | `The adult woman proudly holds her small wooden plane in front of her with both hands, sleeves of sawdust on her forearms, sparkling eyes.` |
| `spiel-nina-seekrank.webp` | `Comic expression: the adult woman is slightly green in the face, cheeks puffed, forced brave smile, one hand clutching her stomach, the other giving a shaky thumbs-up.` |

---

## Welt 2: Bianca und das Nachtradio (`it2`)

Frühling, eine klare Nacht. Der Weg beginnt vorn rechts und führt in Bögen nach links hinten. Das Date ist an einem anderen Abend, an dem Bianca frei hat.

### Karte: `spiel-it2-karte.webp`

| Level | Ort | von links | von oben |
|---|---|---|---|
| 1 | Leere Haltestelle | 86 % | 92 % |
| 2 | Langer Bogengang | 78 % | 84 % |
| 3 | Buchladen mit Nachtlicht | 69 % | 81 % |
| 4 | Alte Markthalle | 59 % | 78 % |
| 5 | Platz mit dem Steinlöwen | 50 % | 70 % |
| 6 | Haus mit den Geranien | 56 % | 60 % |
| 7 | Vor dem Theater | 62 % | 52 % |
| 8 | Schiefer Turm | 56 % | 45 % |
| 9 | Tür unter der roten Lampe | 48 % | 42 % |
| 10 | Studio | 39 % | 39 % |
| 11 | Tische vor der Bar | 30 % | 36 % |

```
Bird's-eye view over an old northern Italian city of brick and terracotta at night in spring, dry streets, a clear deep blue sky with a slim moon. Long arcades with warm light under the arches, red and ochre facades, tiled roofs. One continuous, clearly visible pale paved street, never hidden by roofs, leads from the near foreground into the distance: it starts at the bottom right at an empty bus stop with a bench, runs left along a long arcade, passes a small bookshop with a lit window and an old iron-and-glass market hall, reaches a square with a stone lion on a pedestal in the middle of the picture, then swings back to the right past a house whose balcony is full of red geraniums to a small theatre with columns, turns left again at a slightly leaning medieval brick tower, and ends at the left on a cosy little square. On this square stands a low building with a red lamp glowing above its door and a large lit window showing a radio studio, and next to it a small bar with tables outside under strings of warm lights. Elegant, quiet, a little mysterious.
```

### Szenen

**`spiel-it2-treffen.webp`** – Haus mit den Geranien

```
Eye-level view of a quiet cobbled street in an old Italian city at night in spring, in front of a brick house whose balconies and window boxes are full of red geraniums. One window stands open with warm light, a wrought iron street lamp, a stone bench by the wall with a small old portable radio on it. A brick arcade on the left, a leaning medieval tower against the deep blue night sky in the distance. Calm open space in the right half where a character will be added later.
```

**`spiel-it2-reden.webp`** – im Studio

```
Interior of a small, stylish late-night radio studio. A large vintage microphone on a desk with glowing mixing controls at the left, two chairs, shelves full of vinyl records, dark red velvet curtains, a gold desk lamp, an espresso cup, a stack of letters tied with a red ribbon, a small portable radio. Through the window the night-blue square with a brick arcade. Warm, intimate light. Calm open space in the right half where a character will be added later.
```

**`spiel-it2-date.webp`** – Tische vor der Bar

```
Small tables outside a cosy Italian bar on a quiet little square at night in spring. One table at the left is laid for two with coffee cups, two small plates and a single red geranium in a glass, a small portable radio next to it. Strings of warm lights overhead, a brick arcade, across the square a low building with a large window and a red lamp that is switched off. Deep blue sky with a slim moon above a leaning brick tower. Calm open space in the right half where a character will be added later.
```

### Bianca: `spiel-bianca.webp` (Grundbild)

```
Bianca, an adult Italian woman of 27, radio host. Fair skin, cool grey-blue eyes with elegant eyeliner, a small beauty mark under the left corner of her mouth, red lipstick, platinum-blonde hair in a chin-length wavy bob with a deep side parting. Slim and tall with perfect posture. Emerald green satin blouse with loosely rolled sleeves, high-waisted black trousers, thin gold belt, long gold drop earrings, large black and gold studio headphones around her neck. Amused, theatrical half smile, chin slightly raised, one hand resting on the headphones.
```

### Posen von Bianca

| Datei | Prompt |
|---|---|
| `spiel-bianca-gruss.webp` | `The adult woman greets the viewer like an audience, one arm opened wide in an elegant gesture, charming smile.` |
| `spiel-bianca-reden.webp` | `The adult woman speaks with one raised index finger, as if telling a good story, eyes half closed, amused smile.` |
| `spiel-bianca-lachen.webp` | `The adult woman laughs heartily and unguarded, eyes closed, one hand in front of her chest, her pose of elegance forgotten for a moment.` |
| `spiel-bianca-scheu.webp` | `The adult woman blushes strongly, looks away and pulls one side of the headphones up in front of her cheek to hide it, small surprised smile.` |
| `spiel-bianca-denken.webp` | `The adult woman rests her chin on her folded hand, looking to the side, lips slightly pursed, thinking.` |
| `spiel-bianca-verwirrt.webp` | `The adult woman raises one eyebrow very high, one hand lifted with the palm up, politely baffled.` |
| `spiel-bianca-liebe.webp` | `The adult woman smiles gently and without any theatre, soft blush, moist shining eyes, both hands folded over the headphones at her chest.` |
| `spiel-bianca-drama.webp` | `The adult woman makes a theatrical gesture of tragedy, the back of one hand against her forehead, the other arm stretched out, eyes closed, enjoying it.` |
| `spiel-bianca-mikro.webp` | `The adult woman wears the headphones over her ears and leans towards a large vintage microphone that she holds with one hand, calm intense look, slight smile.` |

---

## Welt 3: Livia und der Trüffelhügel (`it3`)

Oktober. Die Karte zeigt den späten Nachmittag, das Date beginnt in der Dämmerung. Der Weg beginnt vorn links am Tor, läuft unten nach rechts und dann in einem großen Bogen nach links oben zum Haus.

**Conte**, Livias Hund, ist ein Lagotto Romagnolo, die Rasse, mit der man in Italien Trüffel sucht: mittelgroß, lockiges Fell in Creme und Braun, rostrotes Halstuch. In jedem Bild gleich beschreiben.

### Karte: `spiel-it3-karte.webp`

| Level | Ort | von links | von oben |
|---|---|---|---|
| 1 | Tor am Weinberg | 9 % | 90 % |
| 2 | Zwischen den Reben | 20 % | 85 % |
| 3 | Kakibaum | 32 % | 83 % |
| 4 | Weggabelung | 44 % | 80 % |
| 5 | Am Kastanienwald | 56 % | 76 % |
| 6 | Alte Eiche | 68 % | 69 % |
| 7 | Steinhütte | 70 % | 56 % |
| 8 | Zypressenweg | 61 % | 51 % |
| 9 | Vor dem Steinhaus | 51 % | 44 % |
| 10 | Küche im Steinhaus | 43 % | 36 % |
| 11 | Tisch unter dem Nussbaum | 35 % | 30 % |

```
Wide view of an Italian vineyard hill in October, late afternoon, golden low sun from the left, white mist lying in the valley and soft blue hills behind. Rows of vines in yellow and rust red, already harvested. One continuous, clearly visible light gravel path, never hidden by trees, winds from the near foreground up the hill: it starts at an old open wooden gate at the bottom left, runs right between rows of vines, passes a persimmon tree with bright orange fruit and no leaves, reaches a fork where a second small path disappears to the right into the mist, continues along the edge of a chestnut wood to a huge old oak at the right, curves upwards past a tiny round stone hut and then back to the left through a short row of cypresses, up to a stone farmhouse near the top in the middle of the picture, smoke rising from the chimney and warm light in the windows. The path ends just left of the house at a long wooden table under a wide walnut tree with golden leaves. A few small blank wooden signposts without any writing along the path. Peaceful and a little dreamy.
```

### Szenen

**`spiel-it3-treffen.webp`** – unter der alten Eiche, Conte ist im Bild

```
Eye-level view of a huge three-hundred-year-old oak beside a country path in the Italian hills in October, late golden afternoon. Fallen leaves, a wicker basket with chestnuts and truffles, a blank wooden sign leaning crookedly against the trunk. At the left between the roots sits a medium-sized curly cream and brown Lagotto Romagnolo dog with a rust-red neckerchief, looking proud. Behind them golden vines, mist in the valley and a small stone farmhouse with a smoking chimney on the hill. Calm open space in the right half where a character will be added later.
```

**`spiel-it3-reden.webp`** – in der Küche

```
Interior of a cosy old Italian farmhouse kitchen in autumn at dusk. A big wooden table at the left with a pot of soup, two bowls, bread, a small basket of dark truffles and a cheese grater, copper pans on the wall, bunches of herbs hanging from the beams, a fire in the open fireplace with a medium-sized curly cream and brown Lagotto Romagnolo dog with a rust-red neckerchief sleeping in front of it. Misty blue vineyard outside the small window. Calm open space in the right half where a character will be added later.
```

**`spiel-it3-date.webp`** – Tisch unter dem Nussbaum

```
A long wooden table under a wide old walnut tree with golden leaves on an Italian hill in October, at nightfall. The table at the left is laid for two with candles in jars, steaming plates of pasta, bread and a small vase of autumn leaves, two chairs with thick woollen blankets, a small fire bowl glowing nearby, a medium-sized curly cream and brown Lagotto Romagnolo dog with a rust-red neckerchief under the table. The valley below is a sea of mist in the last violet light, the first stars are out above it, the lit windows of the stone farmhouse at the edge. Calm open space in the right half where a character will be added later.
```

### Livia: `spiel-livia.webp` (Grundbild)

```
Livia, an adult Italian woman of 26, truffle hunter. Light olive skin with rosy cheeks, large moss-green eyes with a dreamy look, very long wavy dark chocolate-brown hair, half of it pinned up loosely, two small golden autumn leaves caught in it that she has not noticed. Soft feminine figure. Cream-coloured chunky knitted sweater slightly loose at the neck, fitted olive green corduroy waistcoat, rust-red scarf, brown high-waisted trousers, a leather shoulder strap with a small brass whistle. She holds a small wicker basket with a few dark truffles in front of her with both hands. Gentle, slightly absent smile.
```

### Posen von Livia

| Datei | Prompt |
|---|---|
| `spiel-livia-gruss.webp` | `The adult woman gives a small shy wave at shoulder height, the basket on her other arm, surprised happy smile.` |
| `spiel-livia-reden.webp` | `The adult woman explains something quietly, one open hand in front of her, looking at the viewer with a warm smile.` |
| `spiel-livia-lachen.webp` | `The adult woman giggles with closed eyes, one hand in front of her mouth, shoulders raised.` |
| `spiel-livia-scheu.webp` | `The adult woman blushes deeply and pulls her rust-red scarf up over her chin with both hands, looking aside.` |
| `spiel-livia-denken.webp` | `The adult woman looks dreamily up into the distance, one finger on her cheek, completely lost in thought.` |
| `spiel-livia-verwirrt.webp` | `The adult woman looks at the viewer with wide eyes and a slightly tilted head, one hand on her cheek, unsure.` |
| `spiel-livia-liebe.webp` | `The adult woman smiles tenderly straight at the viewer with a soft blush, eyes shining, one hand over her heart.` |
| `spiel-livia-hund.webp` | `The adult woman holds a medium-sized curly cream and brown Lagotto Romagnolo dog with a rust-red neckerchief in her arms instead of the basket, her cheek against its head, the dog looks very proud.` |
| `spiel-livia-verlaufen.webp` | `The adult woman holds a large unfolded paper map upside down with both hands and studies it seriously, a small drop of sweat on her temple. The map shows only plain lines, no writing.` |
