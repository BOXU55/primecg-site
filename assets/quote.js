/* PRIME CONSTRUCTION GROUP: the quote form on quote.html. Two modes, set by tools/build.py (WEB3FORMS_KEY):
   - No key (the form has no access_key field): the form sends nothing over the network. When the details are valid it
     opens the visitor's own email app with them (a mailto link to info@primecg.ca), and shows a panel with a button that
     opens that email again, for when the app did not open. The visitor sends the email from their own email app.
   - Key set: the form sends the details itself, in one POST to Web3Forms (W3F_URL, JSON), which emails them to
     info@primecg.ca. When Web3Forms confirms, the form is replaced by a "Request received" panel. When it does not (an
     error answer, no network, no answer within SEND_TIMEOUT), the email-app path above takes over with the same details,
     so a request is never lost without the visitor knowing.
   Spam traps (both modes; audit A9, the owner's choice): a filled honeypot (#q-hpx, off screen), a ticked Web3Forms botcheck
   (key set) or a submit less than TRAP_MS after this script started is taken for a bot. Nothing is sent and no email app
   opens; the "could not be sent" panel shows the email address and the phone number, never a success, so a real person
   caught by mistake knows and can still reach us. No cookie or storage is used for it.
   Nothing typed into the form is ever written to the console or stored. */
(function () {
  'use strict';
  // the time trap's start: when this script started (performance.now(), counted from the page's own start; nothing stored)
  var T0 = now(), TRAP_MS = 3000;  // now() is declared below (hoisted)
  var form = document.getElementById('qform');
  if (!form) return;

  var EMAIL = 'info@primecg.ca', PHONE = '+1 437-771-1517', TEL = 'tel:+14377711517';
  var MSG = {
    // owner (r17): the email app opens on the first valid click, so the lead says so; the second form is for a message
    // too long for the link, where the full message has to be copied into the email before sending (the copy block below says how)
    ready: 'Your email app should now be open with your details. Press Send there. If it did not open, use the button below.',
    readyCut: 'Your email app should now be open with your details. Before you press Send there, copy your full message into the email (see below). If it did not open, use the button below.',
    readyReach: ['If that does not work either, write to ', ' or call ', '.'],  // after the button: the lead already says to use it
    failed: 'Sorry, your request could not be sent.',
    reach: ['Please email ', ' or call ', '.'],
    mailBtn: 'Open email with these details',
    long: 'Your message is too long to pass to your email app in full, so only the first part is in the email. Copy the full message and paste it into the email.',
    copyBtn: 'Copy full message', copied: 'Message copied', copyFail: 'Select the message in the form and copy it',
    cutNote: '[Message shortened: please paste the full message here.]',
    // key set: the leads when Web3Forms did not take the request (the second for a message too long for the link). The email
    // app is opened as in the key-empty mode, but the answer (or the time-out) can come after the browser stops treating it as
    // the visitor's own action, and the browser may then not open it; so these leads do not say that it is open.
    notSent: ['Your request could not be sent from this page. If your email app opened with your details, press Send there. If it did not, use the button below.',
      'Your request could not be sent from this page. If your email app opened with your details, copy your full message into the email (see below) before you press Send there. If it did not, use the button below.'],
    sending: 'Sending…',
    // screen readers only (audit A4), in the hidden live region #q-live
    sendingLive: 'Sending your request…',
    snowOff: 'Snow removal is for commercial properties only, so it was unticked.',
    // the chosen "Best way to reach you" without its field (owner): Call or WhatsApp or text without a phone, Email without an email
    wayPhone: 'Please enter a phone number, or choose Email.',
    wayEmail: 'Please enter an email address, or choose Call.'
  };
  // Chrome and Edge on Windows do not pass a mailto link longer than 2,048 characters to the mail app, so the link stays under that
  var MAX_HREF = 2000;
  // a submit that would open the same email again within this many ms (the second click of a double-click, or a quick
  // second click while the email app is still starting) only rebuilds the panel, so the visitor gets one email, not two
  var OPEN_GAP = 2000;
  // Web3Forms (key set). The request is under 3 KB; Web3Forms normally answers within a second or two. 15 s leaves room
  // for a slow mobile connection, and the visitor is still on the page to use the email fallback when it runs out.
  // A request that times out may still arrive; the fallback email then gives a second copy, never none.
  var W3F_URL = 'https://api.web3forms.com/submit', SEND_TIMEOUT = 15000, FROM_NAME = 'Website quote form';

  var $ = function (id) { return document.getElementById(id); };
  var f = { name: $('q-name'), phone: $('q-phone'), email: $('q-email'), address: $('q-address'), message: $('q-message') };
  var radios = form.querySelectorAll('input[name="type"]'), soonR = form.querySelectorAll('input[name="soon"]'), wayR = form.querySelectorAll('input[name="way"]');
  // the service tick boxes, in the order of the service list (FORM_SERVICES in tools/build.py): several can be ticked, or none
  var svcB = form.querySelectorAll('input[name="service"]');
  var typeBox = form.querySelector('.seg-f');
  var hp = $('q-hpx'), bot = $('q-botcheck'), status = $('q-status'), hint = $('q-hint');
  // the hidden polite live region under the form (audit A4); missing on a quote.html cached from before it, then nothing is said
  var live = $('q-live'), sayTimer = 0;
  // it is emptied first and filled a moment later, so the same words said twice are read twice; '' only empties it
  function say(msg) {
    if (!live) return;
    clearTimeout(sayTimer); live.textContent = '';
    if (msg) sayTimer = setTimeout(function () { live.textContent = msg; }, 100);
  }
  var keyEl = form.querySelector('input[name="access_key"]'), KEY = keyEl ? keyEl.value : '';
  var submit = form.querySelector('.qf-submit'), submitText = submit.firstChild.textContent;
  var tried = false, sending = false;

  /* ---------- property type from ?type=residential|commercial, service from ?service=<slug> ---------- */
  try {
    var qs = new URLSearchParams(location.search);
    var t = (qs.get('type') || '').toLowerCase();
    for (var i = 0; i < radios.length; i++) if (radios[i].value.toLowerCase() === t) radios[i].checked = true;
    // only a box's own slug ticks it; any other value ticks nothing, and the value itself is never written into the page
    var sv = (qs.get('service') || '').toLowerCase();
    for (var j = 0; j < svcB.length; j++) if (svcB[j].getAttribute('data-slug') === sv) svcB[j].checked = true;
  } catch (e) { /* old browser: no preselect */ }

  /* ---------- the ticked services' "For a faster quote, include" lists, above the message box ---------- */
  // One block (tools/build.py): the heading, the address line that every list starts with, then each ticked service's
  // own lines in the order of the boxes, under the service's name once two or more are ticked. The numbers count on
  // through whatever is shown (a CSS counter). Nothing ticked: no block.
  // Its height eases open, shut or to the next size (.qf-hint transition in site.css), so the message box glides instead
  // of jumping; under reduced motion there is no transition and the block just changes. Only content below the boxes moves.
  var RM = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null, hintTimer = 0;
  var hintBox = hint.firstElementChild, hintOf = [];  // hintOf[k]: the list of box k's service, with the service's name row first
  for (var k = 0; k < svcB.length; k++) hintOf[k] = hintBox.querySelector('[data-hint="' + svcB[k].getAttribute('data-slug') + '"]');
  function hintEnd() { clearTimeout(hintTimer); hint.style.height = ''; }
  function show(el, on) { if (el.hidden !== on) return false; el.hidden = !on; return true; }  // true when it changed
  function syncHint(animate) {
    var from = hint.offsetHeight, n = 0, i, changed;
    for (i = 0; i < svcB.length; i++) if (svcB[i].checked) n++;
    changed = show(hintBox, n > 0);
    for (i = 0; i < svcB.length; i++) {
      if (show(hintOf[i], svcB[i].checked)) changed = true;
      if (show(hintOf[i].firstElementChild, n > 1)) changed = true;
    }
    if (!changed) return;
    hintEnd();
    if (!animate || (RM && RM.matches)) return;
    var to = hint.offsetHeight;
    if (to === from) return;
    hint.style.height = from + 'px';
    hint.getBoundingClientRect();  // apply the start height before the end height, so the change is a transition
    hint.style.height = to + 'px';
    hintTimer = setTimeout(hintEnd, 600);  // in case transitionend does not come
  }
  hint.addEventListener('transitionend', function (e) { if (e.target === hint) hintEnd(); });
  for (k = 0; k < svcB.length; k++) svcB[k].addEventListener('change', function () { syncHint(true); });

  /* ---------- snow removal is for commercial properties only ---------- */
  // Ground snow removal is for plazas and large commercial properties (services.html, residential.html), so while
  // Residential is chosen the "Snow removal (commercial)" chip is unticked and disabled (dimmed in site.css; its name says
  // why; a screen reader hears it once, in #q-live, when a tick is actually taken off). Commercial or no type chosen: it can be ticked. Run before the hint is matched to the ticks, at the start,
  // on every change of type and after Back or a reload.
  // A tick that Residential took away (ticked by the visitor or by ?service=snow) is remembered (snowWas) and put back
  // when Commercial is chosen again, so a mis-tap on Residential does not lose it; collect() never sends it with
  // Residential.
  var snowB = form.querySelector('input[name="service"][data-slug="snow"]'), snowWas = false;
  function syncSnow() {
    if (!snowB) return;
    var res = typeValue() === 'Residential';
    if (res) { if (snowB.checked) { snowWas = true; say(MSG.snowOff); } snowB.checked = false; }
    else if (snowB.disabled && snowWas) { snowB.checked = true; snowWas = false; }
    snowB.disabled = res;
  }
  for (k = 0; k < radios.length; k++) radios[k].addEventListener('change', function () { syncSnow(); syncHint(true); });
  syncSnow();
  syncHint(false);
  // After a reload or Back the browser puts back the ticks it remembers, and some browsers do it only after this script
  // has run, without a change event. By the time the page is shown they are all back, so the hint is matched to them
  // again then (nothing happens when the ticks are as they were).
  window.addEventListener('pageshow', function () { syncSnow(); syncHint(true); });

  /* ---------- "Get a free quote" on this page (the header button and the footer link): to the form ---------- */
  // On quote.html both are href="#qform" (page() in tools/build.py): as links to quote.html they loaded the page again and
  // emptied the form (owner). A plain click brings the top of the form into view, with everything typed still in it, and
  // puts the cursor in the first field. On a touch screen the form itself takes the focus instead (only for as long as it
  // has it), so that no keyboard slides up over it and Tab or a screen reader goes on from its start. Without this script
  // the link is a plain jump to the form's place, where the "could not load" or the no-JavaScript note is. Once a request
  // is sent the form is gone, and showDone() makes both links to quote.html again: a new, empty form.
  var jumps = document.querySelectorAll('a[href="#qform"]');
  function toForm(ev) {
    if (form.hidden || ev.button || ev.ctrlKey || ev.metaKey || ev.shiftKey || ev.altKey) return;
    ev.preventDefault();
    form.scrollIntoView({ block: 'start', behavior: RM && !RM.matches ? 'smooth' : 'auto' });
    var fine = window.matchMedia && window.matchMedia('(pointer: fine)').matches;
    if (!fine) form.setAttribute('tabindex', '-1');
    (fine ? f.name : form).focus({ preventScroll: true });
  }
  for (k = 0; k < jumps.length; k++) jumps[k].addEventListener('click', toForm);
  form.addEventListener('blur', function () { form.removeAttribute('tabindex'); });  // the form's own blur (it does not bubble)

  /* ---------- validation ---------- */
  var EMAIL_RE = /^[^\s@]+@[^\s@.]+(\.[^\s@.]+)+$/;
  function checked(list) { for (var i = 0; i < list.length; i++) if (list[i].checked) return list[i].value; return ''; }
  function typeValue() { return checked(radios); }
  // a number we can call (owner; "416-555-010" and "555-0100" used to pass). Written with digits, spaces, ( ) + . and -,
  // with an extension allowed at the end: "ext 5", "ext. 5", "x5" or "#5".
  //  - Canada and the US: ten digits, the first of them 2 to 9, with or without 1 or +1 (or 011 1, 00 1) in front.
  //  - Any other country, +, 011 or 00 (what most other countries dial instead of 011) and the country code, which never
  //    starts with 0: 8 to 15 digits, the 011 or 00 not counted.
  function phoneOk(v) {
    var m = v.match(/^(.*?)\s*(?:ext\.?|x|#)\s*\d{1,6}$/i), n = m ? m[1] : v, d = n.replace(/\D/g, ''), abroad = /^[\s(]*\+/.test(n);
    if (!/^[\d\s()+.\-]+$/.test(n)) return false;
    var out = /^(011|00)/.exec(d);
    if (out) { abroad = true; d = d.slice(out[0].length); }
    return (abroad && d.charAt(0) !== '1' ? /^[2-9]\d{7,14}$/ : /^1?[2-9]\d{9}$/).test(d);
  }
  var RULES = [
    ['name', function () { return f.name.value.trim() ? '' : 'Please enter your name.'; }],
    ['phone', function () {
      var v = f.phone.value.trim();
      return !v || phoneOk(v) ? '' : 'Please check the phone number (10 digits, e.g. 437-771-1517), or use your email instead.';
    }],
    ['email', function () {
      var v = f.email.value.trim();
      return !v || EMAIL_RE.test(v) ? '' : 'Please enter a valid email address, e.g. name@example.com.';
    }],
    // owner (r23): a phone number or an email address, either one (each still checked above when it is filled in)
    ['contact', function () { return f.phone.value.trim() || f.email.value.trim() ? '' : 'Please enter a phone number or an email address.'; }],
    // owner: the chosen "Best way to reach you" needs its own field filled in. Only once a phone or an email is
    // given (none at all is the message above), so a phone or an email is still enough with no way chosen or a matching one.
    ['way', function () { var w = wayWants(); return w === 'phone' ? MSG.wayPhone : w === 'email' ? MSG.wayEmail : ''; }],
    ['address', function () { return f.address.value.trim() ? '' : 'Please enter the property address or city.'; }],
    ['type', function () { return typeValue() ? '' : 'Please choose Residential or Commercial.'; }]
  ];
  // the field the chosen way needs and that is empty, while the other one is filled in: 'phone', 'email' or ''
  function wayWants() {
    var p = f.phone.value.trim(), e = f.email.value.trim(), w = checked(wayR);
    if (!p && !e) return '';
    return w === 'Email' ? (e ? '' : 'email') : w ? (p ? '' : 'phone') : '';
  }
  function shown(key) { return !$('q-' + key + '-err').hidden; }
  // the message is one span, because .err is a flex row: its "!" mark, then the message as one item that wraps as a whole.
  // A phone number in it stays on one line (class nw, as in the panels below; owner). Our own words only (RULES),
  // written as text, so nothing typed into the form is ever read as HTML.
  function errText(err, msg) {
    err.textContent = '';
    if (!msg) return;
    var box = el('span'), parts = msg.split(/(\d{3}-\d{3}-\d{4})/);  // the odd parts are the numbers
    for (var i = 0; i < parts.length; i++) if (parts[i]) box.appendChild(i % 2 ? el('span', 'nw', parts[i]) : document.createTextNode(parts[i]));
    err.appendChild(box);
  }
  function setError(key, msg) {
    var err = $('q-' + key + '-err');
    errText(err, msg); err.hidden = !msg;
    if (key === 'type') { typeBox.classList.toggle('is-bad', !!msg); for (var i = 0; i < radios.length; i++) setInvalid(radios[i], msg); }
    else if (key === 'phone' || key === 'email' || key === 'contact' || key === 'way') {  // the one message for both fields marks both
      var w = shown('way') ? wayWants() : '';  // the way message marks only the field it asks for
      setInvalid(f.phone, shown('phone') || shown('contact') || w === 'phone'); setInvalid(f.email, shown('email') || shown('contact') || w === 'email');
    }
    else setInvalid(f[key], msg);
  }
  function setInvalid(el, msg) { if (msg) el.setAttribute('aria-invalid', 'true'); else el.removeAttribute('aria-invalid'); }
  function check(key) { for (var i = 0; i < RULES.length; i++) if (RULES[i][0] === key) { var m = RULES[i][1](); setError(key, m); return m; } return ''; }
  function validate() {
    var first = null;
    for (var i = 0; i < RULES.length; i++) {
      var key = RULES[i][0];
      if (check(key) && !first) first = key === 'type' ? (form.querySelector('input[name="type"]:checked') || radios[0]) : key === 'contact' ? f.phone : key === 'way' ? f[wayWants()] : f[key];
    }
    return first;
  }
  // after the first submit, errors clear (or update) as the visitor types
  ['name', 'phone', 'email', 'address'].forEach(function (k) {
    var keys = k === 'phone' || k === 'email' ? [k, 'contact', 'way'] : [k];
    function upd() { if (tried) for (var i = 0; i < keys.length; i++) check(keys[i]); }
    f[k].addEventListener('input', upd);
    f[k].addEventListener('blur', upd);
  });
  for (var r = 0; r < radios.length; r++) radios[r].addEventListener('change', function () { if (tried) check('type'); });
  for (r = 0; r < wayR.length; r++) wayR[r].addEventListener('change', function () { if (tried) check('way'); });

  // service: the ticked services' names in the order of the boxes (not the order they were ticked in), joined with
  // " + " ("Roofing + Fencing & Railings"); empty when none is ticked. serviceCount: how many are ticked.
  function collect() {
    var names = [];
    var res = typeValue() === 'Residential';  // never Snow removal with Residential, whatever the browser has put back
    for (var i = 0; i < svcB.length; i++) if (svcB[i].checked && !(res && svcB[i] === snowB)) names.push(svcB[i].value);
    return {
      name: f.name.value.trim(), phone: f.phone.value.trim(), email: f.email.value.trim(), address: f.address.value.trim(),
      type: typeValue(), service: names.join(' + '), serviceCount: names.length, soon: checked(soonR), way: checked(wayR),
      message: f.message.value.trim().replace(/\r?\n/g, '\r\n')
    };
  }

  /* ---------- the subject, for sorting the requests in the inbox (both modes) ---------- */
  // "Quote request: Roofing, Mississauga, As soon as possible": the service, the place (the part of the address after
  // its last comma, or the whole address when it has none; at most 40 characters) and how soon; empty parts are left out.
  // One or two services are named ("Roofing + Fencing & Railings"); three or more are counted ("3 services"), so the
  // subject stays short. The full list is always in the email body and in the Web3Forms request.
  // A last part that is only the province, a postal code or the country ("..., Toronto, ON M5V 2T6", "..., Canada") names
  // no place to sort by, so the part before it is used (the whole field still, when nothing else is left).
  var REGION = /^(?:(?:on|ont\.?|ontario)(?:\s+[a-z]\d[a-z]\s?\d[a-z]\d)?|[a-z]\d[a-z]\s?\d[a-z]\d|canada)$/i;
  function clip(s, n) {  // at most n characters (whole characters only), no trailing space
    var ch = Array.from ? Array.from(s) : s.split('');
    return ch.length > n ? ch.slice(0, n).join('').replace(/\s+$/, '') : s;
  }
  function place(a) {
    var parts = a.split(','), p = '', last = '';
    for (var i = parts.length - 1; i >= 0 && !p; i--) {
      var s = parts[i].trim();  // a trailing comma leaves an empty last part
      if (s && !last) last = s;
      if (s && !REGION.test(s)) p = s;
    }
    return clip(p || last, 40);
  }
  function subject(d) {
    var parts = [d.serviceCount > 2 ? d.serviceCount + ' services' : d.service, place(d.address), d.soon].filter(function (x) { return x; });
    return 'Quote request' + (parts.length ? ': ' + parts.join(', ') : '');
  }

  /* ---------- the email hand-off ---------- */
  // d: the details for the body's lines; whole: the details as typed, for the subject, when d's own lines were shortened
  function mailtoHref(d, whole) {
    var body = ['Hello,', '', 'Name: ' + d.name, 'Phone: ' + d.phone, 'Email: ' + d.email, 'Best way to reach you: ' + d.way, 'Address or city: ' + d.address,
      'Property type: ' + d.type, 'Service: ' + d.service, 'How soon: ' + d.soon, '', 'What needs to be done:', d.message, '', 'Photos attached: yes / no', ''].join('\r\n');
    return 'mailto:' + EMAIL + '?subject=' + encodeURIComponent(subject(whole || d)) + '&body=' + encodeURIComponent(body);
  }
  // the link for these details; a message too long for the link is cut (whole characters only) and marked.
  // The message is cut first: with all eight services ticked the fixed lines take about 750 of the link's characters, which
  // leaves the typed details and the message about 1,250. Should the typed one-line details leave no room for even the
  // start of the message (far more than a name, a phone number, an email address and an address take), the name and the
  // address are shortened, to 80 characters each, then less, as the photos link does (photosHref); the phone number and
  // the email address, which a reply depends on, only when that is not enough. A shortened line ends in "...". The
  // message then gets the room that is left: all of it when it fits, else its start with the note. So the link never
  // passes MAX_HREF, whatever is typed, and `cut` says whether the message itself was shortened (the panel's copy block
  // is about the message only). The subject still names the place from the address as typed.
  function build(d) {
    var href = mailtoHref(d);
    if (href.length <= MAX_HREF) return { href: href, cut: false };
    var chars = Array.from ? Array.from(d.message) : d.message.split(''), fit = {}, cut = true, ok, k, n;
    for (k in d) fit[k] = d[k];
    function fits() { return mailtoHref(fit, d).length <= MAX_HREF; }
    // the first n characters of the message with the note under them: true when the link takes that
    function start(n) { fit.message = chars.slice(0, n).join('').replace(/\s+$/, '') + '\r\n' + MSG.cutNote; return fits(); }
    // the longest start of the message that fits beside fit's other lines; false when not even its first character does
    function cutMessage() {
      var lo = 0, hi = chars.length, mid;
      while (lo < hi) { mid = (lo + hi + 1) >> 1; if (start(mid)) lo = mid; else hi = mid - 1; }
      return lo > 0 && start(lo);
    }
    function capped(s, n) { var c = clip(s, n) + '...'; return c.length < s.length ? c : s; }  // only when that makes it shorter
    // the name and the address at most n characters, the phone number and the email address too when `all`; then the
    // whole message when it fits now, else its start
    function shorten(n, all) {
      fit.name = capped(d.name, n); fit.address = capped(d.address, n);
      if (all) { fit.phone = capped(d.phone, n); fit.email = capped(d.email, n); }
      fit.message = d.message; cut = !fits();
      return !cut || cutMessage();
    }
    ok = cutMessage();
    for (n = 80; n >= 10 && !ok; n -= 10) ok = shorten(n, false);
    for (n = 80; n >= 0 && !ok; n -= 10) ok = shorten(n, true);
    return { href: mailtoHref(fit, d), cut: cut };
  }
  function copyText(t, done) {
    function legacy() {
      var ta = el('textarea'), ok = false; ta.value = t; ta.setAttribute('readonly', ''); ta.style.cssText = 'position:fixed;top:0;left:-9999px;opacity:0';
      document.body.appendChild(ta); ta.select();
      try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
      document.body.removeChild(ta); done(ok);
    }
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(t).then(function () { done(true); }, legacy);
    else legacy();
  }
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; }
  function link(href, text) { var a = el('a', '', text); a.href = href; return a; }
  function showStatus(kind, nodes) {
    status.textContent = '';
    status.className = 'qf-status is-' + kind;
    for (var i = 0; i < nodes.length; i++) status.appendChild(nodes[i]);
    status.focus();
  }
  var MAIL_SVG_I = '<svg class="i-mail" viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><rect x="3.5" y="5.5" width="17" height="13" rx="1.5"/><path d="m4.5 7 7.5 6 7.5-6"/></svg>';
  // the email panel: the bold lead (its second form when the message had to be cut), the button that opens the email
  // (built from the current details at every change, so an edit after "Continue to email" is never lost), a note with
  // a copy button when the message had to be cut, then the address and phone number for when no email app opens
  var ready = null, opened = { at: -Infinity, href: '' };  // opened: the last email opened by a submit (when, which link)
  function now() { return window.performance && performance.now ? performance.now() : new Date().getTime(); }
  function clearStatus() { ready = null; status.textContent = ''; status.className = 'qf-status'; }
  function refresh() {
    if (!ready) return;
    var r = build(collect()), lead = ready.leads[r.cut ? 1 : 0];
    ready.btn.href = r.href; ready.cut.hidden = !r.cut;
    if (ready.lead.textContent !== lead) ready.lead.textContent = lead;  // only on a change, so the live region does not repeat it at every key
  }
  // leads: [the lead, the lead when the message had to be cut]
  function showFallback(leads, reach, kind) {
    var p = el('p', 'qf-lead'), b = el('b'); p.appendChild(b);
    // its links are marked data-mail-menu like every email link on the site: on a computer a click opens the "Email us"
    // panel (assets/site.js), with these details for Gmail and Outlook.com
    var btn = el('a', 'btn btn-mail qf-mailto'); btn.setAttribute('data-mail-menu', '');
    btn.innerHTML = MAIL_SVG_I;
    btn.appendChild(el('span', '', MSG.mailBtn));
    btn.addEventListener('click', function (ev) {
      var bad = validate();
      if (bad) { ev.preventDefault(); clearStatus(); bad.focus(); return; }
      refresh();
    });
    var cut = el('div', 'qf-cut'); cut.appendChild(el('p', '', MSG.long));
    var cb = el('button', 'btn btn-line qf-copy'); cb.type = 'button'; cb.appendChild(el('span', '', MSG.copyBtn));
    cb.addEventListener('click', function () {
      copyText(f.message.value, function (ok) { cb.firstChild.textContent = ok ? MSG.copied : MSG.copyFail; });
    });
    cut.appendChild(cb);
    var q = el('p', 'qf-reach'); q.appendChild(document.createTextNode(reach[0]));
    var ml = link('mailto:' + EMAIL, ''); ml.className = 'mail-link'; ml.setAttribute('data-mail-menu', ''); ml.innerHTML = MAIL_SVG_I; ml.appendChild(el('span', '', EMAIL)); q.appendChild(ml); q.appendChild(document.createTextNode(reach[1]));
    var tl = link(TEL, PHONE); tl.className = 'nw'; q.appendChild(tl); q.appendChild(document.createTextNode(reach[2]));
    ready = { btn: btn, cut: cut, lead: b, leads: leads };
    refresh();  // the lead, the link and the cut note are filled in before the panel is shown and announced
    showStatus(kind, [p, btn, cut, q]);
  }
  form.addEventListener('input', refresh);
  form.addEventListener('change', refresh);
  // the panel, then (owner, r17) the email opened straight away; the panel stays as the backup. This clicks the panel's
  // own link, so the email app gets exactly the link the button carries, and browsers, phones and in-app browsers treat
  // it as a tap on an ordinary email link. On submit it runs inside the visitor's click or Enter, because browsers let a
  // page open another app only during the visitor's own action. The same email is not opened twice within OPEN_GAP
  // (a double-click); changed details, a later submit and the panel button itself always open it.
  function handOff(leads, reach, kind) {
    showFallback(leads, reach, kind);
    var btn = ready.btn, href = btn.getAttribute('href'), t = now();
    // this opening is the form's, not a click on the link, so it is the plain mailto: the "Email us" panel (site.js) is
    // for the visitor's own clicks, and the mark is off while this one runs (click() runs the listeners at once)
    if (href !== opened.href || t - opened.at > OPEN_GAP) {
      opened = { at: t, href: href };
      btn.removeAttribute('data-mail-menu'); btn.click(); btn.setAttribute('data-mail-menu', '');
    }
  }

  /* ---------- key set: send through Web3Forms ---------- */
  // the request: the key, the subject, the sender name shown in the inbox, the visitor's details (empty ones left out)
  // and, when an email address is given, replyto, so a reply goes to the visitor
  function payload(d) {
    var p = { access_key: KEY, subject: subject(d), from_name: FROM_NAME };
    var map = [['name', d.name], ['phone', d.phone], ['email', d.email], ['address', d.address], ['type', d.type], ['service', d.service],
      ['how_soon', d.soon], ['best_way', d.way], ['message', d.message.replace(/\r\n/g, '\n')]];
    for (var i = 0; i < map.length; i++) if (map[i][1]) p[map[i][0]] = map[i][1];
    if (d.email) p.replyto = d.email;
    return p;
  }
  function busy(on) {
    sending = on;
    // a second click or Enter while sending does nothing (the submit handler checks `sending`). The button is marked
    // aria-disabled, not disabled: a disabled button would drop the keyboard focus to the page for up to SEND_TIMEOUT.
    if (on) submit.setAttribute('aria-disabled', 'true'); else submit.removeAttribute('aria-disabled');
    submit.firstChild.textContent = on ? MSG.sending : submitText;
    if (on) form.setAttribute('aria-busy', 'true'); else form.removeAttribute('aria-busy');
    say(on ? MSG.sendingLive : '');  // the panel that follows is announced itself
  }
  function send(d) {
    var done = false, ctrl = window.AbortController ? new AbortController() : null, timer;
    function finish(ok) {
      if (done) return;  // one outcome per request: a late answer after the time-out changes nothing
      done = true; clearTimeout(timer); busy(false);
      if (ok) showDone(d);
      else handOff(MSG.notSent, MSG.readyReach, 'warn');
    }
    busy(true); clearStatus();
    timer = setTimeout(function () { if (ctrl) ctrl.abort(); finish(false); }, SEND_TIMEOUT);
    try {
      fetch(W3F_URL, { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify(payload(d)), signal: ctrl ? ctrl.signal : undefined })
        .then(function (res) { return res.json().then(function (j) { return res.ok && !!j && j.success === true; }); })
        .then(finish, function () { finish(false); });
    } catch (e) { finish(false); }  // no fetch at all: straight to the email app, still inside the visitor's click
  }
  // the "Request received" panel in place of the form, from the template in quote.html; it gets the focus, as the status panel does
  // the name and the address are shortened (to 80 characters, then less) when the link would pass MAX_HREF
  function photosHref(d) {
    for (var n = 80; ; n -= 10) {
      var nm = clip(d.name, n), line = 'Photos for my quote request: ' + [nm, clip(d.address, n), d.service].filter(function (x) { return x; }).join(', ');
      var href = 'mailto:' + EMAIL + '?subject=' + encodeURIComponent('Photos for my quote request: ' + nm) + '&body=' + encodeURIComponent(line + '\r\n');
      if (href.length <= MAX_HREF || n <= 10) return href;
    }
  }
  function showDone(d) {
    var box = $('q-done'), tpl = $('q-done-t');
    box.textContent = '';
    box.appendChild(document.importNode(tpl.content, true));
    // the contact as typed, so that a wrong number or address is seen at once: the chosen way's own first (none chosen: the
    // phone number, as in the form), then the other one when both were given. Missing in a quote.html cached from before.
    var at = box.querySelector('[data-f="contact"]');
    if (at) (d.way === 'Email' ? [d.email, d.phone] : [d.phone, d.email]).filter(function (x) { return x; }).forEach(function (x, n) {
      if (n) at.appendChild(document.createTextNode(' or '));
      at.appendChild(el('b', '', x));  // el() writes it as text, never as HTML
    });
    var svc = box.querySelector('[data-f="service"]');
    if (d.service) svc.querySelector('dd').textContent = d.service; else svc.parentNode.removeChild(svc);
    box.querySelector('[data-f="address"] dd').textContent = d.address;
    box.querySelector('.qf-photos').href = photosHref(d);
    box.className = 'qf-status qf-done is-ok';
    form.hidden = true;
    box.parentNode.classList.add('is-sent');  // on a phone the page's own "What happens next" under the card goes (site.css)
    for (var i = 0; i < jumps.length; i++) jumps[i].setAttribute('href', 'quote.html');  // the form is gone: a new one
    box.focus();
  }

  /* ---------- submit: validate, then send (key set) or hand the details to the visitor's email app ---------- */
  form.addEventListener('submit', function (ev) {
    ev.preventDefault();
    if (sending) return;
    tried = true;
    var bad = validate();
    if (bad) { clearStatus(); bad.focus(); return; }
    // a spam trap (our honeypot filled, Web3Forms' botcheck ticked, or a submit within TRAP_MS of the script's start): nothing
    // is sent and no email app opens; it is reported as not sent, with the address and the phone number (never a success,
    // so a real person caught by mistake still knows and can reach us). A later submit with the traps clear goes as usual.
    // hp may be missing on a quote.html cached from before the honeypot's rename (the host ignores ?v=): the other traps still work.
    if ((hp && hp.value) || (bot && bot.checked) || now() - T0 < TRAP_MS) { showFallback([MSG.failed, MSG.failed], MSG.reach, 'warn'); return; }
    if (KEY) { send(collect()); return; }
    handOff([MSG.ready, MSG.readyCut], MSG.readyReach, 'next');
  });

  // set up: only now show the form (site.css hides .qform until it has class is-ready)
  form.classList.add('is-ready');
})();
