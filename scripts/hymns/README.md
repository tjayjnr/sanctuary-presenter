# Bundled hymnal

`public/songs/hymnal.json` contains public-domain hymns, built by these scripts from:

- The Open Hymnal Project (https://github.com/mzealey/openhymnal), whose texts are marked public domain. `abc2songs.py` extracts lyrics from the ABC scores.
- Hymnary.org lyrics in OpenLyrics format (https://github.com/DanielLeeMeeks/OpenLyricsHymnBooks). `olyrics.py` keeps only songs marked `Public Domain`.

Rebuild:

```
python3 -I scripts/hymns/abc2songs.py <openhymnal>/Complete /tmp/hymns.json
python3 -I scripts/hymns/olyrics.py <OpenLyricsHymnBooks> /tmp/olyrics.json
```

Then merge, de-duplicate by title, and write `public/songs/hymnal.json` (see the commit that added it).
The texts are not proofread; fix typos in the app's song editor.
