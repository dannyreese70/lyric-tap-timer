/* Lyric Tap Timer — LRC parse/format helpers.
 * Works in the browser (global `Lrc`) and in Node (`module.exports`).
 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory();
  } else {
    root.Lrc = factory();
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  function clampTime(seconds) {
    if (!Number.isFinite(seconds) || seconds < 0) return 0;
    return seconds;
  }

  /** Format seconds as an LRC tag: [mm:ss.xx] (hundredths, rounded). */
  function formatTime(seconds) {
    var totalCs = Math.round(clampTime(seconds) * 100);
    var mm = Math.floor(totalCs / 6000);
    var rem = totalCs % 6000;
    var ss = Math.floor(rem / 100);
    var cs = rem % 100;
    return (
      "[" +
      String(mm).padStart(2, "0") +
      ":" +
      String(ss).padStart(2, "0") +
      "." +
      String(cs).padStart(2, "0") +
      "]"
    );
  }

  /** Parse mm:ss, mm:ss.x, mm:ss.xx, or mm:ss.xxx into seconds. */
  function parseTimestamp(tag) {
    if (tag == null) return null;
    var m = String(tag).trim().match(/^(\d+):(\d{2})(?:\.(\d{1,3}))?$/);
    if (!m) return null;
    var min = parseInt(m[1], 10);
    var sec = parseInt(m[2], 10);
    if (sec > 59) return null;
    var frac = 0;
    if (m[3]) {
      var f = m[3];
      if (f.length === 1) frac = parseInt(f, 10) / 10;
      else if (f.length === 2) frac = parseInt(f, 10) / 100;
      else frac = parseInt(f, 10) / 1000;
    }
    return min * 60 + sec + frac;
  }

  function parsePlainLyrics(text) {
    return String(text || "")
      .replace(/^\uFEFF/, "")
      .split(/\r?\n/)
      .map(function (s) {
        return s.trim();
      })
      .filter(function (s) {
        return s && s.charAt(0) !== "#";
      })
      .map(function (line) {
        return { time: null, text: line };
      });
  }

  function looksLikeLrc(text) {
    return /\[\d+:\d{2}(?:\.\d{1,3})?\]/.test(String(text || ""));
  }

  var META_RE = /^\[(ar|ti|al|au|by|offset|re|ve|length):([^\]]*)\]\s*$/i;
  var TIME_TAG_RE = /^\[(\d+:\d{2}(?:\.\d{1,3})?)\]/;

  function parseLrc(text) {
    var meta = {};
    var lines = [];
    var raw = String(text || "")
      .replace(/^\uFEFF/, "")
      .split(/\r?\n/);

    for (var i = 0; i < raw.length; i++) {
      var line = raw[i].trim();
      if (!line || line.charAt(0) === "#") continue;

      var metaMatch = line.match(META_RE);
      if (metaMatch) {
        meta[metaMatch[1].toLowerCase()] = metaMatch[2].trim();
        continue;
      }

      if (TIME_TAG_RE.test(line)) {
        var rest = line;
        var times = [];
        var tm;
        while ((tm = rest.match(TIME_TAG_RE))) {
          var t = parseTimestamp(tm[1]);
          if (t != null) times.push(t);
          rest = rest.slice(tm[0].length);
        }
        var lyric = rest.replace(/^\s+/, "");
        if (!times.length) continue;
        for (var j = 0; j < times.length; j++) {
          lines.push({ time: times[j], text: lyric });
        }
        continue;
      }

      // Unknown [tag] on its own line, or a plain lyric line.
      if (/^\[[a-zA-Z][^\]]*\]\s*$/.test(line)) continue;
      lines.push({ time: null, text: line });
    }

    lines.sort(function (a, b) {
      if (a.time == null && b.time == null) return 0;
      if (a.time == null) return 1;
      if (b.time == null) return -1;
      return a.time - b.time;
    });

    return { meta: meta, lines: lines };
  }

  function formatLrc(lines, meta) {
    var out = [];
    meta = meta || {};
    if (meta.ar) out.push("[ar:" + String(meta.ar) + "]");
    if (meta.ti) out.push("[ti:" + String(meta.ti) + "]");
    if (meta.al) out.push("[al:" + String(meta.al) + "]");
    if (meta.by) out.push("[by:" + String(meta.by) + "]");

    var list = (lines || []).slice().sort(function (a, b) {
      if (a.time == null && b.time == null) return 0;
      if (a.time == null) return 1;
      if (b.time == null) return -1;
      return a.time - b.time;
    });

    for (var i = 0; i < list.length; i++) {
      var text = String(list[i].text || "")
        .replace(/\r?\n/g, " ")
        .trim();
      if (!text) continue;
      if (list[i].time == null || !Number.isFinite(list[i].time)) {
        out.push(text);
      } else {
        out.push(formatTime(list[i].time) + text);
      }
    }
    return out.join("\n") + (out.length ? "\n" : "");
  }

  /** The lyric line that should be on screen at `seconds` (last start <= now). */
  function lineAtTime(lines, seconds) {
    var t = Number(seconds);
    if (!Number.isFinite(t)) return null;
    var current = null;
    var list = lines || [];
    for (var i = 0; i < list.length; i++) {
      var line = list[i];
      if (line.time == null || !Number.isFinite(line.time)) continue;
      if (line.time <= t) current = line;
    }
    return current;
  }

  function nextUntimedIndex(lines) {
    var list = lines || [];
    for (var i = 0; i < list.length; i++) {
      if (list[i].time == null || !Number.isFinite(list[i].time)) return i;
    }
    return -1;
  }

  function nudgeTime(seconds, delta, min, max) {
    var t = clampTime(Number(seconds) + Number(delta || 0));
    if (min != null && Number.isFinite(min) && t < min) t = min;
    if (max != null && Number.isFinite(max) && t > max) t = max;
    return t;
  }

  function countTimed(lines) {
    var n = 0;
    var list = lines || [];
    for (var i = 0; i < list.length; i++) {
      if (list[i].time != null && Number.isFinite(list[i].time)) n++;
    }
    return n;
  }

  function displayClock(seconds) {
    var t = clampTime(seconds);
    var mm = Math.floor(t / 60);
    var ss = Math.floor(t % 60);
    var cs = Math.round((t - Math.floor(t)) * 100);
    if (cs === 100) {
      ss += 1;
      cs = 0;
      if (ss === 60) {
        mm += 1;
        ss = 0;
      }
    }
    return (
      String(mm).padStart(2, "0") +
      ":" +
      String(ss).padStart(2, "0") +
      "." +
      String(cs).padStart(2, "0")
    );
  }

  return {
    formatTime: formatTime,
    parseTimestamp: parseTimestamp,
    parsePlainLyrics: parsePlainLyrics,
    looksLikeLrc: looksLikeLrc,
    parseLrc: parseLrc,
    formatLrc: formatLrc,
    lineAtTime: lineAtTime,
    nextUntimedIndex: nextUntimedIndex,
    nudgeTime: nudgeTime,
    countTimed: countTimed,
    displayClock: displayClock,
    clampTime: clampTime,
  };
});
