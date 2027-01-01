/* ============================================================
   technopriest.net / game.js : "Pull the cable"
   The page itself is the playing field. Its words and blocks
   come loose and fly away as packets, the sysadmin catches them
   and they snap back. Six hops, one per section, like traceroute.
   Loaded only after a click, see main.js. On the way out the
   page is put back exactly as it was.
   ============================================================ */

(function () {
  var HOPS = [
    { at: '.hero', name: 'hero', packets: 8 },
    { at: '#about', name: 'about', packets: 10 },
    { at: '#skills', name: 'skills', packets: 12 },
    { at: '#iac', name: 'infrastructure', packets: 14, backup: true },
    { at: '#projects', name: 'projects', packets: 16 },
    { at: '#contact', name: 'contact', packets: 18, backup: true }
  ];
  var MAX_HOLES = 12;
  var BLOCKS = '.cta .btn, .icon img, .term, .path li, .flow li, .tiles div, .proj-card, .links a';
  var TEXT_IN = 'h1, h2, h3, p, dt, dd, footer';
  var FALLING = 'h1, h2, h3, .top, .hero p, .icon, .term, .about p, .path li, .skills dl div, .sub, .flow li, .tiles div, .proj-card, .links a, footer span';
  var BEST_KEY = 'pull-the-cable:best';
  var calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  var root = document.documentElement;

  var ui, els, opener, run = 0;   // run changes on every start and exit, old timers see it and stop
  var s = null;                   // state of the current game

  /* ---------- page pieces ---------- */
  function topOf(el) { return el.getBoundingClientRect().top + scrollY; }

  function inField(r) {
    return r.width > 8 && r.height > 8 && r.left >= 0 && r.right <= innerWidth + 1 &&
      r.top > 64 && r.top + r.height / 2 < innerHeight - 170;
  }

  function busy(el) { return el.closest('.pkt, .hole') || el.querySelector('.pkt, .hole'); }

  function pickBlock() {
    var all = [].filter.call(document.querySelectorAll(BLOCKS), function (el) {
      return !busy(el) && inField(el.getBoundingClientRect());
    });
    return all[Math.floor(Math.random() * all.length)];
  }

  function pickWord() {
    var walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT), range = document.createRange(), found = [], node;
    while ((node = walker.nextNode())) {
      var parent = node.parentElement;
      if (!parent.closest(TEXT_IN) || parent.closest('a, button, .term, .path, .flow, .tiles, .cable, .pkt, .hole')) continue;
      var words = /\S{3,}/g, m;
      while ((m = words.exec(node.data))) {
        range.setStart(node, m.index);
        range.setEnd(node, m.index + m[0].length);
        if (inField(range.getBoundingClientRect())) found.push([node, m.index, m[0].length]);
      }
    }
    var w = found[Math.floor(Math.random() * found.length)];
    if (!w) return null;
    if (w[0].parentElement.localName === 'x-packet') return w[0].parentElement;
    // the only change to the markup: one word gets a wrapper, restore() takes it off
    var text = w[0].splitText(w[1]), el = document.createElement('x-packet');
    text.splitText(w[2]);
    text.replaceWith(el);
    el.append(text);
    return el;
  }

  function measure(p) {
    p.el.style.transform = '';
    var r = p.el.getBoundingClientRect();
    p.ox = r.left + r.width / 2;
    p.oy = r.top + scrollY + r.height / 2;
    p.scale = Math.min(r.height < 34 ? 1.25 : 1, 170 / r.width, 84 / r.height);
    p.half = r.width * p.scale / 2;
  }

  function restore() {
    document.querySelectorAll('.pkt, .hole, .home').forEach(function (el) {
      el.classList.remove('pkt', 'hole', 'home');
      el.style.transform = '';
    });
    document.querySelectorAll('x-packet').forEach(function (el) {
      var parent = el.parentNode;
      el.replaceWith(el.firstChild);
      parent.normalize();
    });
    document.querySelectorAll('[style=""]').forEach(function (el) { el.removeAttribute('style'); });
    document.querySelectorAll('[class=""]').forEach(function (el) { el.removeAttribute('class'); });
    if (s) s.falls.forEach(function (a) { a.cancel(); });
  }

  /* ---------- launching ---------- */
  function flight() { return Math.max(1.55, 2.7 - s.hop * 0.2); }
  function interval() { return Math.max(0.52, 1.05 - s.hop * 0.1); }
  function lineY() { return innerHeight - 92; }

  function landing(x) {
    // always within reach of the previous one
    var reach = Math.min(460, innerWidth * 0.62), edge = 40;
    var to = x + (Math.random() - 0.5) * 220;
    to = Math.max(s.lastLand - reach, Math.min(s.lastLand + reach, to));
    return (s.lastLand = Math.max(edge, Math.min(innerWidth - edge, to)));
  }

  function launchPiece() {
    var el = (Math.random() < 0.34 && pickBlock()) || pickWord() || pickBlock();
    if (!el) return;
    var p = { kind: 'piece', el: el, state: 'loose', t: 0, T: flight() };
    el.classList.remove('home');
    measure(p);
    el.classList.add('pkt');
    p.x = p.x0 = p.ox;
    p.y = p.y0 = p.oy - scrollY;
    p.x1 = landing(p.x);
    // a small hop up, then down to the tray in exactly T seconds
    var rise = Math.max(0, Math.min(p.y0 - 90, 130)), drop = lineY() - p.y0;
    p.g = Math.pow((Math.sqrt(2 * rise) + Math.sqrt(2 * (rise + drop))) / p.T, 2);
    p.v = -Math.sqrt(2 * p.g * rise);
    p.spin = (Math.random() - 0.5) * 24;
    s.sent++;
    s.flying.push(p);
  }

  function launchExtra(kind) {
    var el = document.createElement('div'), x, tries = 0;
    el.className = 'extra ' + kind;
    el.textContent = kind === 'worm' ? 'worm' : 'backup.tar';
    ui.append(el);
    do { x = 50 + Math.random() * (innerWidth - 100); } while (Math.abs(x - s.lastLand) < 110 && tries++ < 20);
    s.flying.push({ kind: kind, el: el, x: x, y: -30, speed: (lineY() + 30) / (flight() + 0.5), half: kind === 'worm' ? 34 : 54 });
  }

  /* ---------- what happens to them ---------- */
  function hole(el) {
    el.classList.remove('pkt', 'home');
    el.style.transform = '';
    el.classList.add('hole');
    s.holes.push(el);
  }

  function say(text, x, kind) {
    var n = document.createElement('div');
    n.className = 'say ' + (kind || '');
    n.textContent = text;
    n.style.left = Math.max(90, Math.min(innerWidth - 90, x)) + 'px';
    n.style.top = lineY() - 30 + 'px';
    ui.append(n);
    setTimeout(function () { n.remove(); }, 1100);
  }

  function sendHome(p) {
    p.state = 'home';
    p.t = 0;
    p.x0 = p.x;
    p.y0 = p.y;
  }

  function caught(p) {
    if (p.kind === 'piece') {
      s.received++;
      els.tray.animate([{ transform: 'scaleX(1.12)' }, { transform: 'none' }], 160);
      return sendHome(p);
    }
    p.el.remove();
    p.gone = true;
    if (p.kind === 'worm') {
      var eaten = [pickWord(), pickWord()].filter(function (el, i, a) { return el && a.indexOf(el) === i; });
      eaten.forEach(hole);
      say('the worm ate ' + eaten.length + ' words', p.x, 'bad');
    } else {
      say(s.holes.length ? 'restored from backup' : 'backup verified', p.x, 'good');
      heal();
    }
  }

  function heal() {
    s.holes.forEach(function (el) {
      el.classList.remove('hole');
      settle(el);
    });
    s.holes = [];
  }

  function settle(el) {
    el.classList.add('home');
    setTimeout(function () { el.classList.remove('home'); if (!el.className) el.removeAttribute('class'); }, 600);
  }

  function lost(p) {
    p.gone = true;
    if (p.kind !== 'piece') return p.el.remove();
    hole(p.el);
    say('packet lost', p.x, 'bad');
  }

  /* ---------- the loop ---------- */
  function move(p, dt) {
    if (p.kind !== 'piece') {
      var was = p.y;
      p.y += p.speed * dt;
      p.el.style.transform = 'translate(' + p.x + 'px,' + p.y + 'px) translate(-50%,-50%)';
      return land(p, was);
    }
    p.t += dt;
    if (p.state === 'loose') {
      // shakes for a moment before it breaks off
      var shake = calm ? 0 : Math.sin(p.t * 70) * 3;
      p.el.style.transform = 'translateX(' + shake + 'px)';
      if (p.t > 0.4) { p.state = 'fly'; p.t = 0; }
      return;
    }
    if (p.state === 'home') {
      var k = Math.min(1, p.t / 0.3), e = 1 - Math.pow(1 - k, 3);
      p.x = p.x0 + (p.ox - p.x0) * e;
      p.y = p.y0 + (p.oy - scrollY - p.y0) * e;
      place(p, p.scale + (1 - p.scale) * e, 0);
      if (k === 1) {
        p.el.classList.remove('pkt');
        p.el.style.transform = '';
        settle(p.el);
        p.gone = true;
      }
      return;
    }
    var before = p.y, grow = Math.min(1, p.t / 0.35);
    p.x = p.x0 + (p.x1 - p.x0) * Math.min(1, p.t / p.T);
    p.y = p.y0 + p.v * p.t + p.g * p.t * p.t / 2;
    place(p, 1 + (p.scale - 1) * grow, calm ? 0 : p.spin * Math.min(1, p.t / p.T));
    land(p, before);
  }

  function place(p, scale, angle) {
    p.el.style.transform = 'translate(' + (p.x - p.ox) + 'px,' + (p.y - p.oy + scrollY) + 'px) scale(' + scale + ') rotate(' + angle + 'deg)';
  }

  function land(p, before) {
    var y = lineY();
    if (before <= y + 6 && p.y >= y - 14 && Math.abs(p.x - s.x) < s.half + p.half * 0.6) caught(p);
    else if (p.y > innerHeight + 50) lost(p);
  }

  function glitch(dt) {
    var g = s.holes.length / MAX_HOLES;
    root.style.setProperty('--glitch', calm ? 0 : g.toFixed(2));
    if (calm || g < 0.3) return;
    s.nextGlitch -= dt;
    if (s.nextGlitch > 0) return;
    s.nextGlitch = 2.6 - g * 1.5 + Math.random();   // never more than one a second
    for (var i = 0; i < 1 + g * 3; i++) {
      var band = document.createElement('div');
      band.className = 'band-glitch';
      band.style.top = Math.random() * 90 + '%';
      band.style.height = 10 + Math.random() * 50 + 'px';
      ui.append(band);
      setTimeout(function (b) { b.remove(); }, 200, band);
    }
  }

  function hud() {
    els.got.textContent = s.received + ' caught';
    els.holes.textContent = s.holes.length + ' of ' + MAX_HOLES + ' holes';
    els.bar.style.width = Math.min(100, s.holes.length / MAX_HOLES * 100) + '%';
  }

  function frame(now) {
    if (!s || s.ended) return;
    var dt = Math.min(0.05, (now - s.last) / 1000); // a hidden tab simply pauses the game
    s.last = now;
    s.time += dt;

    var dir = (s.keys.right ? 1 : 0) - (s.keys.left ? 1 : 0);
    if (dir) s.target = s.x + dir * 1000 * dt;
    s.x += Math.max(-3200 * dt, Math.min(3200 * dt, s.target - s.x));
    s.x = Math.max(s.half, Math.min(innerWidth - s.half, s.x));
    els.admin.style.transform = 'translateX(' + s.x + 'px)';

    if (s.playing) {
      s.next -= dt;
      var hop = HOPS[s.hop];
      if (s.next <= 0 && s.left > 0) {
        launchPiece();
        s.left--;
        s.next = interval() * (0.85 + Math.random() * 0.3);
        if (s.hop > 0 && Math.random() < 0.2) launchExtra('worm');
        if (hop.backup && s.left === Math.floor(hop.packets / 2)) launchExtra('backup');
      }
    }
    s.flying.forEach(function (p) { move(p, dt); });
    s.flying = s.flying.filter(function (p) { return !p.gone; });
    glitch(dt);
    hud();

    if (s.holes.length >= MAX_HOLES) return fail();
    if (s.playing && !s.left && !s.flying.length) {
      s.playing = false;
      if (s.hop + 1 < HOPS.length) goTo(s.hop + 1);
      else return win();
    }
    requestAnimationFrame(frame);
  }

  function later(ms, fn) {
    var id = run;
    setTimeout(function () { if (id === run) fn(); }, ms);
  }

  function goTo(i) {
    s.hop = i;
    s.left = HOPS[i].packets;
    s.next = 0.2;
    var y = i ? topOf(document.querySelector(HOPS[i].at)) - 40 : 0;
    scrollTo({ top: y, behavior: calm ? 'instant' : 'smooth' });
    els.hop.textContent = 'hop ' + (i + 1) + ' of ' + HOPS.length;
    els.banner.innerHTML = '<b>hop ' + (i + 1) + ': ' + HOPS[i].name + '</b>' +
      (i === 0 ? '<span>The site is coming apart. Catch its pieces.</span>' :
       i === 1 ? '<span>Worms are on the line. Let them fall.</span>' :
       HOPS[i].backup ? '<span>There is a backup in this traffic. Catch it.</span>' : '');
    els.banner.classList.add('show');
    later(i < 2 ? 2400 : 1700, function () {
      els.banner.classList.remove('show');
      s.playing = true;
    });
  }

  /* ---------- endings ---------- */
  function stats() {
    var loss = s.sent ? (s.sent - s.received) / s.sent * 100 : 0;
    return ['technopriest.net ping statistics:',
      s.sent + ' packets transmitted, ' + s.received + ' received, ' + loss.toFixed(1) + '% packet loss, time ' + Math.round(s.time) + ' s'];
  }

  function print(lines, pause, done) {
    var i = 0;
    (function next() {
      if (i === lines.length) return done && done();
      var p = document.createElement('p');
      p.textContent = lines[i++];
      els.screen.append(p);
      later(pause, next);
    })();
  }

  function buttons(list) {
    var box = document.createElement('p');
    box.className = 'cta';
    list.forEach(function (b, i) {
      var el = document.createElement('button');
      el.type = 'button';
      el.className = i ? 'btn ghost' : 'btn';
      el.textContent = b[0];
      el.addEventListener('click', b[1]);
      box.append(el);
    });
    els.screen.append(box);
    box.firstChild.focus({ preventScroll: true });
  }

  function end() {
    s.ended = true;
    s.flying.forEach(function (p) {
      if (p.kind !== 'piece') p.el.remove();
      else { p.el.classList.remove('pkt'); p.el.style.transform = ''; }
    });
    els.banner.classList.remove('show');
    root.style.removeProperty('--glitch');
  }

  function fail() {
    end();
    ui.classList.add('over');
    // everything that is still standing goes down
    if (!calm) document.querySelectorAll(FALLING).forEach(function (el) {
      var r = el.getBoundingClientRect();
      if (r.bottom < 0 || r.top > innerHeight) return;
      s.falls.push(el.animate([
        { transform: 'none' },
        { transform: 'translateY(' + (innerHeight - r.top + 80) + 'px) rotate(' + (Math.random() * 50 - 25) + 'deg)' }
      ], { duration: 700 + Math.random() * 500, delay: Math.random() * 350, easing: 'cubic-bezier(.5,0,.9,.6)', fill: 'forwards' }));
    });
    later(calm ? 0 : 1300, function () {
      els.screen.innerHTML = '';
      ui.classList.add('dark');
      restore();
      print(['$ ping technopriest.net', 'Request timed out.', 'Request timed out.', 'Destination host unreachable.'].concat(stats()), 320, function () {
        buttons([['Reboot the site', reboot], ['Try again', again]]);
      });
    });
  }

  function reboot() {
    els.screen.innerHTML = '';
    print(['machine spirit: waking up', '[  OK  ] words back in their places', '[  OK  ] blocks bolted down', '[  OK  ] worms removed', '[  OK  ] incense lit', 'technopriest.net is up'], 260, function () {
      scrollTo({ top: 0, behavior: 'instant' });
      later(500, exit);
    });
  }

  function win() {
    end();
    heal();
    var lostNow = s.sent - s.received, best = null;
    try { best = localStorage.getItem(BEST_KEY); } catch (e) { /* private mode */ }
    var record = best === null || lostNow < Number(best);
    if (record) { try { localStorage.setItem(BEST_KEY, lostNow); } catch (e) { /* private mode */ } }
    ui.classList.add('over');
    later(900, function () {
      els.screen.innerHTML = '';
      ui.classList.add('dark');
      restore();
      print(['$ traceroute technopriest.net'].concat(HOPS.map(function (h, i) { return ' ' + (i + 1) + '  ' + h.name + '  ok'; }), ['Trace complete. The site is whole.'], stats(),
        [lostNow === 0 ? 'Zero loss. The Omnissiah is pleased.' : record ? 'Your best run so far.' : 'Your best run: ' + best + ' lost.']), 170, function () {
        buttons([['Back to the site', function () { scrollTo({ top: 0, behavior: 'instant' }); exit(); }], ['Play again', again]]);
      });
    });
  }

  function again() {
    run++;
    ui.classList.remove('over', 'dark');
    begin();
  }

  /* ---------- start and exit ---------- */
  function onKey(e) {
    if (e.key === 'Escape') { e.preventDefault(); return exit(); }
    if (s.ended) return;
    var side = { ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right' }[e.code];
    if (side && !e.ctrlKey && !e.metaKey && !e.altKey) { s.keys[side] = e.type === 'keydown'; e.preventDefault(); }
    else if (['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End'].indexOf(e.key) > -1) e.preventDefault();
  }
  function onPointer(e) { if (!s.ended) s.target = e.clientX; }
  function stop(e) { e.preventDefault(); }
  function onBlur() { s.keys = {}; }
  function onResize() {
    if (s.ended || s.width === innerWidth) return; // a phone hides its address bar: only the height changes
    s.width = innerWidth;
    scrollTo({ top: s.hop ? topOf(document.querySelector(HOPS[s.hop].at)) - 40 : 0, behavior: 'instant' });
    s.flying.forEach(function (p) { if (p.kind === 'piece') measure(p); });
  }

  function build() {
    ui = document.createElement('div');
    ui.className = 'cable';
    ui.tabIndex = -1;
    ui.setAttribute('role', 'dialog');
    ui.setAttribute('aria-label', 'Game: catch the falling pieces of the site. Arrow keys move, Escape leaves.');
    ui.innerHTML =
      '<div class="cable-hud"><span data-hop></span><span data-got></span>' +
      '<span class="cable-loss"><span data-holes></span><i><b data-bar></b></i></span>' +
      '<button type="button" data-exit>Leave<kbd>Esc</kbd></button></div>' +
      '<div class="cable-banner" aria-live="polite" data-banner></div>' +
      '<div class="cable-admin" data-admin><div class="tray" data-tray></div><img src="assets/favicon-192.png" alt="" width="64" height="64"></div>' +
      '<div class="cable-screen" data-screen aria-live="polite"></div>';
    els = {};
    ['hop', 'got', 'holes', 'bar', 'exit', 'banner', 'admin', 'tray', 'screen'].forEach(function (k) { els[k] = ui.querySelector('[data-' + k + ']'); });
    els.exit.addEventListener('click', exit);
    ui.addEventListener('pointerdown', onPointer);
    ui.addEventListener('pointermove', onPointer);
    ui.addEventListener('wheel', stop, { passive: false });
    ui.addEventListener('touchmove', stop, { passive: false });
  }

  function listen(on) {
    var f = on ? 'addEventListener' : 'removeEventListener';
    document[f]('keydown', onKey);
    document[f]('keyup', onKey);
    window[f]('blur', onBlur);
    window[f]('resize', onResize);
  }

  function inert(on) {
    [].forEach.call(document.body.children, function (el) { if (el !== ui && el.localName !== 'script') el.inert = on; });
  }

  function begin() {
    var half = innerWidth < 640 ? 46 : 62;
    s = { hop: 0, left: 0, next: 0, time: 0, sent: 0, received: 0, holes: [], flying: [], falls: [], keys: {}, playing: false, ended: false,
      half: half, x: innerWidth / 2, target: innerWidth / 2, lastLand: innerWidth / 2, nextGlitch: 1, last: performance.now(), width: innerWidth };
    ui.style.setProperty('--tray', half * 2 + 'px');
    ui.focus({ preventScroll: true });
    hud();
    goTo(0);
    requestAnimationFrame(frame);
  }

  function exit() {
    run++;
    end();
    restore();
    listen(false);
    inert(false);
    ui.remove();
    root.classList.remove('unplugged');
    s = null;
    if (opener) opener.focus({ preventScroll: true });
  }

  window.pullTheCable = function (button) {
    if (s) return;
    opener = button;
    build();
    document.body.append(ui);
    root.classList.add('unplugged');
    inert(true);
    listen(true);
    run++;
    begin();
  };
})();
