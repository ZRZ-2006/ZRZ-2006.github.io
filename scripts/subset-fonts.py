"""Subset Adobe Source Han SC from the local full OTFs for the current copy."""
import json
from pathlib import Path
from fontTools import subset
from fontTools.ttLib import TTFont

ROOT = Path(__file__).resolve().parents[1]
TARGET = ROOT / 'public' / 'fonts'
TARGET.mkdir(exist_ok=True, parents=True)
chars = set(''.join(chr(i) for i in range(32, 127)))
for file in (ROOT / 'src' / 'content').glob('*.json'):
    chars.update(json.dumps(json.loads(file.read_text('utf8')), ensure_ascii=False))
chars.update('绿军球馆球场主场凯尔特人波士顿第冠荣誉号名球衣冠军旗入场中文中英双语年月日加载中开始首发播放奖项得分新赛季切换·…，。！《》【】“”‘’')

for family, style in [('Sans', 'Heavy'), ('Sans', 'Regular'), ('Serif', 'Regular')]:
    original = ROOT / '.local' / 'fonts' / f'SourceHan{family}SC-{style}.otf'
    font = TTFont(original, recalcTimestamp=False)
    missing = [c for c in chars if '\u4e00' <= c <= '\u9fff' and ord(c) not in font.getBestCmap()]
    if missing:
        raise ValueError(sorted(missing))
    options = subset.Options()
    options.layout_features = ['kern', 'locl', 'liga']
    options.name_IDs = [0, 1, 2, 3, 4, 5, 6, 13, 14]
    subsetter = subset.Subsetter(options)
    subsetter.populate(text=''.join(sorted(chars)))
    subsetter.subset(font)
    # Derivative fonts use a different family and PostScript name.
    name = f'Garden {family} SC'
    full = name + ' ' + style
    postscript = name.replace(' ', '') + '-' + style
    for entry in font['name'].names:
        new = {1: name, 2: style, 3: postscript, 4: full, 6: postscript}.get(entry.nameID)
        if new:
            entry.string = new.encode(entry.getEncoding())
    cff = font['CFF '].cff
    cff.fontNames[0] = postscript
    cff.topDictIndex[0].FamilyName = name
    cff.topDictIndex[0].FullName = full
    font.flavor = 'woff2'
    out = TARGET / f'{postscript}.woff2'
    font.save(out)
    print(out.name, len(font.getBestCmap()), 'glyphs', out.stat().st_size, 'bytes')
