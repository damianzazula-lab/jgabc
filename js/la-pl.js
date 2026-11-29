// Polish glosses for Latin chant text: tap or click a word under the staff
// to see its Polish meaning. Data lives in js/la-pl-dict.js (window.LA_PL_DICT).
(function () {
  'use strict';

  var LYRIC_SINGLE = 0, LYRIC_BEGIN = 1, LYRIC_MIDDLE = 2, LYRIC_END = 3;
  var tip = null, highlighted = [], lastShown = 0, touchStart = null;

  var css =
    '.la-pl-tip{position:absolute;z-index:3000;max-width:280px;padding:6px 10px;border-radius:6px;' +
    'background:#2b2b2b;color:#fff;font:15px/1.35 sans-serif;box-shadow:0 2px 8px rgba(0,0,0,.35);pointer-events:none}' +
    '.la-pl-tip b{font-weight:600}' +
    '.la-pl-tip .la-pl-lemma{display:block;font-size:12px;opacity:.75;font-style:italic}' +
    '.la-pl-tip .la-pl-none{opacity:.75;font-style:italic}' +
    'svg text.la-pl-word{fill:#b5121b !important}' +
    '@media print{.la-pl-tip{display:none}}';
  var style = document.createElement('style');
  style.appendChild(document.createTextNode(css));
  document.head.appendChild(style);

  // "Dómine," -> "domine"
  function normalize(word) {
    word = word
      .replace(/^(?:Ps|Cant|V|R)\.\s*/i, '')
      .replace(/[℣℟†*]/g, '')
      .toLowerCase()
      .replace(/[æǽ]/g, 'ae')
      .replace(/œ/g, 'oe');
    if (word.normalize) word = word.normalize('NFD').replace(/[̀-ͯ]/g, '');
    return word.replace(/[^a-z]/g, '').replace(/j/g, 'i');
  }

  // Returns { pl: 'meaning', lemma: 'dictionary form' } or null.
  function lookup(word) {
    var dict = window.LA_PL_DICT || {};
    var key = normalize(word);
    if (!key) return null;
    var entry = dict[key], suffix = '';
    if (!entry) {
      // enclitics: -que (and), -ne (question), -ve (or)
      var m = key.match(/^(.{2,})(que|ne|ve)$/);
      if (m && dict[m[1]]) {
        entry = dict[m[1]];
        suffix = m[2] == 'que' ? ' (+ -que: i)' : m[2] == 've' ? ' (+ -ve: lub)' : ' (+ -ne: czy)';
      }
    }
    if (!entry) return null;
    var parts = entry.split('|');
    return { pl: parts[0] + suffix, lemma: parts[1] || '' };
  }

  // Collect every syllable of the word that the given exsurge lyric belongs to.
  function wordFor(lyric, svg) {
    var notation = lyric.notation;
    var score = (svg && svg.source) || (notation && notation.score);
    var line = notation && notation.lyrics ? notation.lyrics.indexOf(lyric) : -1;
    var syllables = [lyric];
    if (!score || !score.notations || line < 0) return syllables;
    var notations = score.notations, index = notations.indexOf(notation), i, other;
    if (index < 0) return syllables;
    function lyricAt(i) {
      var n = notations[i];
      return n && n.lyrics && n.lyrics[line];
    }
    if (lyric.lyricType == LYRIC_MIDDLE || lyric.lyricType == LYRIC_END) {
      for (i = index - 1; i >= 0; --i) {
        other = lyricAt(i);
        if (!other) continue;
        if (other.lyricType != LYRIC_BEGIN && other.lyricType != LYRIC_MIDDLE) break;
        syllables.unshift(other);
        if (other.lyricType == LYRIC_BEGIN) break;
      }
    }
    if (lyric.lyricType == LYRIC_BEGIN || lyric.lyricType == LYRIC_MIDDLE) {
      for (i = index + 1; i < notations.length; ++i) {
        other = lyricAt(i);
        if (!other) continue;
        if (other.lyricType != LYRIC_MIDDLE && other.lyricType != LYRIC_END) break;
        syllables.push(other);
        if (other.lyricType == LYRIC_END) break;
      }
    }
    return syllables;
  }

  function hide() {
    if (tip) { tip.parentNode && tip.parentNode.removeChild(tip); tip = null; }
    highlighted.forEach(function (node) { node.classList.remove('la-pl-word'); });
    highlighted = [];
  }

  function show(textNode) {
    var lyric = textNode.source, dropCap = '';
    if (!lyric) return false;
    var svg = textNode.ownerSVGElement;
    if (textNode.classList.contains('dropCap')) {
      // the drop cap is the first letter of the first word of the score
      var first = svg && svg.querySelector('text.lyric');
      if (!first || !first.source) return false;
      lyric = first.source;
    }
    if (typeof lyric.lyricType != 'number' || lyric.lyricType > LYRIC_END) return false;
    var syllables = wordFor(lyric, svg), capNode = null;
    if (lyric.dropCap || (syllables[0] && syllables[0].dropCap)) {
      capNode = svg && svg.querySelector('text.dropCap');
      dropCap = capNode ? capNode.textContent : '';
    }
    var word = dropCap + syllables.map(function (s) { return s.text || ''; }).join('');
    var shown = word.replace(/^(?:Ps|Cant|V|R)\.\s*/i, '').replace(/[.,;:!?*†℣℟()]/g, '').trim();
    if (!normalize(shown)) return false;

    hide();
    var nodes = syllables.map(function (s) { return s.svgNode; }).filter(Boolean);
    if (capNode) highlighted.push(capNode), capNode.classList.add('la-pl-word');
    nodes.forEach(function (node) { node.classList.add('la-pl-word'); });
    highlighted = highlighted.concat(nodes);

    var gloss = lookup(shown);
    tip = document.createElement('div');
    tip.className = 'la-pl-tip';
    var head = document.createElement('b');
    head.textContent = shown;
    tip.appendChild(head);
    if (gloss) {
      tip.appendChild(document.createTextNode(' — ' + gloss.pl));
      if (gloss.lemma) {
        var lemma = document.createElement('span');
        lemma.className = 'la-pl-lemma';
        lemma.textContent = gloss.lemma;
        tip.appendChild(lemma);
      }
    } else {
      var none = document.createElement('span');
      none.className = 'la-pl-none';
      none.textContent = ' — brak w słowniku';
      tip.appendChild(none);
    }
    document.body.appendChild(tip);

    // place the tip above the word, clamped to the viewport
    var left = Infinity, right = -Infinity, top = Infinity, bottom = 0;
    (nodes.length ? nodes : [textNode]).forEach(function (node) {
      var r = node.getBoundingClientRect();
      if (r.top < top - 5) { top = r.top; bottom = r.bottom; left = r.left; right = r.right; } // keep the first line of a wrapped word
      else if (Math.abs(r.top - top) <= 5) { left = Math.min(left, r.left); right = Math.max(right, r.right); }
    });
    var scrollX = window.pageXOffset, scrollY = window.pageYOffset;
    var width = tip.offsetWidth, height = tip.offsetHeight;
    var x = (left + right) / 2 - width / 2;
    x = Math.max(4, Math.min(x, document.documentElement.clientWidth - width - 4));
    var y = bottom + 6; // below the text, in the gap before the next staff
    if (y + height > document.documentElement.clientHeight - 4) y = top - height - 6;
    tip.style.left = (x + scrollX) + 'px';
    tip.style.top = (y + scrollY) + 'px';
    lastShown = Date.now();
    return true;
  }

  function lyricNodeFrom(target) {
    while (target && target.nodeType == 1 && target.nodeName.toLowerCase() != 'svg') {
      if (target.nodeName.toLowerCase() == 'text' && target.classList &&
          (target.classList.contains('lyric') || target.classList.contains('dropCap'))) return target;
      target = target.parentNode;
    }
    return null;
  }

  // Capture phase: the page's own handlers stop propagation of these events.
  document.addEventListener('click', function (e) {
    if (Date.now() - lastShown < 400) return; // already handled by touchend
    var node = lyricNodeFrom(e.target);
    if (!node || !show(node)) hide();
  }, true);

  document.addEventListener('touchstart', function (e) {
    // remember the word now: the page's own touch handlers may move things before touchend
    touchStart = e.touches.length == 1 ?
      { x: e.touches[0].clientX, y: e.touches[0].clientY, node: lyricNodeFrom(e.target) } : null;
  }, true);

  document.addEventListener('touchend', function (e) {
    var start = touchStart, touch = e.changedTouches && e.changedTouches[0];
    touchStart = null;
    if (!start || !touch) return;
    if (Math.abs(touch.clientX - start.x) > 10 || Math.abs(touch.clientY - start.y) > 10) return; // scrolling
    if (!start.node || !start.node.ownerSVGElement || !show(start.node)) hide();
  }, true);

  window.addEventListener('resize', hide);

  // ---------------------------------------------------------------------------
  // Whole verses in Polish (Biblia Wujka, 1923 edition; text files in wujek/).
  // The app prints each chant's source above it ("Ps 24: 1-3, 4"); the same
  // verses are shown in Polish below the chant. Tap the reference to hide/show.
  var WUJEK_DIR = 'wujek/';
  var WUJEK_BOOKS = {
    ps: 'Psalmi', matth: 'Matthæus', matt: 'Matthæus', marc: 'Marcus', luc: 'Lucas',
    joann: 'Joannes', joan: 'Joannes', jo: 'Joannes', act: 'Actus Apostolorum', rom: 'Ad Romanos',
    '1 cor': 'Ad Corinthios 1', '2 cor': 'Ad Corinthios 2', gal: 'Ad Galatas', ephes: 'Ad Ephesios', eph: 'Ad Ephesios',
    philipp: 'Ad Philippenses', phil: 'Ad Philippenses', coloss: 'Ad Colossenses', col: 'Ad Colossenses',
    '1 thess': 'Ad Thessalonicenses 1', '2 thess': 'Ad Thessalonicenses 2', '1 tim': 'Ad Timotheum 1', '2 tim': 'Ad Timotheum 2',
    tit: 'Ad Titum', hebr: 'Ad Hebræos', heb: 'Ad Hebræos', jac: 'Jacobi', '1 petri': 'Petri 1', '2 petri': 'Petri 2',
    '1 pet': 'Petri 1', '2 pet': 'Petri 2', '1 joann': 'Joannis 1', '2 joann': 'Joannis 2', '3 joann': 'Joannis 3',
    apoc: 'Apocalypsis', ap: 'Apocalypsis', gen: 'Genesis', exodi: 'Exodus', exod: 'Exodus', ex: 'Exodus',
    levit: 'Leviticus', lev: 'Leviticus', num: 'Numeri', deut: 'Deuteronomium', judic: 'Judicum',
    '1 reg': 'Regum 1', '2 reg': 'Regum 2', '3 reg': 'Regum 3', '4 reg': 'Regum 4',
    '1 paral': 'Paralipomenon 1', '2 paral': 'Paralipomenon 2', '1 par': 'Paralipomenon 1', '2 par': 'Paralipomenon 2',
    neh: 'Nehemiæ', esth: 'Esther', esther: 'Esther', job: 'Job', prov: 'Proverbia', cant: 'Canticum Canticorum',
    is: 'Isaias', isai: 'Isaias', isa: 'Isaias', jer: 'Jeremias', jerem: 'Jeremias', thren: 'Lamentationes',
    ez: 'Ezechiel', ezech: 'Ezechiel', dan: 'Daniel', osee: 'Osee', joel: 'Joel', habac: 'Habacuc', hab: 'Habacuc',
    habacuc: 'Habacuc', agg: 'Aggæus', zach: 'Zacharias', malach: 'Malachias'
  };
  var wujekCache = {}, wujekTimer = null;

  // "Ez 47: 2, 9; Ps 117: 1" -> [{book:'Ezechiel', chapter:47, verses:[2,9]}, {book:'Psalmi', ...}]
  // Returns null when any part cannot be resolved (unknown book, chapter without verses, a date such as "XI. s.").
  function parseCommentary(text) {
    var parts = text.split(';'), result = [], book = null;
    for (var i = 0; i < parts.length; ++i) {
      var m = /^\s*(?:Cf\.?\s*|V\.\s*)?(?:((?:[1-4]\s+)?[A-Za-zæœ]+)\.?\s+)?(\d+)\s*[:,]\s*(\d[\d\s,\-–]*)$/.exec(parts[i]);
      if (!m) return null;
      if (m[1]) book = WUJEK_BOOKS[m[1].toLowerCase().replace(/\s+/g, ' ')] || null;
      if (!book) return null;
      var verses = [];
      m[3].split(',').forEach(function (range) {
        var r = /^\s*(\d+)\s*(?:[\-–]\s*(\d+))?\s*$/.exec(range);
        if (!r) return;
        var from = +r[1], to = r[2] ? +r[2] : from;
        for (var v = from; v <= to && v < from + 60; ++v) verses.push(v);
      });
      if (!verses.length) return null;
      result.push({ book: book, chapter: +m[2], verses: verses });
    }
    return result.length ? result : null;
  }

  function loadWujekBook(book) {
    if (!wujekCache[book]) {
      wujekCache[book] = fetch(WUJEK_DIR + encodeURIComponent(book) + '.txt').then(function (response) {
        if (!response.ok) throw new Error(response.status);
        return response.text();
      }).then(function (text) {
        var map = {};
        text.split('\n').forEach(function (line) {
          var cols = line.split('\t');
          if (cols.length >= 3) map[cols[0] + ':' + cols[1]] = cols[2];
        });
        return map;
      });
      wujekCache[book].catch(function () { delete wujekCache[book]; });
    }
    return wujekCache[book];
  }

  function wujekHidden() {
    try { return localStorage.laPlWujekHidden == '1'; } catch (e) { return false; }
  }

  function renderWujek(commentary) {
    var text = commentary.textContent.trim();
    if (commentary.laPlText === text) return;
    commentary.laPlText = text;
    var container = commentary.parentNode;
    var box = container.querySelector('.la-pl-verse');
    var refs = text && parseCommentary(text);
    if (!refs) { if (box) box.parentNode.removeChild(box); return; }
    Promise.all(refs.map(function (ref) { return loadWujekBook(ref.book); })).then(function (books) {
      if (commentary.laPlText !== text) return; // the chant changed meanwhile
      var lines = [];
      refs.forEach(function (ref, i) {
        ref.verses.forEach(function (v) {
          var verse = books[i][ref.chapter + ':' + v];
          if (verse) lines.push(verse);
        });
      });
      if (!lines.length) { if (box) box.parentNode.removeChild(box); return; }
      if (!box) {
        box = document.createElement('div');
        box.className = 'la-pl-verse hide-print';
        container.appendChild(box);
      }
      box.textContent = lines.join(' ');
      var source = document.createElement('span');
      source.className = 'la-pl-verse-src';
      source.textContent = ' (' + text + ', Biblia Wujka 1923)';
      box.appendChild(source);
      box.style.display = wujekHidden() ? 'none' : '';
    }).catch(function () {});
  }

  function scanCommentaries() {
    wujekTimer = null;
    var all = document.querySelectorAll('.commentary');
    for (var i = 0; i < all.length; ++i) renderWujek(all[i]);
  }

  var verseStyle = document.createElement('style');
  verseStyle.appendChild(document.createTextNode(
    '.la-pl-verse{margin:2px 8px 14px;font:italic 16px/1.4 "Crimson Text",serif;color:#444;text-align:left}' +
    '.la-pl-verse-src{font-size:12px;font-style:normal;opacity:.7;white-space:nowrap}' +
    '.commentary{cursor:pointer}'));
  document.head.appendChild(verseStyle);

  if (window.MutationObserver && window.fetch && window.Promise) {
    new MutationObserver(function () {
      if (!wujekTimer) wujekTimer = setTimeout(scanCommentaries, 300);
    }).observe(document.documentElement, { childList: true, subtree: true, characterData: true });
    document.addEventListener('click', function (e) {
      if (!e.target.classList || !e.target.classList.contains('commentary')) return;
      var hidden = !wujekHidden();
      try { localStorage.laPlWujekHidden = hidden ? '1' : '0'; } catch (err) {}
      var boxes = document.querySelectorAll('.la-pl-verse');
      for (var i = 0; i < boxes.length; ++i) boxes[i].style.display = hidden ? 'none' : '';
    });
  }

  window.laPl = { lookup: lookup, normalize: normalize, parseCommentary: parseCommentary };
})();
