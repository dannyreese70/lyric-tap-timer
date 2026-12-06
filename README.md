# lyric-tap-timer

A small, free web page that makes **timed `.lrc` lyrics files**. You load a song from your computer, paste the lyrics, press Play, and tap as each line starts. The page writes a standard LRC file you can download or copy.

There is no account, no build step, and no server. Open `index.html` in a browser, or use the hosted demo. It works offline and on [GitHub Pages](https://pages.github.com/).

**Live demo:** [https://dannyreese70.github.io/lyric-tap-timer/](https://dannyreese70.github.io/lyric-tap-timer/)

![The Lyric Tap Timer page, with a song loaded, timed lyric lines, and the current line previewed along the bottom](docs/screenshot.png)

## Why I built this

I'm Danny Reese, an independent outlaw country artist who records as DANNYREESE70. I time the lyrics for my own music videos and for my live show, one line at a time, so the words sit along the bottom of the screen. I got tired of guessing at timestamps in a text file, so I built this page with help from my Grok Bot assistant, Bo. You play the song, tap when each line starts, and you get a standard `.lrc` file. I'm putting it out free for anyone who needs the same thing.

The `.lrc` files this page writes work with my other open-source tool, [lyric-line-video](https://github.com/dannyreese70/lyric-line-video), which burns those lines into a music video along the bottom of the frame.

## Privacy

**Your audio never leaves the browser.** The song is opened from a file on your computer and played locally. Lyrics you paste or import stay in the page. Nothing is uploaded, stored on a server, or tracked. There are no analytics, ads, or third-party scripts.

You can also save this folder and open `index.html` with no internet connection.

## How to use

1. Open the [live demo](https://dannyreese70.github.io/lyric-tap-timer/) or open `index.html` from this folder in your browser.
2. Choose a local audio file (MP3, WAV, OGG, or similar).
3. Paste your lyrics, one line per row, and click **Load lyrics**. Blank lines and lines starting with `#` are skipped. You can also paste an existing `.lrc` file into the same box, or use **Import .lrc**.
4. Press **Play**, then tap **Space** (or the big **Tap** button on a phone) at the moment each line starts. The current line and the next line to tap are highlighted.
5. If a tap was early or late, click that line and use **−0.1s** / **+0.1s**, or undo the last tap with **Backspace**. Click a line to jump the song to that time. **Retake from here** clears that line and every line after it so you can tap them again.
6. Play the song back to preview. The current line is shown along the bottom of the page, like a subtitle.
7. **Download .lrc** or **Copy .lrc** when you are done.

A short original sample is included in [`examples/open-highway.lrc`](examples/open-highway.lrc). On the page, **Sample lyrics** loads the same words without timings so you can try the tap flow (you still need your own audio file).

## Keyboard shortcuts

| Key | Action |
| :--- | :--- |
| <kbd>Space</kbd> | Tap the next line at the current time |
| <kbd>P</kbd> or <kbd>K</kbd> | Play or pause |
| <kbd>Backspace</kbd> | Undo the last tap |
| <kbd>[</kbd> or <kbd>,</kbd> | Nudge the selected line back 0.1 seconds |
| <kbd>]</kbd> or <kbd>.</kbd> | Nudge the selected line forward 0.1 seconds |
| <kbd>↑</kbd> / <kbd>↓</kbd> | Select the previous or next line (and seek to it) |

Shortcuts are ignored while you are typing in the lyrics box or a text field.

## LRC format

Each timed line looks like this:

```lrc
[ar:Example Artist]
[ti:Open Highway]
[00:00.80]Open highway, windows down
[00:04.20]Town lights fading in the rear
[00:08.10]One more song before the turn
```

Times are `[mm:ss.xx]` (minutes, seconds, and hundredths). Optional artist and title tags are included if you fill in those fields. You can import an existing `.lrc` file to fix timings, including files that use one or three decimal places or more than one timestamp on a line.

## Run the checks

The parse and format logic lives in `lrc.js`, which works in the browser and in Node. From this folder:

```bash
node test/lrc.test.js
```

No packages are installed.

## License

[MIT](LICENSE) — Copyright (c) 2026 Danny Reese
