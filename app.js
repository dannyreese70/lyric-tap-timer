/* Lyric Tap Timer — page logic. Relies on lrc.js (global Lrc). */
(function () {
  "use strict";

  var SAMPLE_LYRICS = [
    "Open highway, windows down",
    "Town lights fading in the rear",
    "One more song before the turn",
    "I know every dip from here",
    "Dust on the dashboard glass",
    "I'll be home by closing time",
  ].join("\n");

  var SAMPLE_TIMES = [0.8, 4.2, 8.1, 12.0, 16.4, 20.15];
  var SAMPLE_DURATION = 24;

  var state = {
    lines: [],
    meta: { ar: "", ti: "" },
    selected: -1,
    audioUrl: null,
    demo: false,
    demoTime: 8.1,
    demoPlaying: false,
    demoTimer: null,
    status: "",
    statusKind: "",
  };

  var els = {};
  var audio = new Audio();
  audio.preload = "auto";

  function $(id) {
    return document.getElementById(id);
  }

  function isTypingTarget(el) {
    if (!el) return false;
    var tag = (el.tagName || "").toLowerCase();
    return tag === "input" || tag === "textarea" || tag === "select" || el.isContentEditable;
  }

  function setStatus(msg, kind) {
    state.status = msg || "";
    state.statusKind = kind || "";
    if (els.status) {
      els.status.textContent = state.status;
      els.status.className = "status" + (kind ? " status-" + kind : "");
    }
  }

  function duration() {
    if (state.demo && !(audio.duration > 0)) return SAMPLE_DURATION;
    return audio.duration > 0 && isFinite(audio.duration) ? audio.duration : 0;
  }

  function currentTime() {
    if (state.demo && !(audio.duration > 0)) return state.demoTime;
    return audio.currentTime || 0;
  }

  function setCurrentTime(t) {
    t = Lrc.clampTime(t);
    var d = duration();
    if (d && t > d) t = d;
    if (state.demo && !(audio.duration > 0)) {
      state.demoTime = t;
      return;
    }
    try {
      audio.currentTime = t;
    } catch (err) {
      /* ignore seek errors on empty audio */
    }
  }

  function isPlaying() {
    if (state.demo && !(audio.duration > 0)) return state.demoPlaying;
    return !audio.paused;
  }

  function neighborBounds(index) {
    var min = 0;
    var max = duration() || Infinity;
    var prev = index - 1;
    var next = index + 1;
    if (prev >= 0 && state.lines[prev] && isFinite(state.lines[prev].time)) {
      min = state.lines[prev].time;
    }
    if (next < state.lines.length && state.lines[next] && isFinite(state.lines[next].time)) {
      max = state.lines[next].time;
    }
    return { min: min, max: max };
  }

  function loadLinesFromText(text, asLrc) {
    var parsed;
    if (asLrc || Lrc.looksLikeLrc(text)) {
      parsed = Lrc.parseLrc(text);
      if (parsed.meta.ar && !state.meta.ar) state.meta.ar = parsed.meta.ar;
      if (parsed.meta.ti && !state.meta.ti) state.meta.ti = parsed.meta.ti;
      if (els.artist && state.meta.ar) els.artist.value = state.meta.ar;
      if (els.title && state.meta.ti) els.title.value = state.meta.ti;
      state.lines = parsed.lines.map(function (l) {
        return { time: l.time, text: l.text };
      });
    } else {
      state.lines = Lrc.parsePlainLyrics(text);
    }
    state.selected = state.lines.length ? 0 : -1;
    var timed = Lrc.countTimed(state.lines);
    if (!state.lines.length) {
      setStatus("Paste some lyrics first (one line per row).", "warn");
    } else if (timed === 0) {
      setStatus(state.lines.length + " lines loaded. Press Play, then tap Space as each line starts.", "ok");
    } else if (timed < state.lines.length) {
      setStatus(timed + " of " + state.lines.length + " lines already have times. You can keep tapping or fix them.", "ok");
    } else {
      setStatus("All " + state.lines.length + " lines are timed. Replay to preview, or nudge a line to fix it.", "ok");
    }
    render();
  }

  function syncMetaFromInputs() {
    state.meta.ar = (els.artist && els.artist.value.trim()) || "";
    state.meta.ti = (els.title && els.title.value.trim()) || "";
  }

  function exportText() {
    syncMetaFromInputs();
    return Lrc.formatLrc(state.lines, state.meta);
  }

  function downloadLrc() {
    if (!state.lines.length) {
      setStatus("Load lyrics before exporting.", "warn");
      return;
    }
    var timed = Lrc.countTimed(state.lines);
    if (!timed) {
      setStatus("Tap some line times before exporting.", "warn");
      return;
    }
    var text = exportText();
    var name = (state.meta.ti || "lyrics").replace(/[\\/:*?"<>|]+/g, " ").trim() || "lyrics";
    var blob = new Blob([text], { type: "text/plain;charset=utf-8" });
    var url = URL.createObjectURL(blob);
    var a = document.createElement("a");
    a.href = url;
    a.download = name + ".lrc";
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () {
      URL.revokeObjectURL(url);
    }, 1000);
    var missing = state.lines.length - timed;
    setStatus(
      "Downloaded " + name + ".lrc" + (missing ? " (" + missing + " untimed lines included without a stamp)" : "") + ".",
      "ok"
    );
  }

  function copyLrc() {
    if (!state.lines.length) {
      setStatus("Load lyrics before copying.", "warn");
      return;
    }
    var text = exportText();
    function ok() {
      setStatus("Copied .lrc to the clipboard.", "ok");
    }
    function fallback() {
      var ta = document.createElement("textarea");
      ta.value = text;
      ta.setAttribute("readonly", "");
      ta.style.position = "fixed";
      ta.style.left = "-9999px";
      document.body.appendChild(ta);
      ta.select();
      try {
        if (document.execCommand("copy")) ok();
        else setStatus("Could not copy. Download the file instead.", "warn");
      } catch (err) {
        setStatus("Could not copy. Download the file instead.", "warn");
      }
      ta.remove();
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(ok).catch(fallback);
    } else {
      fallback();
    }
  }

  function tap() {
    if (!state.lines.length) {
      setStatus("Load lyrics first.", "warn");
      return;
    }
    var idx = Lrc.nextUntimedIndex(state.lines);
    if (idx < 0) {
      setStatus("Every line is already timed. Undo or click a line and use Retake from here.", "warn");
      return;
    }
    var t = currentTime();
    var bounds = neighborBounds(idx);
    if (t < bounds.min) t = bounds.min;
    if (isFinite(bounds.max) && t > bounds.max) t = bounds.max;
    state.lines[idx].time = t;
    state.selected = idx;
    var next = Lrc.nextUntimedIndex(state.lines);
    if (next < 0) {
      setStatus("All lines timed. Replay to preview, or nudge a line if one is early or late.", "ok");
    } else {
      setStatus("Line " + (idx + 1) + " at " + Lrc.displayClock(t) + ". Next: “" + state.lines[next].text + "”", "ok");
    }
    render();
  }

  function undo() {
    var last = -1;
    for (var i = 0; i < state.lines.length; i++) {
      if (state.lines[i].time != null && isFinite(state.lines[i].time)) last = i;
    }
    if (last < 0) {
      setStatus("Nothing to undo.", "warn");
      return;
    }
    var cleared = state.lines[last];
    cleared.time = null;
    state.selected = last;
    setStatus("Undid “" + cleared.text + "”. Tap again when that line starts.", "ok");
    render();
  }

  function nudge(delta) {
    var i = state.selected;
    if (i < 0 || !state.lines[i] || state.lines[i].time == null) {
      setStatus("Select a timed line first, then nudge it.", "warn");
      return;
    }
    var bounds = neighborBounds(i);
    var next = Lrc.nudgeTime(state.lines[i].time, delta, bounds.min, bounds.max === Infinity ? null : bounds.max);
    state.lines[i].time = next;
    setCurrentTime(next);
    setStatus("Line " + (i + 1) + " moved to " + Lrc.displayClock(next) + ".", "ok");
    render();
  }

  function retakeFromSelected() {
    var i = state.selected;
    if (i < 0 || !state.lines[i]) {
      setStatus("Click the line you want to start over from.", "warn");
      return;
    }
    for (var j = i; j < state.lines.length; j++) state.lines[j].time = null;
    if (state.lines[i] && i > 0 && state.lines[i - 1].time != null) {
      setCurrentTime(state.lines[i - 1].time);
    }
    setStatus("Cleared times from line " + (i + 1) + " onward. Play and tap when that line starts.", "ok");
    render();
  }

  function selectLine(index, seek) {
    if (index < 0 || index >= state.lines.length) return;
    state.selected = index;
    if (seek && state.lines[index].time != null) setCurrentTime(state.lines[index].time);
    render();
  }

  function togglePlay() {
    if (state.demo && !(audio.src && audio.duration > 0)) {
      state.demoPlaying = !state.demoPlaying;
      if (state.demoPlaying) startDemoClock();
      else stopDemoClock();
      render();
      return;
    }
    if (!audio.src) {
      setStatus("Choose a local audio file first. It stays in this browser and is never uploaded.", "warn");
      return;
    }
    if (audio.paused) {
      var p = audio.play();
      if (p && p.catch) {
        p.catch(function () {
          setStatus("Could not play that file. Try another audio format (MP3, WAV, or OGG).", "warn");
        });
      }
    } else {
      audio.pause();
    }
  }

  function startDemoClock() {
    stopDemoClock();
    var last = performance.now();
    function tick(now) {
      if (!state.demoPlaying) return;
      var dt = (now - last) / 1000;
      last = now;
      state.demoTime += dt;
      if (state.demoTime >= SAMPLE_DURATION) {
        state.demoTime = SAMPLE_DURATION;
        state.demoPlaying = false;
        render();
        return;
      }
      renderChrome();
      state.demoTimer = requestAnimationFrame(tick);
    }
    state.demoTimer = requestAnimationFrame(tick);
  }

  function stopDemoClock() {
    if (state.demoTimer) {
      cancelAnimationFrame(state.demoTimer);
      state.demoTimer = null;
    }
  }

  function onAudioFile(file) {
    if (!file) return;
    if (state.audioUrl) URL.revokeObjectURL(state.audioUrl);
    state.audioUrl = URL.createObjectURL(file);
    state.demo = false;
    state.demoPlaying = false;
    stopDemoClock();
    audio.src = state.audioUrl;
    audio.load();
    if (els.fileName) els.fileName.textContent = file.name;
    if (!state.meta.ti && els.title && !els.title.value) {
      var base = file.name.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " ").trim();
      els.title.value = base;
      state.meta.ti = base;
    }
    setStatus("Loaded “" + file.name + "” on this device only. Audio is not uploaded.", "ok");
    render();
  }

  function onLrcFile(file) {
    if (!file) return;
    var reader = new FileReader();
    reader.onload = function () {
      var text = String(reader.result || "");
      if (els.lyrics) els.lyrics.value = text;
      loadLinesFromText(text, true);
      if (!state.meta.ti && file.name) {
        var base = file.name.replace(/\.lrc$/i, "");
        if (els.title && !els.title.value) {
          els.title.value = base;
          state.meta.ti = base;
        }
      }
    };
    reader.onerror = function () {
      setStatus("Could not read that file.", "warn");
    };
    reader.readAsText(file);
  }

  function renderChrome() {
    var t = currentTime();
    var d = duration();
    if (els.clock) els.clock.textContent = Lrc.displayClock(t) + (d ? " / " + Lrc.displayClock(d) : "");
    if (els.seek) {
      els.seek.max = d ? String(d) : "0";
      els.seek.value = String(t);
      els.seek.disabled = !d;
    }
    if (els.playBtn) {
      els.playBtn.textContent = isPlaying() ? "Pause" : "Play";
      els.playBtn.setAttribute("aria-pressed", isPlaying() ? "true" : "false");
    }
    var current = Lrc.lineAtTime(state.lines, t);
    if (els.subtitle) {
      els.subtitle.textContent = current ? current.text : "";
      els.subtitle.classList.toggle("empty", !current);
    }
    highlightPlayingLine(t);
  }

  function highlightPlayingLine(t) {
    var nextTap = Lrc.nextUntimedIndex(state.lines);
    var current = Lrc.lineAtTime(state.lines, t);
    var nodes = els.list ? els.list.querySelectorAll(".line") : [];
    for (var i = 0; i < nodes.length; i++) {
      var node = nodes[i];
      var idx = Number(node.getAttribute("data-index"));
      var line = state.lines[idx];
      node.classList.toggle("is-selected", idx === state.selected);
      node.classList.toggle("is-next", nextTap === idx);
      var isCurrent = !!(current && line && line.time != null && current.time === line.time && current.text === line.text && line === current);
      if (!isCurrent && current && line) {
        isCurrent = current === line;
      }
      node.classList.toggle("is-current", isCurrent);
    }
  }

  function renderList() {
    if (!els.list) return;
    if (!state.lines.length) {
      els.list.innerHTML = '<p class="list-empty">Load lyrics to see them here. The next line to tap will be highlighted.</p>';
      return;
    }
    var nextTap = Lrc.nextUntimedIndex(state.lines);
    var playing = Lrc.lineAtTime(state.lines, currentTime());
    var html = "";
    for (var i = 0; i < state.lines.length; i++) {
      var line = state.lines[i];
      var classes = "line";
      if (i === state.selected) classes += " is-selected";
      if (i === nextTap) classes += " is-next";
      if (playing && line === playing) classes += " is-current";
      var timeLabel = line.time != null && isFinite(line.time) ? Lrc.formatTime(line.time) : "—";
      html +=
        '<button type="button" class="' +
        classes +
        '" data-index="' +
        i +
        '" aria-current="' +
        (i === state.selected ? "true" : "false") +
        '">' +
        '<span class="line-num">' +
        (i + 1) +
        "</span>" +
        '<span class="line-time">' +
        escapeHtml(timeLabel) +
        "</span>" +
        '<span class="line-text">' +
        escapeHtml(line.text) +
        "</span>" +
        "</button>";
    }
    els.list.innerHTML = html;
  }

  function escapeHtml(s) {
    return String(s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function renderProgress() {
    if (!els.progress) return;
    var n = state.lines.length;
    var t = Lrc.countTimed(state.lines);
    els.progress.textContent = n ? t + " / " + n + " timed" : "No lines yet";
  }

  function render() {
    renderList();
    renderProgress();
    renderChrome();
  }

  function bind() {
    els.audioInput = $("audio-file");
    els.lrcInput = $("lrc-file");
    els.fileName = $("file-name");
    els.lyrics = $("lyrics");
    els.artist = $("artist");
    els.title = $("title");
    els.loadLyrics = $("load-lyrics");
    els.sample = $("load-sample");
    els.playBtn = $("play-btn");
    els.tapBtn = $("tap-btn");
    els.undoBtn = $("undo-btn");
    els.nudgeBack = $("nudge-back");
    els.nudgeFwd = $("nudge-fwd");
    els.retakeBtn = $("retake-btn");
    els.downloadBtn = $("download-btn");
    els.copyBtn = $("copy-btn");
    els.clock = $("clock");
    els.seek = $("seek");
    els.list = $("line-list");
    els.subtitle = $("subtitle");
    els.status = $("status");
    els.progress = $("progress");
    els.importBtn = $("import-btn");

    if (els.audioInput) {
      els.audioInput.addEventListener("change", function (e) {
        var file = e.target.files && e.target.files[0];
        onAudioFile(file);
      });
    }
    if (els.lrcInput) {
      els.lrcInput.addEventListener("change", function (e) {
        var file = e.target.files && e.target.files[0];
        onLrcFile(file);
        e.target.value = "";
      });
    }
    if (els.importBtn) {
      els.importBtn.addEventListener("click", function () {
        if (els.lrcInput) els.lrcInput.click();
      });
    }
    if (els.loadLyrics) {
      els.loadLyrics.addEventListener("click", function () {
        loadLinesFromText(els.lyrics ? els.lyrics.value : "", false);
      });
    }
    if (els.sample) {
      els.sample.addEventListener("click", function () {
        if (els.lyrics) els.lyrics.value = SAMPLE_LYRICS;
        if (els.title && !els.title.value) els.title.value = "Open Highway";
        if (els.artist && !els.artist.value) els.artist.value = "Example Artist";
        state.meta.ti = els.title ? els.title.value : "Open Highway";
        state.meta.ar = els.artist ? els.artist.value : "Example Artist";
        loadLinesFromText(SAMPLE_LYRICS, false);
      });
    }
    if (els.playBtn) els.playBtn.addEventListener("click", togglePlay);
    if (els.tapBtn) els.tapBtn.addEventListener("click", tap);
    if (els.undoBtn) els.undoBtn.addEventListener("click", undo);
    if (els.nudgeBack) els.nudgeBack.addEventListener("click", function () { nudge(-0.1); });
    if (els.nudgeFwd) els.nudgeFwd.addEventListener("click", function () { nudge(0.1); });
    if (els.retakeBtn) els.retakeBtn.addEventListener("click", retakeFromSelected);
    if (els.downloadBtn) els.downloadBtn.addEventListener("click", downloadLrc);
    if (els.copyBtn) els.copyBtn.addEventListener("click", copyLrc);
    if (els.artist) els.artist.addEventListener("input", syncMetaFromInputs);
    if (els.title) els.title.addEventListener("input", syncMetaFromInputs);

    if (els.seek) {
      els.seek.addEventListener("input", function () {
        setCurrentTime(Number(els.seek.value) || 0);
        renderChrome();
      });
    }

    if (els.list) {
      els.list.addEventListener("click", function (e) {
        var btn = e.target.closest(".line");
        if (!btn) return;
        selectLine(Number(btn.getAttribute("data-index")), true);
      });
    }

    audio.addEventListener("timeupdate", renderChrome);
    audio.addEventListener("play", renderChrome);
    audio.addEventListener("pause", renderChrome);
    audio.addEventListener("loadedmetadata", renderChrome);
    audio.addEventListener("ended", function () {
      renderChrome();
    });

    document.addEventListener("keydown", function (e) {
      if (isTypingTarget(e.target)) return;
      if (e.key === " " || e.code === "Space") {
        e.preventDefault();
        tap();
        return;
      }
      if (e.key === "Backspace") {
        e.preventDefault();
        undo();
        return;
      }
      if (e.key === "p" || e.key === "P" || e.key === "k" || e.key === "K") {
        e.preventDefault();
        togglePlay();
        return;
      }
      if (e.key === "[" || e.key === ",") {
        e.preventDefault();
        nudge(-0.1);
        return;
      }
      if (e.key === "]" || e.key === ".") {
        e.preventDefault();
        nudge(0.1);
        return;
      }
      if (e.key === "ArrowUp") {
        e.preventDefault();
        if (state.selected > 0) selectLine(state.selected - 1, true);
        return;
      }
      if (e.key === "ArrowDown") {
        e.preventDefault();
        if (state.selected < state.lines.length - 1) selectLine(state.selected + 1, true);
      }
    });
  }

  function loadDemo() {
    state.demo = true;
    state.demoTime = 8.1;
    state.demoPlaying = false;
    if (els.lyrics) els.lyrics.value = SAMPLE_LYRICS;
    if (els.title) els.title.value = "Open Highway";
    if (els.artist) els.artist.value = "Example Artist";
    if (els.fileName) els.fileName.textContent = "Sample preview (no audio file)";
    state.meta = { ar: "Example Artist", ti: "Open Highway" };
    state.lines = SAMPLE_LYRICS.split("\n").map(function (text, i) {
      return { time: SAMPLE_TIMES[i], text: text };
    });
    state.selected = 2;
    setStatus("Sample preview. Choose your own audio and lyrics to time a real song — nothing is uploaded.", "ok");
    render();
  }

  function init() {
    bind();
    if (els.lyrics && !els.lyrics.value) els.lyrics.placeholder = SAMPLE_LYRICS;
    var params = new URLSearchParams(location.search);
    if (params.get("demo") === "1" || params.get("demo") === "true") {
      loadDemo();
    } else {
      setStatus("Choose a local audio file and paste your lyrics to start. Audio never leaves this browser.", "");
      render();
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
