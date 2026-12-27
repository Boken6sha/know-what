"""Schritt 2: Formen auf ihre Grundform bringen und daraus eine Rangliste für Gespräche machen.

Ergebnis: rangliste.tsv und quellen/grundformen.json (Form -> Grundformen). Gesprochenes zählt am meisten.
"""
import collections
import json
import math
from pathlib import Path

HERE = Path(__file__).resolve().parent
WEIGHT = {"filme": .50, "saetze": .20, "chats": .15, "vortraege": .10, "buecher": .05}
book = json.loads((HERE / "quellen/woerterbuch.json").read_text(encoding="utf-8"))
verbs = {w for w, es in book["eintraege"].items() if any(e["art"] == "verb" for e in es)}
adjectives = {w for w, es in book["eintraege"].items() if any(e["art"] == "adj" for e in es)}


def active(word):
    """alzarsi -> alzare, so that both count together."""
    return next((word[:-n] + "e" for end, n in (("rsi", 2), ("rsene", 4), ("rci", 2), ("rcela", 4)) if word.endswith(end) and word[:-n] + "e" in verbs), word)


known = {f: sorted({active(b) for b, _ in bs}) for f, bs in book["formen"].items()}
CLITIC = ("mi ti si ci vi ne lo la li le gli melo mela meli mele mene telo tela teli tele tene selo sela seli sele sene celo cela celi cele cene velo vela veli vele vene "
          "glielo gliela glieli gliele gliene").split()
CLITIC.sort(key=len, reverse=True)
SHORT = {"da": "dare", "fa": "fare", "di": "dire", "sta": "stare", "va": "andare"}  # dammi, fallo, dimmi

# What the dictionary cannot decide, or splits differently from the course
FIXED = dict(x.split(":") for x in """il:il lo:lo la:la i:i gli:gli le:le l':la un:un uno:un una:una un':una li:li
mi:mi ti:ti si:si ci:ci vi:vi ne:ne m':mi t':ti s':si c':ci v':vi n':ne d':di me:me te:te se:se sé:sé
del:di+il dello:di+lo della:di+la dell':di+la dei:di+i degli:di+gli delle:di+le al:a+il allo:a+lo alla:a+la all':a+la ai:a+i agli:a+gli alle:a+le ad:a ed:e od:o
dal:da+il dallo:da+lo dalla:da+la dall':da+la dai:da+i dagli:da+gli dalle:da+le nel:in+il nello:in+lo nella:in+la nell':in+la nei:in+i negli:in+gli nelle:in+le
sul:su+il sullo:su+lo sulla:su+la sull':su+la sui:su+i sugli:su+gli sulle:su+le col:con+il coi:con+i
glielo:gli+lo gliela:gli+la glieli:gli+li gliele:gli+le gliene:gli+ne
di:di a:a da:da in:in con:con su:su per:per tra:tra fra:tra e:e o:o ma:ma se:se che:che ch':che chi:chi non:non né:né anche:anche anch':anche come:come com':come dove:dove dov':dove
quando:quando quand':quando cosa:cosa cos':cosa perché:perché quanto:quanto quant':quanto più:più meno:meno poi:poi ora:ora allora:allora ancora:ancora mai:mai sempre:sempre
già:già qui:qui qua:qua lì:lì là:là io:io tu:tu lui:lui lei:lei noi:noi voi:voi loro:loro essi:essi egli:egli ella:ella
quel:quello quei:quello quegli:quello quell':quello quella:quello quelle:quello quelli:quello quest':questo bel:bello bell':bello bei:bello begli:bello buon:buono buon':buono san:santo sant':santo gran:grande grand':grande
tutt':tutto qualcos':qualcosa nient':niente mezz':mezzo senz':senza po':po' mo':modo quattr':quattro cinqu':cinque
è:essere sono:essere sei:essere siamo:essere siete:essere era:essere eri:essere ero:essere erano:essere eravamo:essere stato:essere stata:essere stati:essere state:essere sarà:essere fu:essere fui:essere sia:essere siano:essere sarebbe:essere fosse:essere fossi:essere foste:essere fossero:essere
ho:avere hai:avere ha:avere abbiamo:avere avete:avere hanno:avere abbia:avere avuto:avere ebbe:avere
fa:fare fatto:fare fatta:fare fatti:fare fatte:fare faccia:fare fai:fare dato:dare dai:dare dà:dare do:dare dia:dare danno:dare dì:dire dì':dire di':dire fa':fare va':andare sta':stare da':dare detto:dire detta:dire visto:vedere vista:vedere
so:sapere sa:sapere sai:sapere sanno:sapere va:andare vado:andare vai:andare vanno:andare vada:andare vieni:venire viene:venire vengo:venire sto:stare sta:stare stai:stare stanno:stare
può:potere puoi:potere posso:potere possono:potere possa:potere poteva:potere voglio:volere vuoi:volere vuole:volere vorrei:volere voluto:volere devo:dovere deve:dovere devi:dovere dovere:dovere
messo:mettere messa:mettere scritto:scrivere morto:morire morta:morire morti:morire nato:nascere nata:nascere preso:prendere presa:prendere stesso:stesso stessa:stesso stesse:stesso stessi:stesso
cose:cosa casa:casa case:casa parte:parte parti:parte parto:partire partita:partita corso:corso caso:caso amico:amico amici:amico amica:amico amiche:amico
bene:bene ben:bene beh:beh be':beh be:beh male:male mal:male mano:mano mani:mano porta:porta porte:porta porto:portare prima:prima dopo:dopo solo:solo sola:solo soli:solo sole:sole
primo:primo primi:primo prime:primo vero:vero vera:vero veri:vero vere:vero sera:sera notte:notte via:via viaggi:viaggio ragazza:ragazzo ragazze:ragazzo ragazzo:ragazzo ragazzi:ragazzo bambino:bambino bambina:bambino bambini:bambino bambine:bambino
figlia:figlio figlie:figlio figlio:figlio figli:figlio sorella:sorella fratello:fratello signora:signora signore:signore signor:signore signori:signore certo:certo certa:certo certi:certo certe:certo
nuovo:nuovo nuova:nuovo nuovi:nuovo nuove:nuovo nove:nove sette:sette otto:otto dieci:dieci
mio:mio mia:mio miei:mio mie:mio tuo:tuo tua:tuo tuoi:tuo tue:tuo suo:suo sua:suo suoi:suo sue:suo nostro:nostro nostra:nostro nostri:nostro nostre:nostro vostro:vostro vostra:vostro vostri:vostro vostre:vostro
lavoro:lavoro conto:conto conti:conto aiuto:aiuto gioco:gioco bisogno:bisogno piano:piano legge:legge fine:fine fini:fine posto:posto posti:posto punto:punto punti:punto pezzo:pezzo pezzi:pezzo morte:morte
molto:molto molta:molto molti:molto molte:molto troppo:troppo tanto:tanto tanta:tanto tanti:tanto tante:tanto poco:poco poca:poco pochi:poco poche:poco altro:altro altra:altro altri:altro altre:altro
ogni:ogni oggi:oggi domani:domani ieri:ieri adesso:adesso subito:subito appena:appena quasi:quasi forse:forse però:però quindi:quindi invece:invece mentre:mentre dentro:dentro fuori:fuori sotto:sotto sopra:sopra vicino:vicino lontano:lontano
niente:niente nulla:nulla nessuno:nessuno nessuna:nessuno nessun:nessuno nessun':nessuno qualcuno:qualcuno ciascuno:ciascuno alcuni:alcuno alcune:alcuno alcun:alcuno alcuna:alcuno
sì:sì no:no ok:ok okay:ok ciao:ciao grazie:grazie prego:prego scusa:scusa scusi:scusi ecco:ecco basta:basta eh:eh ehi:ehi oh:oh ah:ah
sala:sala stanza:stanza camera:camera lettera:lettera lettere:lettera capo:capo capi:capo sento:sentire senti:sentire sente:sentire senta:sentire cara:caro care:caro cari:caro caro:caro
porti:portare piace:piacere piacere:piacere piaciuto:piacere saluti:saluto letto:letto letti:letto occhi:occhio volta:volta volte:volta volo:volo voli:volo faccio:fare facce:faccia
pace:pace arte:arte arti:arte vita:vita rosa:rosa collo:collo colla:colla bagno:bagno sale:sale sali:salire salgo:salire presto:presto spesso:spesso ultimo:ultimo giro:giro
passo:passo passi:passo cena:cena pranzo:pranzo conta:contare entrata:entrare uscita:uscire uscito:uscire venuta:venire veste:vestire scuse:scusa scuso:scusare cerca:cercare soldi:soldi serie:serie dati:dati affari:affari occhiali:occhiali compiti:compito
fidanzata:fidanzato gente:gente cui:cui forza:forza peccato:peccato pure:pure tardi:tardi mente:mente vestiti:vestito data:data bisogna:bisognare lei:lei
cane:cane cani:cane così:così stati:essere viso:viso resta:restare manca:mancare vale:valere costa:costare passa:passare usa:usare tocca:toccare vive:vivere vivo:vivere torta:torta torte:torta
spesa:spesa spese:spesa rosa:rosa rose:rosa finito:finire finita:finire scelta:scelta scelte:scelta proposta:proposta promessa:promessa richiesta:richiesta scoperta:scoperta coperta:coperta coperte:coperta ferita:ferita
sinistra:sinistra destra:destra posta:posta politica:politica fisica:fisica chimica:chimica tornata:tornare preso:prendere presi:prendere tratta:trattare tratto:trattare giovani:giovane giovane:giovane spalle:spalla
zia:zio zie:zio nonna:nonno nonne:nonno infermiera:infermiere cameriera:cameriere dottoressa:dottore studentessa:studente professoressa:professore maestra:maestro attrice:attore gatta:gatto
amante:amante cantante:cantante tenente:tenente corrente:corrente corte:corte bugie:bugia bugia:bugia nuvole:nuvola luci:luce sorpresa:sorpresa sorprese:sorpresa orecchie:orecchio braccia:braccio labbra:labbro dita:dito uova:uovo uova:uovo ginocchia:ginocchio ossa:osso uomini:uomo
partite:partita compra:comprare vende:vendere vendo:vendere alzati:alzare svegliati:svegliare sbrigati:sbrigare divertiti:divertire fermati:fermare siediti:sedere siedi:sedere siede:sedere andata:andare perdono:perdono riso:riso entro:entro
eccolo:ecco+lo eccola:ecco+la eccoci:ecco+ci eccoli:ecco+li eccomi:ecco+mi eccoti:ecco+ti eccone:ecco+ne eccole:ecco+le qualcun:qualcuno pur:pure caffe:caffè strana:strano strani:strano strane:strano medio:medio
ristoranti:ristorante fiori:fiore abito:abito compreso:capire idea:idea stella:stella mezzi:mezzo contenta:contento libera:libero esco:uscire esci:uscire esce:uscire guida:guida cucina:cucina
presente:presente potente:potente arrivo:arrivare sbagliato:sbagliare mossa:mossa salve:salve accidenti:accidenti temo:temere ferma:fermare fermi:fermare voglia:voglia voglie:voglia odio:odiare sbaglio:sbaglio seduta:sedere
dispiace:dispiacere piacciono:piacere significato:significato fumo:fumo significa:significare amo:amare ama:amare suona:suonare cambio:cambiare sogno:sogno bacio:bacio chiesa:chiesa invito:invitare
possiamo:potere sapete:sapere speriamo:sperare giorni:giorno parole:parola palle:palla cazzi:cazzo tutti:tutto tutte:tutto topi:topo testi:testo tesi:tesi membri:membro presenta:presentare presento:presentare
messa:mettere letta:leggere paga:pagare dirigente:dirigente badante:badante mezza:mezzo merito:merito regalo:regalo regali:regalo uscita:uscita esse:essere scusate:scusare credo:credere figlio:figlio
son:essere han:avere fan:fare ce:ci ve:vi tema:tema temi:tema ricordo:ricordare""".split())


def bases(form):
    """All dictionary words a form can belong to, each as a tuple of its parts."""
    if form not in FIXED and form not in known and form[-1:] in "aeiou":  # puo, citta: the accent was forgotten
        form = next((form[:-1] + x for x in {"a": "à", "e": "éè", "i": "ì", "o": "ò", "u": "ù"}[form[-1]] if form[:-1] + x in known or form[:-1] + x in FIXED), form)
    if form in FIXED:
        return [tuple(FIXED[form].split("+"))]
    found = [(b,) for b in known.get(form, [])]
    if found:
        return found
    for end in CLITIC:
        if form.endswith(end) and len(form) - len(end) >= 2:
            stem, tail = form[:-len(end)], bases(end)[0] if end in FIXED else (("ci" if end[0] == "c" else end[0] + "i"), end[2:])
            if stem.endswith("r"):
                tries = [stem + "e", stem + "re"]
            elif stem.endswith("ndo"):
                tries = [stem]
            elif stem in SHORT and end == "gli":
                return [(SHORT[stem], "gli")]
            elif stem[:-1] in SHORT and stem[-1] == end[0]:
                return [(SHORT[stem[:-1]], *tail)]
            else:
                tries = [stem]
            got = {b for t in tries for b in known.get(t, []) if b in verbs}
            if got:
                return [(b, *tail) for b in sorted(got)]
    if form.endswith("r"):  # far, voler
        return [(form + "e",)] if form + "e" in verbs else [(form + "re",)] if form + "re" in verbs else [(b,) for b in known.get(form + "e", [])]
    if form.endswith(("l", "n", "m")):  # qual, vuol, abbiam
        return [(b,) for v in "eo" for b in known.get(form + v, [])]
    if form.endswith("'"):  # quell'altr'
        for v in "oaei":
            if known.get(form[:-1] + v):
                return [(b,) for b in known[form[:-1] + v]]
    return []


def settle(counts):
    """Decide every form. What a word is worth shows in the forms that can only belong to it."""
    options = {f: bases(f) for f in counts}
    sure = collections.Counter()
    for f, bs in options.items():
        if len(bs) == 1:
            sure[bs[0][0]] += counts[f]

    def choose(f, bs):
        if len(bs) == 1:
            return bs[0]
        words = [b[0] for b in bs]
        male = f[:-1] + "o"
        if f[-1] in "aei" and male in words and male in adjectives and counts[male] > .2 * counts[f]:
            return choose(male, options[male]) if male in options else (male,)  # bella -> bello, andati -> andare
        best = max(words, key=lambda w: (sure[w], w == f))
        if f[-1] == "i" and best in verbs and sure[best] * .1 < counts[f]:  # documenti: rather a plural than "du belegst"
            best = max((w for w in words if w not in verbs or w == f), key=lambda w: counts[w], default=best)
        if f in words and best != f and not (best in verbs and f.endswith(("ate", "ete", "ite"))):
            # silenzio is not silenziare, but finito is finire: does the other word explain how common the form is?
            share = 1 if f.endswith(("to", "so")) else .3
            if share * sure[best] < counts[f]:
                best = f
        return (best,)
    return {f: choose(f, bs) for f, bs in options.items() if bs}


def main():
    data = json.loads((HERE / "quellen/zaehlung.json").read_text(encoding="utf-8"))
    every = collections.Counter()
    for name, d in data.items():
        for w, c in d["1"].items():
            every[w] += c / d["woerter"] * 1e6 * WEIGHT[name]
    best = settle(every)
    (HERE / "quellen/grundformen.json").write_text(json.dumps(best, ensure_ascii=False), encoding="utf-8")
    rate = {}
    for name, d in data.items():
        single = collections.Counter()
        for w, c in d["1"].items():
            for b in best.get(w, ()):
                single[b] += c
        rate[name] = {w: c / d["woerter"] * 1e6 for w, c in single.items()}
        print(name, "ohne Grundform:", f"{1 - sum(c for w, c in d['1'].items() if w in best) / d['woerter']:.1%}")
    # Weighted mean of the logarithms: a word must be common everywhere, not only in one source
    score = lambda w: sum(k * math.log10(rate[n].get(w, 0) + .5) for n, k in WEIGHT.items())
    words = {w for r in rate.values() for w in r}
    table = sorted(((score(w), w) for w in words), reverse=True)[:4000]
    with open(HERE / "rangliste.tsv", "w", encoding="utf-8", newline="\n") as f:
        f.write("rang\twort\tpunkte\t" + "\t".join(f"{n}_pro_mio" for n in WEIGHT) + "\n")
        for i, (s, w) in enumerate(table, 1):
            f.write(f"{i}\t{w}\t{s:.3f}\t" + "\t".join(f"{rate[n].get(w, 0):.1f}" for n in WEIGHT) + "\n")
    # What to check by hand: common forms with a serious second candidate
    unsure = [(c, f, [b[0] for b in bases(f)]) for f, c in every.most_common(6000) if f not in FIXED and len(bases(f)) > 1]
    (HERE / "quellen/unsicher.txt").write_text("".join(f"{f}\t{c:.0f}\t{best[f][0]}\t{' '.join(bs)}\n" for c, f, bs in unsure), encoding="utf-8")
    (HERE / "quellen/unbekannt.txt").write_text("".join(f"{f}\t{c:.0f}\n" for f, c in every.most_common(8000) if f not in best), encoding="utf-8")


if __name__ == "__main__":
    main()
