# Build a core vocabulary for a new language

Language: {language}
Write the meanings in: {meanings}
Size: about {size} words
I want to use it for: {goal}

Talk to me in {meanings}, in short and simple sentences. Work through the steps in order. Use real data and real counts. Never invent a number, a source or a test result. If a step does not work, say so.

## 1. Sources

- Find at least three free text collections that are close to spoken language. Good places: OpenSubtitles and TED2020 on opus.nlpl.eu, tatoeba.org, Project Gutenberg for modern books.
- Write down name, link, size and licence of each one.
- Put everything into one new folder. Ask me before you download more than 1 GB.
- Choose one or two other sources now and set them aside for the test in step 4. Do not count them.

## 2. Counting

- Split the texts into words with a proper tool for this language, for example fugashi for Japanese or spaCy for Portuguese.
- Count base forms: "goes" and "went" belong to "go". Keep fixed phrases that people use as one word.
- Count each source on its own, as occurrences per million words.

## 3. Ranking

- Give spoken sources more weight than written ones, and write down the weights.
- A word must be common in several sources, not only in one.
- Remove names, word fragments, typing errors and swear words.
- Add everyday words that texts often miss, such as weekdays, numbers, food and travel. Mark them as added by hand.

## 4. Statistical test

Test the list on the sources you set aside:

- Coverage: what share of all words in these texts is on the list?
- Compare it with 5,000 random lists of the same size, drawn from the most common words (four times the size of the list).
- Give the p-value, and the best coverage that any list of this size could reach on these texts.
- If the list is not clearly better than the random lists, it has failed. Tell me, fix the ranking and use a fresh source for the next test.

## 5. Topics and meanings

- Sort every word into exactly one topic, such as greetings, family, food, travel, feelings. Aim for 20 to 35 topics with short names in {meanings}.
- Put the most useful topics first and the most useful words first within a topic.
- Take meaning and pronunciation from a free dictionary and check them. One to three short meanings per word, separated by commas.
- Give the pronunciation if the spelling does not show it, for example pinyin, kana or stress marks. Otherwise leave it empty.
- Add one short, natural example sentence with its translation where you have a reliable one.

## 6. The file for Know What

Save one text file in my Downloads folder, named `know-what-{code}.csv`, in UTF-8. It must look exactly like this:

```
# language: {code}
word;meaning;reading;group;example;example_meaning
```

- One word per line, six columns, separated by semicolons. Empty columns stay empty.
- If a text contains a semicolon or a quotation mark, put it in double quotes and double the quotation marks inside.
- No word twice.
- Read the file back with a script. Check the number of columns, that word, meaning and group are never empty, and that no word appears twice.

## 7. Report

Tell me in a few sentences: number of words and topics, the sources with their licences, the test result, and what is still uncertain. A native speaker has not checked the list, so say that too.

Then tell me to open Know What, go to Languages, click Import and choose the file.
