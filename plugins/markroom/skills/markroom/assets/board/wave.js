/* PART wave.js · MarkRoom · by Zoke · Copyright 2026 Zoke. Free to use and to share unchanged; fixes only, no other changes (see LICENSE).
   Holds: The timeline's zoom, the sound wave under it, and the cuts.
   Needs: core, marks, input, send, video, layout
   Gives: tA, tB, tdur, tpos, isZoomed, framePx, setSpan, resetSpan, zoomAtHead, toggleSpan, keepInView, waveOn, toggleWave, drawWave, paintPast, toggleMute, stepCut */
  // ---------- the stretch of the video the timeline shows ----------
  // tA to tB, the whole video unless zoomed in. The keys zoom around the playhead, Ctrl / ⌘ + scroll around the pointer; a
  // plain scroll moves along it. The bar under the timeline shows which stretch it is: drag it, or an end of it to zoom.
  // The closest is a frame 40 px wide, and the steps get smaller on the way there.
  let tA = 0, tB = 0, spanD = 0, spanOf = "", lastSpan = null;     // spanD: the video's length when the stretch was set
  const FRAME_MAX = 40;
  const tdur = () => (cur && cur.dur) || vdur() || 1;
  const tpos = (t) => (t - tA) / (tB - tA || 1);
  const isZoomed = () => tB - tA < tdur() - 1e-3;
  const minSpan = () => Math.min(tdur(), Math.max(.2, $("#vtrack").clientWidth / FRAME_MAX / fps()));
  const framePx = () => $("#vtrack").clientWidth / ((tB - tA || 1) * fps());      // how wide one frame is on the timeline
  function setSpan(a, b) {
    const d = tdur(), s = clamp(b - a, minSpan(), d);
    tA = clamp(a, 0, d - s); tB = tA + s; spanD = d;
    if (isZoomed()) lastSpan = [tA, tB];
    $("#zbar").classList.toggle("all", !isZoomed());
    // round ends are the video's own; a stretch cut from it runs on past them, so that side is square
    $("#tline").classList.toggle("cut-a", tA > 1e-3); $("#tline").classList.toggle("cut-b", tB < d - 1e-3);
    Object.assign($("#zthumb").style, { left: tA / d * 100 + "%", width: s / d * 100 + "%" });
    drawTrack();
  }
  function resetSpan() {                                       // another file: the whole of it; the same one keeps its stretch
    const d = tdur();
    if (spanOf !== cur.id) { spanOf = cur.id; lastSpan = null; setSpan(0, d); }
    else if (tB > d || tB - tA >= spanD - 1e-3 || !(tB > tA)) setSpan(0, d); else setSpan(tA, tB);
  }
  function zoomSpan(k, t) { const s = (tB - tA) * k, at = tpos(t); setSpan(t - at * s, t - at * s + s); }
  // how far out it is: 1 with the whole video, 0 at the closest
  const farOut = () => { const m = minSpan(), all = Math.log(tdur() / m); return all > 0 ? clamp(Math.log((tB - tA) / m) / all, 0, 1) : 0; };
  function aroundHead(k) { const t = shownT(); if (t < tA || t > tB) keepInView(t); zoomSpan(k, t); }
  const zoomAtHead = (dir) => { if (VID()) aroundHead((1.18 + .3 * farOut()) ** -dir); };      // dir: 1 in, -1 out
  function toggleSpan() { if (!VID()) return; if (isZoomed()) setSpan(0, tdur()); else if (lastSpan) setSpan(...lastSpan); else aroundHead(1 / 6); }
  // the playhead left the stretch in view (playing on, a note opened, a key): the stretch goes with it
  // (a file can run a hair past the length the board has for it, and setSpan comes back here: the end counts as in view)
  function keepInView(at) {
    const t = Math.min(at, tdur());
    if (!isZoomed() || vdrag || pinDrag || (t >= tA - 1e-3 && t <= tB + 1e-3)) return;
    const s = tB - tA, a = vid.paused ? t - s / 2 : t - s * .04;
    setSpan(a, a + s);
  }
  $("#tline").addEventListener("wheel", (e) => {
    if (!VID()) return;
    const zoom = e.ctrlKey || e.metaKey; if (!zoom && !isZoomed()) return;
    e.preventDefault();
    if (zoom) zoomSpan(Math.exp(clamp(e.deltaY, -200, 200) * (.0014 + .0014 * farOut())), trackTime(e));
    else { const by = (Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY) / $("#vtrack").clientWidth * (tB - tA); setSpan(tA + by, tB + by); }
  }, { passive: false });
  {
    let g = null;
    $("#zbar").addEventListener("pointerdown", (e) => {
      if (e.button) return;
      const end = e.target.dataset.end || "", w = $("#zbar").clientWidth;
      if (!end && e.target.id !== "zthumb") { const t = (e.clientX - $("#zbar").getBoundingClientRect().left) / w * tdur(), s = tB - tA; setSpan(t - s / 2, t + s / 2); }
      g = { id: e.pointerId, x: e.clientX, a: tA, b: tB, end, w }; dragLock(true);
    });
    addEventListener("pointermove", (e) => {
      if (!g || e.pointerId !== g.id) return;
      const by = (e.clientX - g.x) / g.w * tdur(), min = minSpan();
      if (g.end === "a") setSpan(clamp(g.a + by, 0, g.b - min), g.b); else if (g.end === "b") setSpan(g.a, clamp(g.b + by, g.a + min, tdur())); else setSpan(g.a + by, g.b + by);
    });
    for (const ev of ["pointerup", "pointercancel"]) addEventListener(ev, (e) => { if (g && e.pointerId === g.id) { g = null; dragLock(false); } });
  }

  $("#zbar").addEventListener("dblclick", () => { if (VID()) setSpan(0, tdur()); });

  // ---------- the sound ----------
  // cur.wave: the loudness along the video, worked out when it is added (build_board.mjs), one character ("0" to "o") for
  // each step. Off, it gives its room to the picture. The choice is kept in this browser, for every board.
  const WAVE_KEY = "markroom:wave";
  let isWave = (() => { try { return localStorage.getItem(WAVE_KEY) !== "off"; } catch (_) { return true; } })();
  const waveOn = () => isWave && !!(cur && cur.wave);
  function toggleWave() {
    if (!VID()) return;
    if (!cur.wave) { toast("This video has no sound to show."); return; }
    isWave = !isWave; try { localStorage.setItem(WAVE_KEY, isWave ? "on" : "off"); } catch (_) {}
    drawWave(); layoutWindow();
  }
  function drawWave() {
    const box = $("#wave"), on = waveOn(), btn = $("#waveBtn");
    box.hidden = !on; btn.setAttribute("aria-pressed", String(on)); btn.hidden = !(cur && cur.wave);
    if (!on) return;
    const w = box.clientWidth, h = box.clientHeight, dpr = devicePixelRatio || 1, s = cur.wave, n = s.length, per = n / tdur(), css = getComputedStyle(box);
    if (!w) return;
    for (const [sel, name] of [["#waveAll", "--wave"], ["#wavePast", "--faint"]]) {
      const c = $(sel), g = c.getContext("2d"); c.width = w * dpr; c.height = h * dpr; g.scale(dpr, dpr); g.fillStyle = css.getPropertyValue(name).trim() || "#888";
      for (let x = 0; x < w; x += 3) {
        const a = Math.floor((tA + x / w * (tB - tA)) * per), b = Math.max(a + 1, Math.ceil((tA + (x + 3) / w * (tB - tA)) * per));
        let v = 0; for (let i = a; i < b && i < n; i++) v = Math.max(v, s.charCodeAt(i) - 48);
        const y = Math.max(1, v / 63 * (h / 2 - 1)); g.beginPath(); g.roundRect(x, h / 2 - y, 2, y * 2, 1); g.fill();
      }
    }
    const pct = (t) => tpos(t) * 100;
    $("#wmarks").innerHTML = (cur.cuts || []).filter((c) => c > tA && c < tB).map((c) => `<span class="wcut" style="left:${pct(c)}%"></span>`).join("")
      + onImage().filter((m) => m.t2 != null && m.t2 > tA && m.t < tB).map((m) => `<span class="wrng" style="left:${pct(m.t)}%;width:${pct(m.t2) - pct(m.t)}%;--c:${noteColor(m)}"></span>`).join("");
    paintPast();
  }
  const paintPast = () => { $("#wavePast").style.clipPath = `inset(0 ${100 - clamp(tpos(shownT()), 0, 1) * 100}% 0 0)`; };
  $("#waveBtn").addEventListener("click", toggleWave);
  // the sound, on or off, for every video; kept in this browser
  const MUTE_KEY = "markroom:mute"; let isMute = (() => { try { return localStorage.getItem(MUTE_KEY) === "on"; } catch (_) { return false; } })();
  const paintMute = () => $("#muteBtn").setAttribute("aria-pressed", String(isMute));
  function toggleMute() {
    isMute = !isMute; try { localStorage.setItem(MUTE_KEY, isMute ? "on" : "off"); } catch (_) {}
    vid.muted = isMute; paintMute(); if (isSolo()) toast(isMute ? "Sound off" : "Sound on");
  }
  $("#muteBtn").addEventListener("click", toggleMute);
  vid.muted = isMute; paintMute();
  const recolor = () => { if (cur && VID()) drawWave(); };        // the wave is painted, so it takes the new colours only when drawn again
  matchMedia("(prefers-color-scheme: dark)").addEventListener("change", recolor);
  new MutationObserver(recolor).observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  new ResizeObserver(() => { if (cur && VID() && !isSolo()) drawTrack(); }).observe($("#vtrack"));
  new ResizeObserver(() => { if (cur && VID() && !isSolo() && waveOn()) drawWave(); }).observe($("#wave"));

  // the cut before or after the playhead: the ones found in the picture when the video was added, and where its beats start
  function stepCut(dir) {
    if (!VID()) return;
    const f1 = 1 / fps(), t = shownT(), all = [...(cur.cuts || []), ...(cur.beats || []).map((b) => b.a)].sort((a, b) => a - b);
    const to = dir < 0 ? all.filter((c) => c < t - f1).pop() ?? 0 : all.find((c) => c > t + f1 / 2);
    if (to == null) toast(all.length ? "No cut after this point." : "No cuts were found in this video."); else seekTo(to);
  }

