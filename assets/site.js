/* PRIME CONSTRUCTION GROUP: the "Email us" buttons and every other link to the address, on every page.
   An "Email us" button is a mailto link, and a mailto link does nothing on a computer where no email program is set up.
   So on a computer (a mouse or trackpad: FINE below) a plain click, or Enter, on a link marked data-mail-menu (every
   mailto link on the site: the header button, every mail_btn and every address written as text in tools/build.py, and
   the links quote.js adds to the quote form's panels) opens a small panel at the link instead: the address as text,
   "Copy address", and three ways to write the email. Gmail and Outlook.com open in a new tab with the button's own
   address, subject and text filled in; "Use my email app" is the button's own link, unchanged.
   On a phone or tablet, with Ctrl, Shift, Alt or the Command key held, on a middle click, and when this script or the
   panel's styles (site.css) did not load, the button is the plain mailto link it is in the page.
   This script makes no network request and loads nothing: the two web links are ordinary links the visitor may open. */
(function () {
  'use strict';
  var FINE = window.matchMedia('(hover: hover) and (pointer: fine)');
  var GAP = 8;           // px between the button and the panel
  var COPIED_MS = 2000;  // how long "Copy address" reads "Copied"
  var TXT = {
    name: 'Email us', copy: 'Copy address', copied: 'Copied', said: 'Address copied',
    // read out when the browser refuses the copy; the address is selected then, so the visitor's own shortcut copies it
    select: 'The address is selected. Press Ctrl+C to copy it (Command+C on a Mac).',
    gmail: 'Open in Gmail', outlook: 'Open in Outlook.com', app: 'Use my email app', tab: ' (opens in a new tab)'
  };
  // the compose pages of the two webmail services; each takes the recipient, then the subject and the text when the link has them
  var GMAIL = 'https://mail.google.com/mail/?view=cm&fs=1&', OUTLOOK = 'https://outlook.live.com/mail/0/deeplink/compose?';
  // arrows and the check mark, in the stroke of the site's small arrow (I_ARR_S in tools/build.py)
  var SVG = '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="';
  var ARROW = SVG + 'M3 12h17M14 6l6 6-6 6"/></svg>', ARROW_OUT = SVG + 'M6.5 17.5 17.5 6.5M9 6.5h8.5V15"/></svg>', CHECK = SVG + 'm5 12.5 4.5 4.5L19 7.5"/></svg>';

  var pop = null, ui = {};      // the panel (built at the first click, then reused) and its parts
  var cur = null, host = null;  // the button the panel is open at (null: closed), and the element that holds it
  var over = false;             // the panel sits over its button, not under it
  var styled = null;            // whether site.css has the panel's styles (found out once, the first time it matters)
  var timer = 0;

  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; }

  /* ---------- when a button opens the panel ---------- */
  // On a device whose main pointer is a mouse or trackpad (asked every time: a tablet can gain or lose its keyboard),
  // and only when site.css has the panel's styles. A browser can hold on to the site.css from before this panel for a
  // while after an update; the panel would be loose text in the page then, so the buttons stay plain links instead.
  function live() {
    var probe;
    if (!FINE.matches) return false;
    if (styled === null) {
      probe = document.body.appendChild(el('div', 'mail-pop'));
      styled = getComputedStyle(probe).position === 'absolute';
      document.body.removeChild(probe);
    }
    return styled;
  }

  /* ---------- what the button's link carries ---------- */
  // The address and, when the link has them, the subject and the text (RFC 6068: percent-encoded, and "+" is a plus
  // sign, not a space). A link that is not a well-formed mailto gives null: the click then stays a plain link.
  function parse(href) {
    var m = /^mailto:([^?]*)\??(.*)$/i.exec(href);
    function field(name) { var f = new RegExp('(?:^|&)' + name + '=([^&]*)', 'i').exec(m[2]); return f ? decodeURIComponent(f[1]) : null; }
    try { return m && { to: decodeURIComponent(m[1]), subject: field('subject'), body: field('body') }; } catch (e) { return null; }
  }
  function web(base, m, subject) {
    return base + 'to=' + encodeURIComponent(m.to) + (m.subject === null ? '' : '&' + subject + '=' + encodeURIComponent(m.subject)) +
      (m.body === null ? '' : '&body=' + encodeURIComponent(m.body));
  }

  /* ---------- the panel ---------- */
  function row(text, icon, newTab) {
    var a = el('a', 'mp-row'), label = a.appendChild(el('span', '', text));
    a.insertAdjacentHTML('beforeend', icon);
    if (newTab) { label.appendChild(el('span', 'sr', TXT.tab)); a.target = '_blank'; a.rel = 'noopener noreferrer'; }
    return a;
  }
  // The envelope is the button's own (I_MAIL in tools/build.py), so the address has the same icon here as everywhere else.
  function build(btn) {
    var addr = el('div', 'mp-addr'), icon = btn.querySelector('.i-mail'), parts, i;
    pop = el('div', 'mail-pop');
    pop.setAttribute('role', 'dialog'); pop.setAttribute('aria-label', TXT.name);
    pop.tabIndex = -1;  // a click on the panel's text keeps the focus in the panel, so Escape still closes it
    if (icon) addr.appendChild(icon.cloneNode(true));
    ui.addr = addr.appendChild(el('span'));
    ui.copy = el('button', 'mp-copy'); ui.copy.type = 'button'; ui.copy.innerHTML = CHECK;
    ui.label = ui.copy.appendChild(el('span', '', TXT.copy));
    ui.gmail = row(TXT.gmail, ARROW_OUT, true); ui.outlook = row(TXT.outlook, ARROW_OUT, true); ui.app = row(TXT.app, ARROW, false);
    ui.say = el('div', 'sr'); ui.say.setAttribute('role', 'status'); ui.say.setAttribute('aria-live', 'polite');
    parts = [addr, ui.copy, ui.gmail, ui.outlook, ui.app, ui.say];
    for (i = 0; i < parts.length; i++) pop.appendChild(parts[i]);
    ui.copy.addEventListener('click', copy);
    // The clicks that complete a double click do nothing in the panel (as on the buttons, see the click listener below).
    // In a low window the panel can come up over its own button (place): the second click of a double click on the
    // button then lands on the part of the panel that lies there, and must not press it.
    pop.addEventListener('click', function (ev) { if (ev.detail > 1) { ev.preventDefault(); ev.stopPropagation(); } }, true);
  }

  /* ---------- "Copy address" ---------- */
  function rest() { clearTimeout(timer); ui.copy.classList.remove('is-done'); ui.label.textContent = TXT.copy; ui.say.textContent = ''; }
  // The browser answers a moment after the click: an answer that finds the panel closed changes nothing.
  function copy() {
    function done() {
      if (!cur) return;
      ui.copy.classList.add('is-done'); ui.label.textContent = TXT.copied; ui.say.textContent = TXT.said;
      clearTimeout(timer); timer = setTimeout(rest, COPIED_MS);
    }
    // The browser refused (an older browser, or the page shown inside another site's frame): the address is selected
    // instead, so that the visitor's own Ctrl+C copies it, and nothing says "Copied".
    function refused() {
      var r = document.createRange(), s = window.getSelection();
      if (!cur) return;
      rest();
      r.selectNodeContents(ui.addr); s.removeAllRanges(); s.addRange(r);
      ui.say.textContent = TXT.select;
    }
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(ui.addr.textContent).then(done, refused);
    else refused();
  }

  /* ---------- where it sits ---------- */
  // The panel sits in the page itself (in <body>): no section can cut it off there (the home hero hides what overflows
  // it), and it scrolls with the page, so it stays at its button. One kind of button does not scroll with the page: the
  // one in a services group's side column, which stays in view while its group goes by (position: sticky). There the
  // panel sits in that column and stays with it; site.css lifts a column that holds the panel above what follows it.
  function hostOf(btn) {
    for (var e = btn.parentElement; e && e !== document.body; e = e.parentElement) if (getComputedStyle(e).position === 'sticky') return e;
    return document.body;
  }
  // the window, in the coordinates getBoundingClientRect uses (under the page's FIT zoom browsers differ on what those are)
  function windowBox() {
    var probe = el('div'), box;
    probe.style.cssText = 'position:fixed;top:0;right:0;bottom:0;left:0;visibility:hidden;pointer-events:none';
    document.body.appendChild(probe); box = probe.getBoundingClientRect(); document.body.removeChild(probe);
    return box;
  }
  // Under the button, left edges in line; right edges in line when it would pass the right edge of the page; over the
  // button when it does not fit under it in the window and does fit over it. A panel that is put back in place (stay)
  // keeps the side it is on for as long as it fits there.
  // With room on neither side it stays under the button. In the page itself the page then scrolls to the rest of it. A
  // side column does not: it stands still in the window while its group goes by, so what the window cuts off there
  // could never be reached. In a side column the panel is therefore moved up by what is cut off, though never past the
  // top of the window, and lies over its own button (Escape, or a press beside it, closes it as ever).
  // The position is worked out in layout pixels (offsetLeft and offsetTop, up to the host), the unit left and top are
  // written in, so the page's FIT zoom (tools/build.py) does not enter into it. Whether it fits is asked of the boxes as
  // drawn, compared with each other only, which holds whatever unit the browser gives them in. The one drawn length
  // that is written back, how far to move up, is turned into layout pixels by the panel's own width in both units.
  function place(stay) {
    var x = 0, y = 0, e = cur, page, win, b, p, up;
    pop.classList.remove('is-in');  // the opening animation moves the panel 4px, which must not be measured
    while (e && e !== host) {
      x += e.offsetLeft; y += e.offsetTop;
      e = e.offsetParent;
      if (e && e !== host) { x += e.clientLeft; y += e.clientTop; }
    }
    pop.style.left = x + 'px'; pop.style.top = y + cur.offsetHeight + GAP + 'px';
    page = document.documentElement.getBoundingClientRect(); win = windowBox();
    b = cur.getBoundingClientRect(); p = pop.getBoundingClientRect();
    if (p.right > page.right) pop.style.left = x + cur.offsetWidth - pop.offsetWidth + 'px';
    over = b.top - (p.bottom - b.bottom) >= win.top && (stay && over || p.bottom > win.bottom);
    if (over) pop.style.top = y - GAP - pop.offsetHeight + 'px';
    else if (host !== document.body) {
      up = Math.min(p.bottom - win.bottom, p.top - win.top);
      if (up > 0) pop.style.top = y + cur.offsetHeight + GAP - up * pop.offsetWidth / p.width + 'px';
    }
  }
  // The panel is set in page coordinates, so it is put back at its button when the window changes, and when the page
  // itself does (a web font that arrives late can rewrap a heading above the button).
  function refit() { if (cur) place(true); }
  window.addEventListener('resize', refit);
  // Not only the page's own size: the hero's text stands in the middle beside a taller drawing, so it can grow, and move
  // its buttons, while the page stays as high as it was. So everything that holds a button is watched too.
  if (window.ResizeObserver) {
    var sizes = new ResizeObserver(refit);
    sizes.observe(document.body);
    [].forEach.call(document.querySelectorAll('[data-mail-menu]'), function (btn) {
      for (var e = btn.parentElement; e && e !== document.body; e = e.parentElement) sizes.observe(e);
    });
  }
  // A panel in a side column moves in the window as that column does: up with the page, then not at all while the column
  // is stuck. The side it opened on can run out of room that way, so there it is put back in place as the page scrolls.
  window.addEventListener('scroll', function () { if (cur && host !== document.body) place(true); });

  /* ---------- open and close ---------- */
  function open(btn) {
    var m = parse(btn.getAttribute('href'));
    if (!m) return false;
    if (!pop) build(btn);
    ui.addr.textContent = m.to;
    ui.gmail.href = web(GMAIL, m, 'su'); ui.outlook.href = web(OUTLOOK, m, 'subject'); ui.app.href = btn.getAttribute('href');
    cur = btn; host = hostOf(btn);
    host.appendChild(pop); host.classList.add('has-mail-pop');
    place();
    pop.classList.add('is-in');
    btn.setAttribute('aria-expanded', 'true');
    ui.copy.focus();
    return true;
  }
  function close() {
    if (!cur) return;
    rest();
    cur.setAttribute('aria-expanded', 'false');
    host.classList.remove('has-mail-pop'); host.removeChild(pop);
    cur = host = null;
  }
  // back to the button, the way Escape and Tab leave the panel
  function closeToButton() { var btn = cur; btn.focus(); close(); }

  document.addEventListener('click', function (ev) {
    var t = ev.target, btn = t.closest && t.closest('[data-mail-menu]'), again;
    // (a click the link's own listener has cancelled, as quote.js does when the form has errors, is left alone)
    if (!btn || ev.defaultPrevented || ev.button || ev.ctrlKey || ev.metaKey || ev.shiftKey || ev.altKey || !live()) return;
    // A double click is one act. Its first click has opened or closed the panel, and the clicks that complete it do
    // nothing more (ev.detail counts them; a key press gives 0): taken as a click of its own, the second would undo the
    // first at once, and a visitor who double-clicks links would see the panel flash and go. A link that is not a
    // well-formed mailto is left to the browser here too.
    if (ev.detail > 1) { if (parse(btn.getAttribute('href'))) ev.preventDefault(); return; }
    again = btn === cur;  // a second click on the same button only closes its panel
    close();
    if (again || open(btn)) ev.preventDefault();
  });
  // a press outside the panel closes it (mousedown, not click: a selection dragged out of the panel must not). A press on
  // the panel's own button is left to the click above, which closes it. A press on the page's scroll bar is not a press
  // outside: the panel stays at its button however the page is scrolled. The browser reports that press at the <html>
  // element, and on a page that scrolls nothing else is: its <body> covers all of it.
  // The later presses of a double click on the panel or its button change nothing either: the focus stays on "Copy
  // address", where the first click put it, and no word under the pointer gets selected.
  document.addEventListener('mousedown', function (ev) {
    var t = ev.target, root = document.documentElement;
    if (!cur) return;
    if (pop.contains(t) || cur.contains(t)) { if (ev.detail > 1) ev.preventDefault(); return; }
    if (t === root && root.scrollHeight > root.clientHeight) return;
    close();
  });
  // so does focus that lands anywhere else (on the button it gets there by a mouse press, just before the click above)
  document.addEventListener('focusin', function (ev) {
    if (cur && ev.target !== cur && !pop.contains(ev.target)) close();
  });
  // Escape closes the panel and goes back to the button. So does Tab at either end: the panel is not next to its button
  // in the page, so from its last choice Tab goes on from the button to what follows it, and Shift+Tab from the first
  // one stops at the button. (Tab with the Option key is how Safari steps through links, so Alt is not ruled out.)
  document.addEventListener('keydown', function (ev) {
    var at = document.activeElement;
    if (!cur) return;
    if (ev.key === 'Escape') closeToButton();
    else if (ev.key === 'Tab' && !ev.ctrlKey && !ev.metaKey) {
      if (ev.shiftKey ? at === ui.copy || at === pop : at === ui.app) {
        closeToButton();
        if (ev.shiftKey) ev.preventDefault();
      }
    }
  });

  /* ---------- what the buttons say they do ---------- */
  // A button that opens the panel says so to a screen reader; one that is a plain link (a touch device) does not.
  function mark() {
    var all = document.querySelectorAll('[data-mail-menu]'), on = live(), i;
    for (i = 0; i < all.length; i++) {
      if (on) { all[i].setAttribute('aria-haspopup', 'dialog'); all[i].setAttribute('aria-expanded', String(all[i] === cur)); }
      else { all[i].removeAttribute('aria-haspopup'); all[i].removeAttribute('aria-expanded'); }
    }
  }
  // the main pointer changed (a keyboard cover taken off or put on): an open panel goes, and the buttons are marked again
  function repoint() { close(); mark(); }
  mark();
  // links added later (quote.js writes its panels after the page has loaded) are marked as they come
  if (window.MutationObserver) new MutationObserver(mark).observe(document.body, { childList: true, subtree: true });
  if (FINE.addEventListener) FINE.addEventListener('change', repoint); else if (FINE.addListener) FINE.addListener(repoint);
})();

/* Turning a tablet. Upright it has the phone layout, sideways the 1320 px page (FIT, tools/build.py), and the two are not
   equally long, so after a turn the page would stand at some other part. The visitor's place is kept: the field in use, or
   else the first heading, paragraph, row or field in view, is put back where it was on the screen. Only on tablets:
   phones and computers have one layout whichever way they stand, and nothing here runs on them. */
(function () {
  var root = document.documentElement, vv = window.visualViewport, s = Math.min(screen.width, screen.height);
  if (!vv || !window.MutationObserver || !(s >= 600 && s <= 1080) || !matchMedia('(pointer: coarse)').matches) return;
  var up = root.classList.contains('pform'), at = null, y = 0, wait = 0, turning = false;
  // where an element's top edge is, in pixels of the screen, down from the top of what is seen
  function top(e) { return (e.getBoundingClientRect().top - vv.offsetTop) * vv.scale; }
  function seen(e) { var t = top(e), b = t + e.getBoundingClientRect().height * vv.scale; return b > t && b > 8 && t < vv.height * vv.scale - 40; }
  function note() {
    var f = document.activeElement, all, e, i;
    at = f && /^(INPUT|TEXTAREA)$/.test(f.tagName) && seen(f) ? f : null;
    if (!at && window.pageYOffset > 40) {
      all = document.querySelectorAll('main h1,main h2,main h3,main p,main li,main .fld,.site-foot li');
      for (i = 0; i < all.length && !at; i++) {
        // sideways, the heading of a services group stands still while its group goes by: the group's own edge counts
        e = all[i].closest('.group-side') ? all[i].closest('.group') : all[i];
        if (top(e) > -60 && seen(e)) at = e;
      }
    }
    y = at ? top(at) : 0;
  }
  function later(f, ms) { clearTimeout(wait); wait = setTimeout(f, ms); }
  function back() {
    turning = false;
    if (at) {
      // a field low on an upright screen may be below the edge of the sideways one: it goes to the middle at the lowest
      y = Math.min(y, vv.height * vv.scale / 2);
      window.scrollTo({ top: window.pageYOffset + (top(at) - y) / vv.scale, behavior: 'instant' });
    }
    note();
  }
  function moved() { if (!turning) later(note, 150); }
  new MutationObserver(function () {
    var now = root.classList.contains('pform');
    if (now !== up) { up = now; turning = true; later(back, 200); }
  }).observe(root, { attributes: true, attributeFilter: ['class'] });
  // the new width reaches the page in one or more steps: the place is taken up again after the last one
  window.addEventListener('resize', function () { if (turning) later(back, 200); });
  window.addEventListener('scroll', moved, { passive: true });
  document.addEventListener('focusin', moved);
  window.addEventListener('load', moved);
})();

/* The contact bar at the bottom of a phone's screen (build.py, contact_bar; site.css says which screens have it). It is
   there exactly while none of the page's own contact buttons can be seen, so that one is always in reach and the two never
   show side by side: it goes while a gold quote button, a phone line, or in the footer the quote link, the address or the
   last line (the end of the page is never covered) is on the screen, and comes back after it. Where the bar cannot work,
   the class no-bar leaves the header its quote button (site.css); the script tag sets it when this file does not load. */
(function () {
  var bar = document.querySelector('.dock'), seen = [],
    own = document.querySelectorAll('main .btn-mail, main .phone .ic, .site-foot .foot-cta[href*="quote.html"], .foot-mail, .foot-id .ic, .foot-base');
  if (!window.IntersectionObserver) { document.documentElement.classList.add('no-bar'); return; }
  if (!bar) return;
  var io = new IntersectionObserver(function (list) {
    list.forEach(function (x) {
      var i = seen.indexOf(x.target);
      if (x.isIntersecting && i < 0) seen.push(x.target); else if (!x.isIntersecting && i >= 0) seen.splice(i, 1);
    });
    bar.classList.toggle('is-on', !seen.length);
  }, { rootMargin: '-12px 0px -76px 0px' });  // the screen above the place the bar takes, less a sliver at the top
  [].forEach.call(own, function (e) { io.observe(e); });
})();
