#!/usr/bin/env node
"use strict";

var path = require("path");
var Lrc = require(path.join(__dirname, "..", "lrc.js"));

var failed = 0;
var passed = 0;

function assertEqual(name, actual, expected) {
  var a = actual;
  var e = expected;
  if (typeof a === "number" && typeof e === "number") {
    if (Math.abs(a - e) > 1e-9) {
      failed++;
      console.error("FAIL " + name + ": got " + a + ", expected " + e);
      return;
    }
  } else if (a !== e) {
    failed++;
    console.error("FAIL " + name + ":\n  got:      " + JSON.stringify(a) + "\n  expected: " + JSON.stringify(e));
    return;
  }
  passed++;
  console.log("ok   " + name);
}

function assert(name, cond, detail) {
  if (!cond) {
    failed++;
    console.error("FAIL " + name + (detail ? ": " + detail : ""));
    return;
  }
  passed++;
  console.log("ok   " + name);
}

// formatTime
assertEqual("format 0", Lrc.formatTime(0), "[00:00.00]");
assertEqual("format 1.5", Lrc.formatTime(1.5), "[00:01.50]");
assertEqual("format 9.1", Lrc.formatTime(9.1), "[00:09.10]");
assertEqual("format 61.259 rounds", Lrc.formatTime(61.259), "[01:01.26]");
assertEqual("format 59.995 rolls to next minute", Lrc.formatTime(59.995), "[01:00.00]");
assertEqual("format 125.04", Lrc.formatTime(125.04), "[02:05.04]");
assertEqual("format negative clamps", Lrc.formatTime(-3), "[00:00.00]");
assertEqual("format NaN clamps", Lrc.formatTime(NaN), "[00:00.00]");

// parseTimestamp
assertEqual("parse 00:00.00", Lrc.parseTimestamp("00:00.00"), 0);
assertEqual("parse 00:01.50", Lrc.parseTimestamp("00:01.50"), 1.5);
assertEqual("parse 1:01.26", Lrc.parseTimestamp("1:01.26"), 61.26);
assertEqual("parse one decimal", Lrc.parseTimestamp("00:00.5"), 0.5);
assertEqual("parse millis", Lrc.parseTimestamp("00:00.500"), 0.5);
assertEqual("parse no fraction", Lrc.parseTimestamp("00:09"), 9);
assertEqual("parse invalid sec", Lrc.parseTimestamp("00:61.00"), null);
assertEqual("parse junk", Lrc.parseTimestamp("hello"), null);

// displayClock
assertEqual("clock 0", Lrc.displayClock(0), "00:00.00");
assertEqual("clock 8.1", Lrc.displayClock(8.1), "00:08.10");

// parsePlainLyrics
var plain = Lrc.parsePlainLyrics(
  "\uFEFF# a comment\n\nOpen highway, windows down\nTown lights fading in the rear\n  \nOne more song before the turn\n"
);
assertEqual("plain count", plain.length, 3);
assertEqual("plain first text", plain[0].text, "Open highway, windows down");
assertEqual("plain first time", plain[0].time, null);

// looksLikeLrc
assert("detects lrc", Lrc.looksLikeLrc("[00:00.80]Open highway, windows down"));
assert("plain is not lrc", !Lrc.looksLikeLrc("Open highway, windows down\nTown lights fading"));

// parseLrc + formatLrc roundtrip
var src =
  "[ar:Example Artist]\n" +
  "[ti:Open Highway]\n" +
  "[al:lyric-tap-timer sample]\n" +
  "[00:00.80]Open highway, windows down\n" +
  "[00:04.20]Town lights fading in the rear\n" +
  "[00:08.10]One more song before the turn\n" +
  "[00:12.00]I know every dip from here\n" +
  "[00:16.40]Dust on the dashboard glass\n" +
  "[00:20.15]I'll be home by closing time\n";

var parsed = Lrc.parseLrc(src);
assertEqual("meta ar", parsed.meta.ar, "Example Artist");
assertEqual("meta ti", parsed.meta.ti, "Open Highway");
assertEqual("meta al", parsed.meta.al, "lyric-tap-timer sample");
assertEqual("line count", parsed.lines.length, 6);
assertEqual("first time", parsed.lines[0].time, 0.8);
assertEqual("first text", parsed.lines[0].text, "Open highway, windows down");
assertEqual("last time", parsed.lines[5].time, 20.15);
assertEqual("last text", parsed.lines[5].text, "I'll be home by closing time");

var formatted = Lrc.formatLrc(parsed.lines, parsed.meta);
var reparsed = Lrc.parseLrc(formatted);
assertEqual("roundtrip line count", reparsed.lines.length, 6);
assertEqual("roundtrip first tag", Lrc.formatTime(reparsed.lines[0].time), "[00:00.80]");
assertEqual("roundtrip last tag", Lrc.formatTime(reparsed.lines[5].time), "[00:20.15]");
assertEqual("roundtrip ti", reparsed.meta.ti, "Open Highway");
assert(
  "formatted starts with meta then first line",
  formatted.indexOf("[ar:Example Artist]\n[ti:Open Highway]\n") === 0 &&
    formatted.indexOf("[00:00.80]Open highway, windows down") !== -1,
  formatted
);
assert("formatted ends with newline", formatted.charAt(formatted.length - 1) === "\n");

// multiple timestamps on one line
var multi = Lrc.parseLrc("[00:01.00][00:15.50]Same chorus line\n");
assertEqual("multi count", multi.lines.length, 2);
assertEqual("multi t0", multi.lines[0].time, 1);
assertEqual("multi t1", multi.lines[1].time, 15.5);
assertEqual("multi text0", multi.lines[0].text, "Same chorus line");
assertEqual("multi text1", multi.lines[1].text, "Same chorus line");

// sort out-of-order times
var shuffled = Lrc.parseLrc("[00:10.00]Second\n[00:02.00]First\n");
assertEqual("sorted first", shuffled.lines[0].text, "First");
assertEqual("sorted second", shuffled.lines[1].text, "Second");

// unknown meta ignored, untimed lines kept
var mixed = Lrc.parseLrc("[id:abc]\n[00:01.00]Timed line\nA leftover line\n");
assertEqual("mixed count", mixed.lines.length, 2);
assertEqual("timed stays first after sort", mixed.lines[0].text, "Timed line");
assertEqual("untimed goes last", mixed.lines[1].text, "A leftover line");
assertEqual("untimed has null time", mixed.lines[1].time, null);

// lineAtTime
var timed = parsed.lines;
assertEqual("before first is null", Lrc.lineAtTime(timed, 0), null);
assertEqual("at first start", Lrc.lineAtTime(timed, 0.8).text, "Open highway, windows down");
assertEqual("between 1 and 2", Lrc.lineAtTime(timed, 3.0).text, "Open highway, windows down");
assertEqual("at second start", Lrc.lineAtTime(timed, 4.2).text, "Town lights fading in the rear");
assertEqual("after last", Lrc.lineAtTime(timed, 99).text, "I'll be home by closing time");

// nextUntimedIndex / countTimed
assertEqual("all timed -> -1", Lrc.nextUntimedIndex(timed), -1);
assertEqual("count timed", Lrc.countTimed(timed), 6);
var partial = [
  { time: 1, text: "A" },
  { time: null, text: "B" },
  { time: null, text: "C" },
];
assertEqual("next untimed is 1", Lrc.nextUntimedIndex(partial), 1);
assertEqual("count partial", Lrc.countTimed(partial), 1);

// nudge
assertEqual("nudge +0.1", Lrc.nudgeTime(4.2, 0.1), 4.3);
assertEqual("nudge -0.1", Lrc.nudgeTime(4.2, -0.1), 4.1);
assertEqual("nudge clamp 0", Lrc.nudgeTime(0.05, -0.1), 0);
assertEqual("nudge clamp min neighbor", Lrc.nudgeTime(4.2, -1, 4.0, 8.0), 4.0);
assertEqual("nudge clamp max neighbor", Lrc.nudgeTime(4.2, 9, 4.0, 8.0), 8.0);

// BOM and CRLF
var crlf = Lrc.parseLrc("\uFEFF[ar:X]\r\n[00:00.00]Hello\r\n");
assertEqual("crlf meta", crlf.meta.ar, "X");
assertEqual("crlf text", crlf.lines[0].text, "Hello");

console.log("");
console.log(passed + " passed, " + failed + " failed");
process.exit(failed ? 1 : 0);
