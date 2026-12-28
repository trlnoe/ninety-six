"""Rule-based English inflections, independent of the licensed frequency list.

The web app only needs inflected forms to recognise a word when the learner says
"ate" for eat or "children" for child. Publishing the list's own INFLECTIONS column
would re-share part of a CC BY-NC-ND dataset, so the web export uses these forms
instead. Generating an extra non-word ("visitted") is harmless for recognition;
missing a real form is the failure to avoid, hence the irregular tables.
"""

from __future__ import annotations

import re

VOWELS = set("aeiou")

# base: (past, past participle). Several pasts/participles are separated by "/".
IRREGULAR_VERBS: dict[str, tuple[str, str]] = {
    "be": ("was/were", "been"),
    "have": ("had", "had"),
    "do": ("did", "done"),
    "go": ("went", "gone"),
    "say": ("said", "said"),
    "get": ("got", "got/gotten"),
    "make": ("made", "made"),
    "know": ("knew", "known"),
    "think": ("thought", "thought"),
    "take": ("took", "taken"),
    "see": ("saw", "seen"),
    "come": ("came", "come"),
    "give": ("gave", "given"),
    "find": ("found", "found"),
    "tell": ("told", "told"),
    "feel": ("felt", "felt"),
    "become": ("became", "become"),
    "leave": ("left", "left"),
    "put": ("put", "put"),
    "mean": ("meant", "meant"),
    "keep": ("kept", "kept"),
    "let": ("let", "let"),
    "begin": ("began", "begun"),
    "run": ("ran", "run"),
    "bring": ("brought", "brought"),
    "write": ("wrote", "written"),
    "sit": ("sat", "sat"),
    "stand": ("stood", "stood"),
    "lose": ("lost", "lost"),
    "pay": ("paid", "paid"),
    "meet": ("met", "met"),
    "set": ("set", "set"),
    "learn": ("learned/learnt", "learned/learnt"),
    "lead": ("led", "led"),
    "understand": ("understood", "understood"),
    "speak": ("spoke", "spoken"),
    "read": ("read", "read"),
    "spend": ("spent", "spent"),
    "grow": ("grew", "grown"),
    "win": ("won", "won"),
    "buy": ("bought", "bought"),
    "send": ("sent", "sent"),
    "build": ("built", "built"),
    "fall": ("fell", "fallen"),
    "cut": ("cut", "cut"),
    "sell": ("sold", "sold"),
    "eat": ("ate", "eaten"),
    "drink": ("drank", "drunk"),
    "drive": ("drove", "driven"),
    "ride": ("rode", "ridden"),
    "break": ("broke", "broken"),
    "choose": ("chose", "chosen"),
    "wear": ("wore", "worn"),
    "teach": ("taught", "taught"),
    "catch": ("caught", "caught"),
    "fight": ("fought", "fought"),
    "throw": ("threw", "thrown"),
    "sleep": ("slept", "slept"),
    "hold": ("held", "held"),
    "hear": ("heard", "heard"),
    "forget": ("forgot", "forgotten"),
    "hit": ("hit", "hit"),
    "hurt": ("hurt", "hurt"),
    "fly": ("flew", "flown"),
    "draw": ("drew", "drawn"),
    "sing": ("sang", "sung"),
    "swim": ("swam", "swum"),
    "ring": ("rang", "rung"),
    "shoot": ("shot", "shot"),
    "shut": ("shut", "shut"),
    "steal": ("stole", "stolen"),
    "hide": ("hid", "hidden"),
    "bite": ("bit", "bitten"),
    "blow": ("blew", "blown"),
    "wake": ("woke", "woken"),
    "shake": ("shook", "shaken"),
    "forgive": ("forgave", "forgiven"),
    "freeze": ("froze", "frozen"),
    "feed": ("fed", "fed"),
    "bleed": ("bled", "bled"),
    "hang": ("hung/hanged", "hung/hanged"),
    "lie": ("lay/lied", "lain/lied"),
    "lay": ("laid", "laid"),
    "rise": ("rose", "risen"),
    "seek": ("sought", "sought"),
    "sink": ("sank", "sunk"),
    "stick": ("stuck", "stuck"),
    "strike": ("struck", "struck"),
    "swear": ("swore", "sworn"),
    "tear": ("tore", "torn"),
    "bear": ("bore", "born/borne"),
    "beat": ("beat", "beaten"),
    "bend": ("bent", "bent"),
    "bet": ("bet", "bet"),
    "bind": ("bound", "bound"),
    "breed": ("bred", "bred"),
    "burn": ("burned/burnt", "burned/burnt"),
    "cast": ("cast", "cast"),
    "cost": ("cost", "cost"),
    "creep": ("crept", "crept"),
    "deal": ("dealt", "dealt"),
    "dig": ("dug", "dug"),
    "dream": ("dreamed/dreamt", "dreamed/dreamt"),
    "fit": ("fit/fitted", "fit/fitted"),
    "flee": ("fled", "fled"),
    "forbid": ("forbade", "forbidden"),
    "grind": ("ground", "ground"),
    "kneel": ("knelt/kneeled", "knelt/kneeled"),
    "knit": ("knit/knitted", "knit/knitted"),
    "lean": ("leaned/leant", "leaned/leant"),
    "leap": ("leaped/leapt", "leaped/leapt"),
    "lend": ("lent", "lent"),
    "light": ("lit/lighted", "lit/lighted"),
    "prove": ("proved", "proved/proven"),
    "quit": ("quit", "quit"),
    "rid": ("rid", "rid"),
    "shine": ("shone/shined", "shone/shined"),
    "show": ("showed", "shown/showed"),
    "shrink": ("shrank", "shrunk"),
    "slide": ("slid", "slid"),
    "spin": ("spun", "spun"),
    "spit": ("spit/spat", "spit/spat"),
    "split": ("split", "split"),
    "spread": ("spread", "spread"),
    "spring": ("sprang", "sprung"),
    "sting": ("stung", "stung"),
    "stink": ("stank", "stunk"),
    "sweep": ("swept", "swept"),
    "swing": ("swung", "swung"),
    "upset": ("upset", "upset"),
    "weep": ("wept", "wept"),
    "wind": ("wound", "wound"),
    "withdraw": ("withdrew", "withdrawn"),
    "overcome": ("overcame", "overcome"),
    "undertake": ("undertook", "undertaken"),
    "arise": ("arose", "arisen"),
    "awake": ("awoke", "awoken"),
    "dive": ("dove/dived", "dived"),
    "smell": ("smelled/smelt", "smelled/smelt"),
    "spell": ("spelled/spelt", "spelled/spelt"),
    "spill": ("spilled/spilt", "spilled/spilt"),
    "broadcast": ("broadcast", "broadcast"),
    "forecast": ("forecast", "forecast"),
    "mislead": ("misled", "misled"),
    "misunderstand": ("misunderstood", "misunderstood"),
    "overhear": ("overheard", "overheard"),
    "oversee": ("oversaw", "overseen"),
    "overtake": ("overtook", "overtaken"),
    "rewrite": ("rewrote", "rewritten"),
    "uphold": ("upheld", "upheld"),
    "withhold": ("withheld", "withheld"),
    "foresee": ("foresaw", "foreseen"),
    "mistake": ("mistook", "mistaken"),
    "outgrow": ("outgrew", "outgrown"),
    "sew": ("sewed", "sewn/sewed"),
    "saw": ("sawed", "sawn/sawed"),
    "sow": ("sowed", "sown/sowed"),
    "strive": ("strove/strived", "striven/strived"),
    "tread": ("trod", "trodden"),
    "weave": ("wove", "woven"),
    "wring": ("wrung", "wrung"),
    "slay": ("slew", "slain"),
    "can": ("could", "could"),
    "will": ("would", "would"),
    "shall": ("should", "should"),
    "may": ("might", "might"),
}

VERB_PREFIXES = ("re", "un", "mis", "over", "under", "out", "with", "fore", "up", "baby", "by")


def _irregular(word: str) -> tuple[str, str] | None:
    """Irregular past forms, also through a prefix ("rebuild" -> "rebuilt", "undo" -> "undid")."""
    if word in IRREGULAR_VERBS:
        return IRREGULAR_VERBS[word]
    for prefix in VERB_PREFIXES:
        base = word[len(prefix) :]
        if word.startswith(prefix) and len(base) >= 2 and base in IRREGULAR_VERBS:
            past, participle = (
                "/".join(prefix + f for f in forms.split("/")) for forms in IRREGULAR_VERBS[base]
            )
            return past, participle
    return None


# Forms that the -s rule cannot make.
THIRD_PERSON = {
    "be": ["am", "is", "are"],
    "have": ["has"],
    "do": ["does"],
    "go": ["goes"],
    "can": ["cannot", "can't"],
    "will": ["won't"],
}
MODALS = {"can", "will", "shall", "may", "must", "might", "could", "would", "should", "ought"}

IRREGULAR_PLURALS = {
    "man": "men",
    "woman": "women",
    "child": "children",
    "person": "people",
    "foot": "feet",
    "tooth": "teeth",
    "mouse": "mice",
    "goose": "geese",
    "ox": "oxen",
    "life": "lives",
    "knife": "knives",
    "wife": "wives",
    "leaf": "leaves",
    "half": "halves",
    "wolf": "wolves",
    "shelf": "shelves",
    "thief": "thieves",
    "loaf": "loaves",
    "calf": "calves",
    "self": "selves",
    "elf": "elves",
    "scarf": "scarves",
    "hoof": "hooves",
    "sheep": "sheep",
    "fish": "fish/fishes",
    "deer": "deer",
    "series": "series",
    "species": "species",
    "aircraft": "aircraft",
    "crisis": "crises",
    "analysis": "analyses",
    "basis": "bases",
    "thesis": "theses",
    "hypothesis": "hypotheses",
    "diagnosis": "diagnoses",
    "phenomenon": "phenomena",
    "criterion": "criteria",
    "medium": "media/mediums",
    "datum": "data",
    "cactus": "cacti/cactuses",
    "fungus": "fungi",
    "nucleus": "nuclei",
    "stimulus": "stimuli",
    "appendix": "appendices/appendixes",
    "index": "indices/indexes",
    "matrix": "matrices",
    "potato": "potatoes",
    "tomato": "tomatoes",
    "hero": "heroes",
    "echo": "echoes",
    "veto": "vetoes",
    "torpedo": "torpedoes",
    "businessman": "businessmen",
    "policeman": "policemen",
    "fireman": "firemen",
    "gentleman": "gentlemen",
    "chairman": "chairmen",
    "grandchild": "grandchildren",
    "salesman": "salesmen",
    "congressman": "congressmen",
    "spokesman": "spokesmen",
    "fisherman": "fishermen",
    "stepchild": "stepchildren",
    "kid": "kids",
}

IRREGULAR_COMPARE = {
    "good": ["better", "best"],
    "well": ["better", "best"],
    "bad": ["worse", "worst"],
    "badly": ["worse", "worst"],
    "far": ["farther", "further", "farthest", "furthest"],
    "little": ["less", "least", "littler", "littlest"],
    "many": ["more", "most"],
    "much": ["more", "most"],
    "few": ["fewer", "fewest"],
    "old": ["older", "oldest", "elder", "eldest"],
}

# Function words and others with forms outside the regular rules.
OTHER_FORMS = {
    "a": ["an"],
    "this": ["these"],
    "that": ["those"],
    "my": ["mine"],
    "your": ["yours"],
    "our": ["ours"],
    "their": ["theirs"],
    "her": ["hers"],
    "yourself": ["yourselves"],
    "goodbye": ["good-bye", "bye"],
    "good-bye": ["goodbye"],
    "okay": ["ok", "o.k."],
    "a.k.a.": ["aka", "AKA"],
}


def _cvc(word: str) -> bool:
    """Ends consonant-vowel-consonant (stop, plan), so the final consonant may double."""
    return (
        len(word) >= 3
        and word[-1] not in VOWELS | set("wxy")
        and word[-2] in VOWELS
        and word[-3] not in VOWELS
    )


def _plural(word: str) -> list[str]:
    if word in IRREGULAR_PLURALS:
        return IRREGULAR_PLURALS[word].split("/")
    for base, plural in IRREGULAR_PLURALS.items():
        # Compounds: "grandmother" handled by rules; "milkman" -> "milkmen" by suffix.
        if base in {"man", "woman", "child"} and word.endswith(base) and word != base:
            return [word[: -len(base)] + plural]
    if re.search(r"(s|x|z|ch|sh)$", word):
        return [word + "es"]
    if word.endswith("y") and len(word) > 1 and word[-2] not in VOWELS:
        return [word[:-1] + "ies"]
    if word.endswith("fe"):
        return [word + "s", word[:-2] + "ves"]
    return [word + "s"]


def _third_person(word: str) -> str:
    if re.search(r"(s|x|z|ch|sh|o)$", word):
        return word + "es"
    if word.endswith("y") and len(word) > 1 and word[-2] not in VOWELS:
        return word[:-1] + "ies"
    return word + "s"


def _regular_past(word: str, syllables: int) -> list[str]:
    if word.endswith("e"):
        return [word + "d"]
    if word.endswith("y") and len(word) > 1 and word[-2] not in VOWELS:
        return [word[:-1] + "ied"]
    if word.endswith("c"):
        return [word + "ked", word + "ed"]
    if _cvc(word):
        doubled = word + word[-1] + "ed"
        # One syllable always doubles (stop); longer verbs depend on stress, so keep both.
        return [doubled] if syllables <= 1 else [word + "ed", doubled]
    return [word + "ed"]


def _ing(word: str, syllables: int) -> list[str]:
    if word.endswith("ie"):
        return [word[:-2] + "ying"]
    if word.endswith("e") and not word.endswith(("ee", "ye", "oe")) and word != "be":
        return [word[:-1] + "ing"]
    if word.endswith("c"):
        return [word + "king", word + "ing"]
    if _cvc(word):
        doubled = word + word[-1] + "ing"
        return [doubled] if syllables <= 1 else [word + "ing", doubled]
    return [word + "ing"]


def _compare(word: str, syllables: int) -> list[str]:
    if word in IRREGULAR_COMPARE:
        return IRREGULAR_COMPARE[word]
    # Long adjectives take "more/most" ("more beautiful"), so they have no forms of their own.
    if syllables > 2 or (syllables == 2 and not word.endswith(("y", "le", "er", "ow", "et"))):
        return []
    if word.endswith("e"):
        return [word + "r", word + "st"]
    if word.endswith("y") and len(word) > 1 and word[-2] not in VOWELS:
        return [word[:-1] + "ier", word[:-1] + "iest"]
    if _cvc(word) and syllables <= 1:
        return [word + word[-1] + "er", word + word[-1] + "est"]
    return [word + "er", word + "est"]


def inflections(lemma: str, pos: str, syllables: int = 1) -> list[str]:
    """Lemma plus its inflected forms for one part of speech (list codes n/v/j/r/m/K/...)."""
    word = lemma.lower()
    forms: list[str] = [lemma]
    if " " in word or not re.fullmatch(r"[a-z][a-z'.-]*", word):
        return forms
    if pos == "v":
        irregular = _irregular(word)
        if word in MODALS:
            forms += THIRD_PERSON.get(word, [])
            if irregular:
                forms += irregular[0].split("/")
        else:
            forms += THIRD_PERSON.get(word, [_third_person(word)])
            if irregular:
                past, participle = irregular
                forms += past.split("/") + participle.split("/")
            else:
                forms += _regular_past(word, syllables)
            forms += _ing(word, syllables)
    elif pos in {"n", "m", "K"}:
        forms += _plural(word)
    elif pos in {"j", "r"}:
        forms += _compare(word, syllables)
    forms += OTHER_FORMS.get(word, [])
    return list(dict.fromkeys(forms))
