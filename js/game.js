/* ============================================================
   technopriest.net / game.js : "Pull the cable"
   The page itself is the playing field. Its words and blocks
   come loose and fall as packets. The sysadmin stacks them in a
   buffer and sends them home in one shot: the bigger the stack,
   the better the score, and the shot is also the only weapon.
   Six hops, one per section, each with its own trouble, and the
   OUTAGE waits at the last one.
   Loaded only after a click, see main.js. On the way out the
   page is put back exactly as it was.
   ============================================================ */

(function () {
  var touch = matchMedia('(pointer: coarse)').matches;
  var HOPS = [
    { at: '.hero', name: 'hero', packets: 9,
      text: 'Catch the pieces. ' + (touch ? 'Tap' : 'Click') + ' to send them home: a bigger stack scores more.' },
    { at: '#about', name: 'about', packets: 11, worms: 0.3, text: 'Worms. Dodge them, or shoot them with your stack.' },
    { at: '#skills', name: 'skills', packets: 13, worms: 0.15, jitter: true, text: 'Jitter. Packets do not fly straight.' },
    { at: '#iac', name: 'infrastructure', packets: 13, worms: 0.15, loop: 0.5, backup: true, text: 'Routing loop. Some packets bounce back.' },
    { at: '#projects', name: 'projects', packets: 16, worms: 0.1, junk: 1.3, text: 'DDoS. Junk fills the buffer, a shot clears it.' },
    { at: '#contact', name: 'contact', boss: true, text: 'The OUTAGE. Get under it and shoot.' }
  ];
  var RANKS = [[0, 'Intern'], [1200, 'Helpdesk hero'], [2600, 'Junior admin'], [4500, 'Sysadmin'], [7000, 'Senior admin'], [10000, 'SRE'], [14000, 'Chosen of the Omnissiah']];
  var MAX_HOLES = 12, BUFFER = 8, PATCH = 6, SLOT = 30, BOSS_HP = 20, BOSS = 'OUTAGE';
  var BLOCKS = '.cta .btn, .icon img, .term, .path li, .flow li, .tiles div, .proj-card, .links a';
  var TEXT_IN = 'h1, h2, h3, p, dt, dd, footer';
  var FALLING = 'h1, h2, h3, .top, .hero p, .icon, .term, .about p, .path li, .skills dl div, .sub, .flow li, .tiles div, .proj-card, .links a, footer span';
  var BEST_KEY = 'pull-the-cable:score', MUTE_KEY = 'pull-the-cable:mute';
  var calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  var root = document.documentElement;

  var ui, els, opener, run = 0;   // run changes on every start and exit, old timers see it and stop
  var s = null;                   // state of the current game

  function store(key, value) {
    try {
      if (value === undefined) return localStorage.getItem(key);
      localStorage.setItem(key, value);
    } catch (e) { /* private mode */ }
    return null;
  }

  /* ---------- sound: a few quiet blips, no files ---------- */
  var audio, mute = store(MUTE_KEY) === '1';
  function beep(from, to, time, type, volume) {
    if (mute) return;
    audio = audio || new (window.AudioContext || window.webkitAudioContext)();
    if (audio.state === 'suspended') audio.resume();
    var o = audio.createOscillator(), g = audio.createGain(), t = audio.currentTime;
    o.type = type || 'square';
    o.frequency.setValueAtTime(from, t);
    o.frequency.exponentialRampToValueAtTime(to, t + time);
    g.gain.setValueAtTime(volume || 0.03, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + time);
    o.connect(g).connect(audio.destination);
    o.start(t);
    o.stop(t + time);
  }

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
    p.small = Math.min(1.1, 104 / r.width, 24 / r.height); // size on the tray
  }

  function restore() {
    document.querySelectorAll('.pkt, .hole, .home').forEach(function (el) {
      el.classList.remove('pkt', 'hole', 'home', 'looped', 'stacked');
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
  function flight() { return Math.max(1.5, 2.5 - s.hop * 0.18); }
  function interval() { return Math.max(0.6, 1 - s.hop * 0.08); }
  function lineY() { return innerHeight - 92; }
  function topY() { return lineY() - s.stack.length * SLOT; }

  function landing(x) {
    // always within reach of the previous one
    var reach = Math.min(460, innerWidth * 0.62), edge = 40;
    var to = x + (Math.random() - 0.5) * 220;
    to = Math.max(s.lastLand - reach, Math.min(s.lastLand + reach, to));
    return (s.lastLand = Math.max(edge, Math.min(innerWidth - edge, to)));
  }

  // an arc from where the piece is now down to the tray in T seconds
  function throwUp(p, T, highest) {
    var rise = Math.max(0, Math.min(p.y - 90, highest)), drop = Math.max(20, lineY() - p.y);
    p.t = 0;
    p.T = T;
    p.x0 = p.x;
    p.y0 = p.y;
    p.x1 = landing(p.x);
    p.g = Math.pow((Math.sqrt(2 * rise) + Math.sqrt(2 * (rise + drop))) / T, 2);
    p.v = -Math.sqrt(2 * p.g * rise);
  }

  function launchPiece() {
    var hop = HOPS[s.hop];
    var el = (Math.random() < 0.34 && pickBlock()) || pickWord() || pickBlock();
    if (!el) return;
    var p = { kind: 'piece', el: el, state: 'loose', t: 0, spin: (Math.random() - 0.5) * 24 };
    el.classList.remove('home');
    measure(p);
    el.classList.add('pkt');
    p.x = p.ox;
    p.y = p.oy - scrollY;
    p.loop = Math.random() < (hop.loop || 0);
    p.jitter = hop.jitter ? 30 + Math.random() * 40 : 0;
    s.sent++;
    s.flying.push(p);
  }

  function launchExtra(kind, x, y) {
    var el = document.createElement('div'), tries = 0;
    el.className = 'extra ' + kind;
    el.textContent = { worm: 'worm', backup: 'backup.tar', junk: 'SYN' }[kind];
    ui.append(el);
    if (x === undefined) do { x = 50 + Math.random() * (innerWidth - 100); } while (kind !== 'junk' && Math.abs(x - s.lastLand) < 110 && tries++ < 20);
    s.flying.push({ kind: kind, el: el, x: x, y: y || -30, speed: (lineY() + 30) / (flight() + (kind === 'junk' ? 0.9 : 0.5)),
      half: { worm: 30, backup: 54, junk: 22 }[kind], small: 0.9 });
  }

  /* ---------- what happens to them ---------- */
  function hole(el) {
    el.classList.remove('pkt', 'home', 'stacked', 'looped');
    el.style.transform = '';
    el.classList.add('hole');
    s.holes.push(el);
  }

  function say(text, x, kind, y) {
    var n = document.createElement('div');
    n.className = 'say ' + (kind || '');
    n.textContent = text;
    n.style.left = Math.max(100, Math.min(innerWidth - 100, x)) + 'px';
    n.style.top = (y || topY() - 24) + 'px';
    ui.append(n);
    setTimeout(function () { n.remove(); }, 1100);
  }

  function burst(x, y, color, n) {
    for (var i = 0; !calm && i < n; i++) {
      var d = document.createElement('i'), a = Math.random() * 6.3, far = 40 + Math.random() * 90;
      d.className = 'spark';
      d.style.cssText = 'left:' + x + 'px;top:' + y + 'px;background:' + color;
      ui.append(d);
      d.animate([{ transform: 'none', opacity: 1 }, { transform: 'translate(' + Math.cos(a) * far + 'px,' + Math.sin(a) * far + 'px)', opacity: 0 }],
        { duration: 350 + Math.random() * 300, easing: 'ease-out' }).onfinish = d.remove.bind(d);
    }
  }

  function good() { return s.stack.filter(function (p) { return p.kind === 'piece'; }).length; }

  function caught(p) {
    if (p.kind === 'worm') {
      p.el.remove();
      p.gone = true;
      var eaten = s.stack.splice(Math.floor(s.stack.length / 2));
      if (!eaten.length) {
        var word = pickWord();
        if (word) hole(word);
      }
      eaten.forEach(drop);
      burst(p.x, topY(), '#ff6b6b', 14);
      beep(300, 60, 0.3, 'sawtooth', 0.05);
      return say(eaten.length ? 'the worm ate half of the stack' : 'the worm ate a word', p.x, 'bad');
    }
    if (p.kind === 'backup') {
      p.el.remove();
      p.gone = true;
      say(s.holes.length ? 'restored from backup' : 'backup verified', p.x, 'good');
      beep(400, 1200, 0.3, 'triangle', 0.06);
      return heal(s.holes.length);
    }
    if (p.kind === 'piece') s.received++;
    p.state = 'stack';
    p.gone = true; // leaves the list of flying ones, the stack keeps it
    p.el.classList.add('stacked');
    p.el.classList.remove('looped');
    s.stack.push(p);
    beep(260 + s.stack.length * 70, 300 + s.stack.length * 80, 0.09);
    if (s.stack.length === BUFFER) say('buffer full, send it!', s.x, 'good');
  }

  function drop(p) {
    if (p.kind === 'piece') hole(p.el);
    else p.el.remove();
  }

  function heal(n) {
    s.holes.splice(0, n).forEach(function (el) {
      el.classList.remove('hole');
      settle(el);
    });
  }

  function settle(el) {
    el.classList.add('home');
    setTimeout(function () { el.classList.remove('home'); if (!el.className) el.removeAttribute('class'); }, 600);
  }

  function lost(p) {
    p.gone = true;
    if (p.kind !== 'piece') return p.el.remove();
    hole(p.el);
    beep(180, 90, 0.18, 'square', 0.035);
    say('packet lost', p.x, 'bad', lineY() - 20);
  }

  /* ---------- the shot ---------- */
  function shoot() {
    if (s.ended || !s.stack.length) return;
    var n = good(), x = s.x, half = 34 + s.stack.length * 9, points = n * n * 10, from = topY();
    s.stack.forEach(function (p) {
      if (p.kind !== 'piece') return p.el.remove();
      p.gone = false;
      p.el.classList.remove('stacked');
      p.state = 'home';
      p.t = 0;
      p.x0 = p.x;
      p.y0 = p.y;
      s.flying.push(p);
    });
    s.stack = [];
    s.shots++;
    s.biggest = Math.max(s.biggest, n);

    var beam = document.createElement('div');
    beam.className = 'beam';
    beam.style.cssText = 'left:' + x + 'px;width:' + half * 2 + 'px;height:' + lineY() + 'px';
    ui.append(beam);
    setTimeout(function () { beam.remove(); }, 260);
    beep(200 + n * 40, 900 + n * 120, 0.22, 'sawtooth', 0.04);

    s.flying.forEach(function (p) {
      if ((p.kind !== 'worm' && p.kind !== 'junk') || Math.abs(p.x - x) > half + p.half) return;
      p.gone = true;
      p.el.remove();
      if (p.kind === 'worm') points += 50;
      burst(p.x, p.y, p.kind === 'worm' ? '#ff6b6b' : '#7f95ab', 8);
    });
    var text = '';
    if (s.boss && s.boss.spots.some(function (b) { return Math.abs(b.x - x) < half + 20; })) {
      hitBoss(n);
      points += n * 40;
    } else if (n >= PATCH && s.holes.length) {
      heal(1);
      text = ', one hole patched';
    }
    s.score += points;
    if (points) say('+' + points + text, x, 'good', from - 20);
  }

  /* ---------- the last hop ---------- */
  function wakeBoss() {
    var box = document.createElement('div');
    box.className = 'boss';
    box.innerHTML = '<b>:(</b>' + BOSS.split('').map(function (c) { return '<i>' + c + '</i>'; }).join('');
    ui.append(box);
    s.boss = { el: box, hp: BOSS_HP, t: 0, next: 2, backup: 11, spots: [] };
    beep(90, 50, 0.9, 'sawtooth', 0.07);
  }

  function moveBoss(dt) {
    var b = s.boss, parts = b.el.children, wide = Math.min(innerWidth / 2 - 40, 430);
    b.t += dt;
    b.spots = [];
    for (var i = 0; i < parts.length; i++) {
      var t = b.t - i * 0.2, x = innerWidth / 2 + Math.sin(t * 0.85) * wide, y = 130 + Math.sin(t * 2.3) * 26 - Math.max(0, 1 - t) * 260;
      parts[i].style.transform = 'translate(' + x + 'px,' + y + 'px) translate(-50%,-50%)';
      b.spots.push({ x: x, y: y });
    }
    b.next -= dt;
    b.backup -= dt;
    if (b.next <= 0) {
      b.next = 2 + b.hp / BOSS_HP;
      launchExtra('worm', Math.max(40, Math.min(innerWidth - 40, b.spots[0].x)), b.spots[0].y + 20);
    }
    if (b.backup <= 0) { b.backup = 16; launchExtra('backup'); }
  }

  function hitBoss(n) {
    var b = s.boss, at = b.spots[0];
    b.hp -= n;
    b.el.classList.remove('hurt');
    void b.el.offsetWidth; // restarts the animation
    b.el.classList.add('hurt');
    while (b.el.children.length > 1 && b.el.children.length - 1 > Math.ceil(b.hp / BOSS_HP * BOSS.length)) {
      var tail = b.el.lastChild, spot = b.spots[b.el.children.length - 1];
      burst(spot.x, spot.y, '#ff6b6b', 12);
      tail.remove();
    }
    beep(140, 50, 0.35, 'sawtooth', 0.07);
    if (b.hp > 0) return;
    burst(at.x, at.y, '#ff6b6b', 40);
    b.el.remove();
    s.boss = null;
    s.bossDown = true;
    s.score += 1000 + (MAX_HOLES - s.holes.length) * 100;
    say('outage resolved', at.x, 'good', at.y + 30);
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
      if (p.t > 0.35) { p.state = 'fly'; throwUp(p, flight(), 130); }
      return;
    }
    if (p.state === 'home') {
      var k = Math.min(1, p.t / 0.3), e = 1 - Math.pow(1 - k, 3);
      p.x = p.x0 + (p.ox - p.x0) * e;
      p.y = p.y0 + (p.oy - scrollY - p.y0) * e;
      place(p, p.small + (1 - p.small) * e, 0);
      if (k === 1) {
        p.el.classList.remove('pkt');
        p.el.style.transform = '';
        settle(p.el);
        p.gone = true;
      }
      return;
    }
    var before = p.y, part = Math.min(1, p.t / p.T);
    if (p.bounced === undefined) p.bounced = false;
    p.y = p.y0 + p.v * p.t + p.g * p.t * p.t / 2;
    // the swing dies out before the tray, so it can always be caught
    p.x = p.x0 + (p.x1 - p.x0) * part + Math.sin(p.t * 8) * p.jitter * Math.min(1, part * 4) * Math.max(0, 1 - part * 1.25);
    p.x = Math.max(20, Math.min(innerWidth - 20, p.x));
    place(p, p.bounced ? p.scale : 1 + (p.scale - 1) * Math.min(1, p.t / 0.35), calm ? 0 : p.spin * part);
    if (p.loop && !p.bounced && p.y > before && p.y > topY() - 130) {
      p.bounced = true;
      p.el.classList.add('looped');
      say('loop', p.x, '', p.y - 20);
      return throwUp(p, 1.7, 220);
    }
    land(p, before);
  }

  function place(p, scale, angle) {
    p.el.style.transform = 'translate(' + (p.x - p.ox) + 'px,' + (p.y - p.oy + scrollY) + 'px) scale(' + scale + ') rotate(' + angle + 'deg)';
  }

  function land(p, before) {
    var top = topY(), close = Math.abs(p.x - s.x);
    if (p.kind === 'worm') {
      // a worm bites any part of the stack, not only its top
      if (p.y > top - 10 && p.y < lineY() + 16 && close < (s.stack.length ? 46 : s.half) + p.half * 0.5) return caught(p);
    } else if (before <= top + 8 && p.y >= top - 14 && close < s.half + p.half * 0.6) {
      if (p.kind === 'backup' || s.stack.length < BUFFER) return caught(p);
      if (!p.refused) { p.refused = true; say('buffer full', p.x, 'bad'); }
    }
    if (p.y > innerHeight + 50) lost(p);
  }

  // the stack sways behind the admin
  function sway(dt) {
    var under = s.x;
    s.stack.forEach(function (p, i) {
      var y = lineY() - 16 - i * SLOT;
      p.x += (under - p.x) * Math.min(1, dt * (calm ? 60 : 26));
      p.y += (y - p.y) * Math.min(1, dt * 22);
      under = p.x;
      if (p.kind === 'piece') place(p, p.small, 0);
      else p.el.style.transform = 'translate(' + p.x + 'px,' + p.y + 'px) translate(-50%,-50%) scale(' + p.small + ')';
    });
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
    var n = good();
    els.score.textContent = s.score;
    els.holes.textContent = s.holes.length + ' of ' + MAX_HOLES + ' holes';
    els.bar.style.width = Math.min(100, s.holes.length / MAX_HOLES * 100) + '%';
    els.bank.textContent = s.stack.length ? '+' + n * n * 10 : '';
    els.admin.classList.toggle('full', s.stack.length === BUFFER);
  }

  function frame(now) {
    if (!s || s.ended) return;
    var dt = Math.min(0.05, (now - s.last) / 1000); // a hidden tab simply pauses the game
    s.last = now;
    s.time += dt;

    var dir = (s.keys.right ? 1 : 0) - (s.keys.left ? 1 : 0);
    if (dir) s.target = s.x + dir * 1000 * dt;
    s.target = Math.max(s.half, Math.min(innerWidth - s.half, s.target));
    s.x += Math.max(-3200 * dt, Math.min(3200 * dt, s.target - s.x));
    els.admin.style.transform = 'translateX(' + s.x + 'px)';

    var hop = HOPS[s.hop];
    if (s.playing) {
      s.next -= dt;
      if (s.next <= 0 && s.left > 0) {
        launchPiece();
        s.left--;
        s.next = interval() * (0.85 + Math.random() * 0.3);
        if (Math.random() < (hop.worms || 0)) launchExtra('worm');
        if (hop.backup && s.left === Math.floor(hop.packets / 2)) launchExtra('backup');
      }
      if (hop.junk && s.left > 0) {
        s.nextJunk -= dt;
        if (s.nextJunk <= 0) { s.nextJunk = hop.junk * (0.5 + Math.random()); launchExtra('junk'); launchExtra('junk'); }
      }
      if (s.boss) moveBoss(dt);
    }
    s.flying.forEach(function (p) { move(p, dt); });
    s.flying = s.flying.filter(function (p) { return !p.gone; });
    sway(dt);
    glitch(dt);
    hud();

    if (s.holes.length >= MAX_HOLES) return fail();
    if (s.bossDown) { s.left = 0; }
    if (s.playing && !s.left && !s.flying.length) {
      if (s.stack.length) shoot(); // nothing stays on the tray between hops
      else {
        s.playing = false;
        heal(2); // a breather after every hop
        if (s.hop + 1 < HOPS.length) goTo(s.hop + 1);
        else return win();
      }
    }
    requestAnimationFrame(frame);
  }

  function later(ms, fn) {
    var id = run;
    setTimeout(function () { if (id === run) fn(); }, ms);
  }

  function goTo(i) {
    var hop = HOPS[i];
    s.hop = i;
    s.left = hop.boss ? Infinity : hop.packets;
    s.next = 0.2;
    s.nextJunk = 1;
    scrollTo({ top: i ? topOf(document.querySelector(hop.at)) - 40 : 0, behavior: calm ? 'instant' : 'smooth' });
    els.hop.textContent = 'hop ' + (i + 1) + ' of ' + HOPS.length;
    els.banner.innerHTML = '<b>hop ' + (i + 1) + ': ' + hop.name + '</b><span>' + hop.text + '</span>';
    els.banner.classList.add('show');
    later(i ? 2000 : 2600, function () {
      els.banner.classList.remove('show');
      s.playing = true;
      if (hop.boss) wakeBoss();
    });
  }

  /* ---------- endings ---------- */
  function stats() {
    var old = Number(store(BEST_KEY)) || 0, rank = RANKS.filter(function (r) { return s.score >= r[0]; }).pop()[1];
    if (s.score > old) store(BEST_KEY, s.score);
    var next = RANKS.filter(function (r) { return s.score < r[0]; })[0];
    return ['technopriest.net ping statistics:',
      s.sent + ' packets transmitted, ' + s.received + ' received, ' + (s.sent ? (s.sent - s.received) / s.sent * 100 : 0).toFixed(1) + '% packet loss, time ' + Math.round(s.time) + ' s',
      'biggest stack: ' + s.biggest + ' of ' + BUFFER,
      'score: ' + s.score + (s.score > old ? ', your best' : ', best ' + old),
      'rank: ' + rank + (next ? ', ' + (next[0] - s.score) + ' points to ' + next[1] : '')];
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
    s.flying.concat(s.stack).forEach(function (p) {
      if (p.kind !== 'piece') p.el.remove();
      else { p.el.classList.remove('pkt'); p.el.style.transform = ''; }
    });
    if (s.boss) s.boss.el.remove();
    els.banner.classList.remove('show');
    root.style.removeProperty('--glitch');
  }

  function fail() {
    end();
    ui.classList.add('over');
    beep(220, 30, 1.1, 'sawtooth', 0.07);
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
        buttons([['Try again', again], ['Reboot the site', reboot]]);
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
    heal(s.holes.length);
    beep(500, 1500, 0.5, 'triangle', 0.06);
    ui.classList.add('over');
    later(900, function () {
      els.screen.innerHTML = '';
      ui.classList.add('dark');
      restore();
      print(['$ traceroute technopriest.net'].concat(HOPS.map(function (h, i) { return ' ' + (i + 1) + '  ' + h.name + '  ok'; }), ['Outage resolved. The site is whole.'], stats()), 170, function () {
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
    else if (e.key === ' ' || e.key === 'ArrowUp' || (e.key === 'Enter' && document.activeElement === ui)) {
      if (e.target.localName === 'button') return;
      e.preventDefault();
      if (e.type === 'keydown' && !e.repeat) shoot();
    } else if (['ArrowDown', 'PageUp', 'PageDown', 'Home', 'End'].indexOf(e.key) > -1) e.preventDefault();
  }

  // A mouse leads the admin and its button shoots. A finger drags from any place, and a short tap shoots.
  var finger = null;
  function onDown(e) {
    if (s.ended || e.target.closest('button')) return;
    if (e.pointerType === 'mouse') { s.target = e.clientX; if (e.button === 0) shoot(); return; }
    if (finger) return shoot(); // a tap with the second finger
    finger = { id: e.pointerId, x: e.clientX, moved: 0, at: e.timeStamp };
  }
  function onMove(e) {
    if (s.ended) return;
    if (e.pointerType === 'mouse') { s.target = e.clientX; return; }
    if (!finger || finger.id !== e.pointerId) return;
    var d = e.clientX - finger.x;
    finger.x = e.clientX;
    finger.moved += Math.abs(d);
    s.target += d * 1.4;
  }
  function onUp(e) {
    if (!finger || finger.id !== e.pointerId) return;
    if (!s.ended && e.type === 'pointerup' && finger.moved < 14 && e.timeStamp - finger.at < 260) shoot();
    finger = null;
  }
  function stop(e) { e.preventDefault(); }
  function onBlur() { s.keys = {}; }
  function onResize() {
    if (s.ended || s.width === innerWidth) return; // a phone hides its address bar: only the height changes
    s.width = innerWidth;
    scrollTo({ top: s.hop ? topOf(document.querySelector(HOPS[s.hop].at)) - 40 : 0, behavior: 'instant' });
    s.flying.concat(s.stack).forEach(function (p) { if (p.kind === 'piece') measure(p); });
  }

  function build() {
    ui = document.createElement('div');
    ui.className = 'cable';
    ui.tabIndex = -1;
    ui.setAttribute('role', 'dialog');
    ui.setAttribute('aria-label', 'Game: catch the falling pieces of the site and send them home. Arrow keys move, Space shoots, Escape leaves.');
    ui.innerHTML =
      '<div class="cable-hud"><span data-hop></span><span>score <b data-score></b></span>' +
      '<span class="cable-loss"><span data-holes></span><i><b data-bar></b></i></span>' +
      '<button type="button" data-sound></button><button type="button" data-exit>Leave<kbd>Esc</kbd></button></div>' +
      '<div class="cable-banner" aria-live="polite" data-banner></div>' +
      '<div class="cable-admin" data-admin><div class="tray" data-tray></div><em data-bank></em><img src="assets/admin.webp" alt="" width="64" height="64"></div>' +
      '<div class="cable-screen" data-screen aria-live="polite"></div>';
    els = {};
    ['hop', 'score', 'sound', 'bank', 'holes', 'bar', 'exit', 'banner', 'admin', 'tray', 'screen'].forEach(function (k) { els[k] = ui.querySelector('[data-' + k + ']'); });
    els.exit.addEventListener('click', exit);
    els.sound.textContent = mute ? 'Sound off' : 'Sound on';
    els.sound.addEventListener('click', function () {
      mute = !mute;
      store(MUTE_KEY, mute ? '1' : '0');
      els.sound.textContent = mute ? 'Sound off' : 'Sound on';
      ui.focus({ preventScroll: true });
    });
    ui.addEventListener('pointerdown', onDown);
    ui.addEventListener('pointermove', onMove);
    ui.addEventListener('pointerup', onUp);
    ui.addEventListener('pointercancel', onUp);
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
    s = { hop: 0, left: 0, next: 0, time: 0, sent: 0, received: 0, holes: [], flying: [], stack: [], score: 0, shots: 0, biggest: 0, boss: null, bossDown: false, nextJunk: 0, falls: [], keys: {}, playing: false, ended: false,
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
