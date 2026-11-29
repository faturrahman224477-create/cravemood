#!/usr/bin/env python3
"""Regenerate Cimo's voice pack with a soft, cheerful neural voice.

Uses Microsoft Edge neural TTS — no API key needed.
The original ElevenLabs files are kept in audio/cimo/elevenlabs-backup/ so
the change is reversible.

Cimo speaks whatever language the app is in, so every language gets its own
pack. Indonesian lives at audio/cimo/, the others at audio/cimo/<lang>/:

    python tools/gen-voice-edge.py                     # Indonesian (default)
    CIMO_LANG=en python tools/gen-voice-edge.py        # English
    CIMO_LANG=zh python tools/gen-voice-edge.py        # 中文
    CIMO_LANG=hi python tools/gen-voice-edge.py        # हिन्दी

    python tools/gen-voice-edge.py --dry

Dish names are proper nouns ("Coto Makassar", "Es Pisang Ijo"), so the dish
clips are rendered once with a native Indonesian voice and shared by every
pack — a zh/hi/en voice would mangle the phonemes.
"""

import asyncio
import hashlib
import json
import os
import re
import shutil
import sys
import unicodedata
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
ROOT_PACK = ROOT / "audio" / "cimo"

LANGS = ("id", "en", "zh", "hi")
LANG = (os.environ.get("CIMO_LANG") or "id").strip().lower()
if LANG not in LANGS:
    sys.exit(f"CIMO_LANG must be one of {', '.join(LANGS)} (got {LANG!r})")

OUT = ROOT_PACK if LANG == "id" else ROOT_PACK / LANG
BACKUP = OUT / "elevenlabs-backup"
DRY = "--dry" in sys.argv
FORCE = "--force" in sys.argv or os.environ.get("CIMO_FORCE") == "1"

# Per-language voice. Emma is multilingual and already gives Cimo her identity,
# so English keeps her; zh/hi get a native neural voice of the same warmth.
DEFAULTS = {
    "id": {"voice": "en-US-EmmaMultilingualNeural", "rate": "+20%", "pitch": "+60Hz",
           "label": "Cimo Emma (hangat, dekat Kuon)"},
    "en": {"voice": "en-US-EmmaMultilingualNeural", "rate": "+18%", "pitch": "+55Hz",
           "label": "Cimo Emma (English)"},
    "zh": {"voice": "zh-CN-XiaoxiaoNeural", "rate": "+12%", "pitch": "+25Hz",
           "label": "Cimo Xiaoxiao (中文)"},
    "hi": {"voice": "hi-IN-SwaraNeural", "rate": "+12%", "pitch": "+20Hz",
           "label": "Cimo Swara (हिन्दी)"},
}

# Overridable so a voice can be auditioned without editing this file:
#   CIMO_LANG=zh CIMO_VOICE=zh-CN-XiaoyiNeural CIMO_RATE=+10% python tools/gen-voice-edge.py
# With nothing set, the settings already stored in the pack's lines.json are
# reused — a bare run must never silently switch the voice back to a default.
try:
    _cur = json.loads((OUT / "lines.json").read_text(encoding="utf-8"))
except Exception:
    _cur = {}
_cfg = _cur.get("settings") or {}
_dft = DEFAULTS[LANG]
VOICE = os.environ.get("CIMO_VOICE") or _cur.get("voice") or _dft["voice"]
RATE = os.environ.get("CIMO_RATE") or _cfg.get("rate") or _dft["rate"]
PITCH = os.environ.get("CIMO_PITCH") or _cfg.get("pitch") or _dft["pitch"]
TMP = OUT / ("_edge_tmp_" + re.sub(r"[^A-Za-z0-9]", "_", VOICE + RATE + PITCH))  # unique per setting — never reuse stale clips

# Dish names are proper nouns ("Coto Makassar", "Es Pisang Ijo"). The Indonesian
# pack reads them with a native Indonesian voice so they keep their phonemes;
# every other pack reads them with its own voice so one sentence never switches
# timbre halfway through.
_dv = _cur.get("dishVoice") or {}
DISH_VOICE = _dv.get("voice") or ("ms-MY-YasminNeural" if LANG == "id" else VOICE)
DISH_RATE = _dv.get("rate") or ("+20%" if LANG == "id" else RATE)
DISH_PITCH = _dv.get("pitch") or ("+5Hz" if LANG == "id" else PITCH)

# Sentence punctuation, including CJK and Devanagari, used when a {name}
# placeholder is cut out of a line.
SENT = "。.!?！？।॥"
COMMA = ",，、;；:："

MOOD_LINES = {
    "id": {
        "senang": {"pre": "Wah, kamu lagi senang ya! Coba yang manis dan segar.", "post": "Ada menu buat kamu di bawah."},
        "sedih": {"pre": "Kamu lagi sedih ya? Peluk dulu. Coba yang hangat dan berkuah.", "post": "Ada menu buat kamu di bawah."},
        "marah": {"pre": "Kamu lagi kesal ya? Tarik napas dulu. Coba yang pedas biar lega.", "post": "Ada menu buat kamu di bawah."},
        "bingung": {"pre": "Bingung mau makan apa? Aku pilihin yang aman.", "post": "Ada menu buat kamu di bawah."},
    },
    "en": {
        "senang": {"pre": "You are happy today! Let us go sweet and fresh.", "post": "There is a menu for you below."},
        "sedih": {"pre": "You are feeling sad? Here is a hug first. Something warm and soupy.", "post": "There is a menu for you below."},
        "marah": {"pre": "You are upset? Take a breath first. Something spicy to let it out.", "post": "There is a menu for you below."},
        "bingung": {"pre": "Not sure what to eat? I picked something safe.", "post": "There is a menu for you below."},
    },
    "zh": {
        "senang": {"pre": "你今天心情很好呀！吃点甜的、清爽的。", "post": "下面有给你挑的菜单。"},
        "sedih": {"pre": "今天有点难过呀？先抱一下。吃点热汤类的。", "post": "下面有给你挑的菜单。"},
        "marah": {"pre": "生气了吗？先深呼吸。吃点辣的会舒服些。", "post": "下面有给你挑的菜单。"},
        "bingung": {"pre": "不知道吃什么吗？我帮你挑了稳妥的。", "post": "下面有给你挑的菜单。"},
    },
    "hi": {
        "senang": {"pre": "आज आप खुश हैं! कुछ मीठा और ताज़ा लीजिए।", "post": "नीचे आपके लिए मेन्यू है।"},
        "sedih": {"pre": "आज उदास हैं? पहले एक गले लगाना। कुछ गरम सूप जैसा।", "post": "नीचे आपके लिए मेन्यू है।"},
        "marah": {"pre": "गुस्सा है? पहले गहरी साँस लें। कुछ तीखा मन हल्का करेगा।", "post": "नीचे आपके लिए मेन्यू है।"},
        "bingung": {"pre": "समझ नहीं आ रहा क्या खाएँ? मैंने आसान विकल्प चुना।", "post": "नीचे आपके लिए मेन्यू है।"},
    },
}

FIXED = {
    "id": {
        "greet": "Hai, aku Cimo. Lagi mood apa hari ini?",
        "preview": "Hai, aku Cimo. Kalau kamu lagi capek, cerita aja. Aku dengerin sampai selesai.",
        "added": "Sudah masuk keranjang.",
        "saved": "Tersimpan.",
        "intro": "Aku Cimo. Aku bantu pilihin makanan sesuai perasaanmu hari ini.",
        "langok": "Siap, sekarang aku pakai bahasa Indonesia.",
    },
    "en": {
        "greet": "Hi, I am Cimo. What mood are you in today?",
        "preview": "Hi, I am Cimo. If you are tired, just talk to me. I will listen to the end.",
        "added": "Added to your cart.",
        "saved": "Saved.",
        "intro": "I am Cimo. I will pick food that fits how you feel today.",
        "langok": "Okay, I will speak English from now on.",
    },
    "zh": {
        "greet": "嗨，我是 Cimo。今天心情怎么样？",
        "preview": "嗨，我是 Cimo。如果累了，就跟我说说。我会听你讲完。",
        "added": "已经放进购物车了。",
        "saved": "已经保存了。",
        "intro": "我是 Cimo。我会根据你今天的心情帮你选食物。",
        "langok": "好的，我现在开始说中文。",
    },
    "hi": {
        "greet": "नमस्ते, मैं Cimo हूँ। आज मन कैसा है?",
        "preview": "नमस्ते, मैं Cimo हूँ। थके हो तो बस बताओ। मैं पूरा सुनूँगा।",
        "added": "कार्ट में डाल दिया।",
        "saved": "सेव हो गया।",
        "intro": "मैं Cimo हूँ। आज आपका मन कैसा है, उसी हिसाब से खाना चुनूँगा।",
        "langok": "ठीक है, अब मैं हिंदी में बोलूँगा।",
    },
}

# order of the blocks inside src/chat.js
BANK_ORDER = ["id", "en", "zh", "hi"]


def pack_key(text):
    """Same normalisation as packKey() in src/voice.js.

    Marks (unicodedata category M) are kept: Devanagari vowels and CJK tone
    marks are combining characters, and stripping them would collapse whole
    Hindi lines into the same key.
    """
    out = []
    for ch in str(text).lower():
        cat = unicodedata.category(ch)
        out.append(ch if (cat[0] in ("L", "N", "M") or ch.isspace()) else " ")
    return " ".join("".join(out).split())


def speakable(text):
    """Turn a chat template into the sentence Cimo actually says.

    {name} is cut out together with its punctuation, so the clip is name-free
    and matches the same lookup key as the personalised line at runtime.
    """
    s = str(text)
    s = re.sub(r"^\s*\{name\}\s*[" + SENT + COMMA + r"]*\s*", "", s)
    # ", {name}" and "{name}," go first, so "Anytime, {name}." keeps its full stop
    s = re.sub(r"\s*[" + COMMA + r"]\s*\{name\}", "", s)
    s = re.sub(r"\{name\}\s*[" + COMMA + r"]\s*", "", s)
    s = re.sub(r"\s*\{name\}\s*(?=[" + SENT + r"])", "", s)
    s = re.sub(r"\{name\}", "", s)
    s = re.sub(r"[ \t]{2,}", " ", s)
    return s.strip()


def key_of(text):
    return pack_key(speakable(text))


def bank_block(lang):
    src = (ROOT / "src" / "chat.js").read_text(encoding="utf-8")
    a = src.find("const BANK = {")
    if a < 0:
        return ""
    starts = {}
    for L in BANK_ORDER:
        i = src.find("\n  %s: {" % L, a)
        if i > -1:
            starts[L] = i
    if lang not in starts:
        return ""
    start = starts[lang]
    later = [v for v in starts.values() if v > start]
    end = min(later) if later else src.find("\n};", start)
    return src[start:(end if end > start else len(src))]


def bank_lines(lang):
    """Recover the chat sentences of one language, keyed by lookup key."""
    block = bank_block(lang)
    result = {}
    for raw in re.findall(r"'((?:[^'\\]|\\.)*)'", block):
        s = raw.replace("\\'", "'").replace("\\n", " ")
        s = " ".join(s.split())
        if len(s) < 6 or len(s) > 150:
            continue
        if not re.search(r"\w", s, re.UNICODE):
            continue
        # {topic} is filled with arbitrary user text — it can never match a clip
        if "{topic}" in s:
            continue
        s = speakable(s)
        if not s or "{" in s or "}" in s:
            continue
        s = s[0].upper() + s[1:]
        k = key_of(s)
        if k in result and result[k] != s:
            # two different sentences normalising to one key: the shorter one
            # would shadow the other, so keep the first and say so out loud
            print(f"  ! key collision in [{lang}]: {result[k][:44]!r} / {s[:44]!r}")
            continue
        result[k] = s
    return result


def dish_names():
    src = (ROOT / "src" / "data.js").read_text(encoding="utf-8")
    a = src.find("const MENU = [")
    block = src[a:src.find("\n];", a)] if a > -1 else ""
    return re.findall(r"\{id:'([^']+)',\s*name:'([^']+)'", block)


def root_dishes():
    """Shared dish clips: the Indonesian recordings, reused by every pack."""
    try:
        root_lines = json.loads((ROOT_PACK / "lines.json").read_text(encoding="utf-8"))
    except Exception:
        return {}
    return dict(root_lines.get("dishes") or {})


def jobs():
    # the explicit list is the source of truth: one filename per line
    lst = OUT / "render-list.txt"
    if lst.exists():
        out = []
        for line in lst.read_text(encoding="utf-8").splitlines():
            if not line.strip() or line.lstrip().startswith("#") or "\t" not in line:
                continue
            name, text = line.split("\t", 1)
            name = name.strip()
            if name.startswith("d_"):
                out.append((name, text.strip(), DISH_VOICE, DISH_RATE, DISH_PITCH))
            else:
                out.append((name, text.strip()))
        if out:
            return out
    manifest = json.loads((OUT / "manifest.json").read_text(encoding="utf-8"))
    lines = json.loads((OUT / "lines.json").read_text(encoding="utf-8"))
    chat = bank_lines(LANG)
    out = []

    # chat recordings: manifest key -> file; prefer the original punctuated text
    used = set()
    for key, filename in manifest.items():
        text = chat.get(key, key)
        text = text[0].upper() + text[1:] if text else text
        out.append((filename, text))
        used.add(filename)

    # mood / fixed recordings from lines.json
    for mood, seg in lines.get("moods", {}).items():
        for part in ("pre", "post"):
            f = seg.get(part)
            if f and f in used:
                continue
            t = MOOD_LINES[LANG].get(mood, {}).get(part, "")
            if t and re.search(r"\w", t, re.UNICODE):
                out.append((f, t))
                used.add(f)
    for key, f in lines.get("fixed", {}).items():
        if f and f not in used:
            out.append((f, FIXED[LANG].get(key, FIXED[LANG]["greet"])))
            used.add(f)

    # dish clips are shared with the Indonesian pack — never re-render them here
    if LANG == "id":
        for dish_id, name in dish_names():
            f = lines.get("dishes", {}).get(dish_id)
            if f and f not in used:
                out.append((f, name))
                used.add(f)

    # the reference sample that gives Cimo her voice identity
    if LANG == "id" and "cimo-voice.mp3" not in used:
        out.append(("cimo-voice.mp3", "Hai, aku Cimo. Temanmu yang suka nyari makanan sesuai mood kamu."))
    return out


def build_pack():
    """Text manifest for one language: every line Cimo can say, with a filename."""
    chat = bank_lines(LANG)
    manifest, items = {}, []
    for key, text in sorted(chat.items()):
        name = "c_" + hashlib.md5(key.encode("utf-8")).hexdigest()[:12] + ".mp3"
        manifest[key] = name
        items.append((name, text))
    moods = {}
    for mood, seg in MOOD_LINES[LANG].items():
        moods[mood] = {}
        for part in ("pre", "post"):
            t = seg.get(part, "")
            # a bare "." / "。" is a joiner, not a sentence: there is nothing to say
            if not t or not re.search(r"\w", t, re.UNICODE):
                continue
            f = f"m_{mood}_{part}.mp3"
            moods[mood][part] = f
            items.append((f, t))

    fixed = {}
    for key in ("greet", "preview", "added", "saved", "intro", "langok"):
        f = f"f_{key}.mp3"
        fixed[key] = f
        items.append((f, FIXED[LANG][key]))
    fixed["home"] = fixed["greet"]

    # Dish names are rendered with the pack's own voice. Borrowing the
    # Indonesian clips made a single sentence change timbre halfway through
    # ("...something warm and soupy, [Indonesian voice] Coto Makassar, maybe"),
    # which is exactly what made Cimo sound like she had not switched language.
    dishes = {}
    for dish_id, name in dish_names():
        f = "d_%s.mp3" % dish_id
        dishes[dish_id] = f
        items.append((f, name))

    lines = {
        "lang": LANG,
        "voice": VOICE,
        "voiceName": os.environ.get("CIMO_VOICE_LABEL") or _dft["label"],
        "model": "edge-neural",
        "moods": moods,
        "dishes": dishes,
        "fixed": fixed,
        "settings": {"rate": RATE, "pitch": PITCH},
        "dishVoice": {"voice": VOICE, "rate": RATE, "pitch": PITCH},
    }
    return items, manifest, lines


async def render(item, sem, done):
    filename, text = item[0], item[1]
    voice = item[2] if len(item) > 2 else VOICE
    rate = item[3] if len(item) > 3 else RATE
    pitch = item[4] if len(item) > 4 else PITCH
    dest = TMP / filename
    if dest.exists() and dest.stat().st_size > 1500 and not FORCE:
        done.append((filename, dest.stat().st_size, "cached"))
        return
    import edge_tts
    async with sem:
        for attempt in range(3):
            try:
                c = edge_tts.Communicate(text, voice, rate=rate, pitch=pitch)
                await c.save(str(dest))
                if dest.stat().st_size > 1500:
                    break
            except Exception as exc:
                if attempt == 2:
                    done.append((filename, 0, str(exc)[:90]))
                    return
                await asyncio.sleep(1.5 * (attempt + 1))
    done.append((filename, dest.stat().st_size if dest.exists() else 0, "ok"))


async def main_async(items):
    TMP.mkdir(parents=True, exist_ok=True)
    sem = asyncio.Semaphore(5)
    done = []
    await asyncio.gather(*(render(it, sem, done) for it in items))
    return done


def main():
    # a per-language pack is generated from source; the Indonesian pack keeps
    # its hand-maintained render-list.txt as the source of truth
    if LANG == "id" and (OUT / "render-list.txt").exists():
        items = jobs()
        manifest = lines = None
    else:
        items, manifest, lines = build_pack()

    print(f"voice pack [{LANG}]: {len(items)} clips — {VOICE}, rate {RATE}, pitch {PITCH}")
    if DRY:
        for it in items[:12]:
            print(f"  {it[0]:<22} {it[1][:64]}")
        print(f"  ... and {len(items)-12} more")
        return

    done = asyncio.run(main_async(items))
    bad = [d for d in done if d[1] < 1500]
    if bad:
        print(f"FAILED {len(bad)} clips, nothing replaced:")
        for d in bad[:12]:
            print(" ", d)
        return
    BACKUP.mkdir(parents=True, exist_ok=True)
    moved = 0
    for filename, _, _ in done:
        src = TMP / filename
        dst = OUT / filename
        if dst.exists() and not (BACKUP / filename).exists():
            shutil.copy2(dst, BACKUP / filename)
        shutil.copy2(src, dst)
        moved += 1
    # TMP is kept on disk (gitignored, and stripped from the Pages staging)
    # so a rerun can reuse already-rendered clips instead of hitting TTS again.

    lines_path = OUT / "lines.json"
    if lines is None:
        lines = json.loads(lines_path.read_text(encoding="utf-8"))
        # render-list.txt drives the Indonesian pack, so the dish map has to be
        # rebuilt here — otherwise a menu change leaves lines.json pointing at
        # clip ids that no longer exist and Cimo goes silent on dish names.
        lines["dishes"] = {"%s" % d: "d_%s.mp3" % d for d, _ in dish_names()}
    lines["voiceName"] = os.environ.get("CIMO_VOICE_LABEL") or _dft["label"]
    lines["voice"] = VOICE
    lines["model"] = "edge-neural"
    lines["settings"] = {"rate": RATE, "pitch": PITCH}
    if LANG == "id":
        lines["dishVoice"] = {"voice": DISH_VOICE, "rate": DISH_RATE, "pitch": DISH_PITCH}
    lines_path.write_text(json.dumps(lines, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    if manifest is not None:
        (OUT / "manifest.json").write_text(
            json.dumps(manifest, ensure_ascii=False, indent=1, sort_keys=True) + "\n", encoding="utf-8")
    print(f"selesai: {moved}/{len(items)} klip diganti. Backup asli di {BACKUP}")


if __name__ == "__main__":
    main()
