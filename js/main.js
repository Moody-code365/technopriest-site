/* ============================================================
   technopriest.net / main.js
   0) cog and skills  1) terminal  2) projects from GitHub
   ============================================================ */

(function () {
  var teeth = '';
  for (var i = 0; i < 16; i++) teeth += '<rect x="-17" y="-194" width="34" height="34" rx="4" transform="rotate(' + i * 22.5 + ')"/>';
  document.getElementById('cog').innerHTML =
    '<g fill="#1b3a59">' + teeth + '<circle r="168"/></g><circle r="146" fill="#0a1322"/>' +
    '<circle r="146" fill="none" stroke="#2ce8df" stroke-width="2" stroke-dasharray="4 11"/>';

  var strong = [
    ['Linux', 'Debian, Ubuntu, Arch, WSL, systemd, logs, permissions, processes, SSH'],
    ['Networks', 'TCP/IP, DNS, NAT, routing, HTTP/HTTPS, WireGuard, Tailscale, cabling'],
    ['Virtualization, containers', 'Proxmox, VM, LXC, Docker, Docker Compose, Portainer'],
    ['Monitoring', 'Zabbix, SNMPv3, Prometheus, Grafana, node_exporter, Telegram alerts'],
    ['Cloudflare', 'Workers & Pages, DNS'],
    ['Security', 'key-only access, least privilege, auto updates, secret encryption'],
    ['Hardware', 'servers, PCs, laptops, phones: diagnostics, repair, builds, upgrades'],
    ['Support, telephony', 'SIP, CRM'],
    ['AI tools', 'Claude Code, Codex, OpenCode, MCP']
  ];
  var exp = [
    ['IaC', 'Terraform, Ansible, SOPS'],
    ['CI/CD', 'Git, GitHub Actions'],
    ['Web', 'Nginx, Plesk, domain email (MX, SPF, DKIM)'],
    ['Databases', 'MySQL, backups'],
    ['Networks', 'MikroTik RouterOS, firewall, L2TP/IPsec'],
    ['Code', 'Bash, Python: scripts and Telegram bots'],
    ['Kubernetes', 'k3s']
  ];
  function rows(list) {
    return list.map(function (r) { return '<div><dt>' + r[0] + '</dt><dd>' + r[1].replace('&', '&amp;') + '</dd></div>'; }).join('');
  }
  document.getElementById('strong').innerHTML = rows(strong);
  document.getElementById('exp').innerHTML = rows(exp);
})();

/* ---------- 1) TERMINAL INTRO ---------- */
(function () {
  var term = document.getElementById('term');
  var P = '<span class="prompt">moody<span class="path-s">@technopriest:~$</span></span> ';

  var seq = [
    { cmd: 'whoami', out: [
      '<span class="out"><span class="hl">Filipp</span>, sysadmin / devops engineer</span>'
    ] },
    { cmd: 'cat path.log', out: [
      '<span class="out">device repair, web, <span class="accent">sysadmin</span></span>',
      '<span class="out">next: <span class="hl">clusters that survive me</span></span>'
    ] },
    { cmd: 'systemctl status machine-spirit', out: [
      '<span class="out"><span class="ok">●</span> machine-spirit.service</span>',
      '<span class="out">   state: <span class="ok">appeased</span></span>',
      '<span class="out">   incense: optional</span>',
      '<span class="out">   backups: <span class="hl">mandatory</span></span>',
      '<span class="out"># Omnissiah blesses this session.</span>'
    ] }
  ];

  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function cursorLine() {
    return '<span class="line">' + P + '<span class="cursor"></span></span>';
  }

  if (reduce) {
    var h = '';
    seq.forEach(function (s) {
      h += '<span class="line">' + P + '<span class="cmd">' + s.cmd + '</span></span>';
      s.out.forEach(function (o) { h += '<span class="line">' + o + '</span>'; });
    });
    h += cursorLine();
    term.innerHTML = h;
    return;
  }

  var built = '';
  var si = 0;

  function typeCmd(text, done) {
    var i = 0;
    var ls = '<span class="line">' + P + '<span class="cmd">';
    (function tick() {
      term.innerHTML = built + ls + text.slice(0, i) + '<span class="cursor"></span></span></span>';
      if (i < text.length) {
        i++;
        setTimeout(tick, 32 + Math.random() * 38);
      } else {
        built += ls + text + '</span></span>';
        done();
      }
    })();
  }

  function printOut(lines, done) {
    var k = 0;
    (function next() {
      if (k < lines.length) {
        built += '<span class="line">' + lines[k] + '</span>';
        term.innerHTML = built + cursorLine();
        k++;
        setTimeout(next, 120);
      } else {
        done();
      }
    })();
  }

  function runStep() {
    if (si >= seq.length) { term.innerHTML = built + cursorLine(); return; }
    var step = seq[si++];
    typeCmd(step.cmd, function () {
      setTimeout(function () {
        printOut(step.out, function () {
          setTimeout(runStep, 340);
        });
      }, 160);
    });
  }

  setTimeout(runStep, 400);
})();


/* ---------- 2) PROJECTS (live GitHub feed) ---------- */
(function () {
  var PROJECTS_ENDPOINT = "https://technopriest-projects.filinsteam2016.workers.dev";

  var grid = document.getElementById('proj-grid');
  if (!grid) return;

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  // shown first, in this order; the rest follow, archived last
  var ORDER = ['zabbix-telegram-bot', 'oknovdom.kz', 'TengeBot', 'TimeMateBot'];
  var HIDE = ['technopriest-docs'];
  var TEXT = {
    'zabbix-telegram-bot': 'Zabbix alerts in Telegram with buttons: acknowledge, mute, graph, close. Link status and a weekly report.',
    'oknovdom.kz': 'Working website of a window company. GitHub Actions checks every change, then deploys it.',
    'TengeBot': 'Converts currencies right in the chat, rates from central banks.',
    'TimeMateBot': 'Shift tracking in a group chat: hours, stats, export.',
    'technopriest-site': 'This site. Cloudflare Pages, with a Worker that feeds this list.',
    'ScrapperAD': 'Collects competitors\' ads from the public Meta Ad Library, with AI review and PDF reports.',
    'Telegram-PCBuilderBot': 'Builds a PC to fit a budget.'
  };
  // real projects, used only when the feed can't be reached
  var FALLBACK = [
    { name: 'zabbix-telegram-bot', url: 'https://github.com/Moody-code365/zabbix-telegram-bot', language: 'Python' },
    { name: 'oknovdom.kz', url: 'https://oknovdom.kz', language: 'Web', badge: 'live', badge_label: 'live' },
    { name: 'TengeBot', url: 'https://github.com/Moody-code365/TengeBot', language: 'Python' },
    { name: 'technopriest-site', url: 'https://github.com/Moody-code365/technopriest-site', language: 'CSS' }
  ];

  function card(p) {
    var foot = [p.language].concat((p.topics || []).slice(0, 2)).filter(Boolean).join(' / ');
    var badge = p.badge === 'live' || p.badge === 'archived'
      ? '<span class="proj-badge ' + esc(p.badge) + '">' + esc(p.badge_label || p.badge) + '</span>' : '';
    return '<a class="proj-card" href="' + esc(p.url || '#') + '" target="_blank" rel="noopener">' +
      '<span class="proj-top"><span class="proj-name">' + esc(p.name) + '</span>' + badge + '</span>' +
      '<span class="proj-desc">' + esc(TEXT[p.name] || p.description || '') + '</span>' +
      '<span class="proj-foot">' + esc(foot) + '</span></a>';
  }

  function rank(p) {
    var i = ORDER.indexOf(p.name);
    return p.badge === 'archived' ? 99 : i === -1 ? 50 : i;
  }

  function render(projects) {
    projects = (projects || []).filter(function (p) { return HIDE.indexOf(p.name) === -1; });
    if (!projects.length) projects = FALLBACK;
    projects.sort(function (a, b) { return rank(a) - rank(b); });
    grid.innerHTML = projects.map(card).join('');
    grid.setAttribute('aria-busy', 'false');
  }

  fetch(PROJECTS_ENDPOINT, { headers: { 'Accept': 'application/json' } })
    .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
    .then(function (data) { render(data && data.projects ? data.projects : data); })
    .catch(function () { render(FALLBACK); });
})();

/* ---------- GAME: nothing is downloaded until the button is pressed ---------- */
(function () {
  var button = document.getElementById('pull');
  if (!button) return;
  button.hidden = false;

  function add(tag, props) {
    return new Promise(function (ok, fail) {
      var el = Object.assign(document.createElement(tag), props, { onload: ok, onerror: fail });
      document.head.append(el);
    });
  }

  var loading;
  button.addEventListener('click', function () {
    loading = loading || Promise.all([
      add('link', { rel: 'stylesheet', href: 'css/game.css?v=1' }),
      add('script', { src: 'js/game.js?v=1' })
    ]);
    loading.then(function () { window.pullTheCable(button); }, function () { loading = null; });
  });
})();
