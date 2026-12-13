/*
 * Иван Шубин — сайт-портфолио. Анимации счётчиков, меню, фильтр работ, плеер, форма заказа.
 * Перенесено из _source/3-script.html. Ролики теперь лежат в data/videos.json.
 */
(function () {
  'use strict';

  /* ===================== Настройки ===================== */
  var CONFIG = {
    photo: 'assets/actor.webp',
    name: 'ИВАН ШУБИН',
    name2: 'Иван Шубин',
    phone: '+7 914 405-90-52',
    telegramLink: 'https://t.me/veben8',
    // Адрес Cloudflare Worker, который пересылает заявку в Telegram,
    // например 'https://voice-order.ваш-поддомен.workers.dev' (см. README, раздел 6).
    // Пока пусто, заявка собирается в письмо: кнопка-ссылка mailto: на formEmail.
    formEndpoint: 'https://morning-wind-45e6.vanya-shubin-030.workers.dev/',
    formEmail: 'vanya.shubin.030@gmail.com',
    videosUrl: 'data/videos.json',
    stats: [100, 10, 25]
  };

  var FILTERS = ['Все', 'Дубляж', 'Реклама', 'Анимация', 'Аудиокниги', 'Игры'];
  var TYPES = ['Дубляж', 'Реклама', 'Анимация', 'Аудиокнига', 'Игра', 'Другое'];
  var DONE_TEXT = 'Спасибо! Отвечу в течение [24 часов] на указанный контакт.';
  var STRIPES = 'repeating-linear-gradient(135deg,#343841 0,#343841 12px,#2f333b 12px,#2f333b 24px)';
  var NO_URL_TEXT = '[ВСТРОЕННЫЙ ВИДЕОПЛЕЕР — добавьте ссылку на ролик в настройках]';

  var root = document.getElementById('vo-top');
  function $(id) { return document.getElementById(id); }
  function each(list, fn) { Array.prototype.forEach.call(list, fn); }
  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }
  function isHttp(url) { return /^https?:\/\//i.test(url || ''); }

  var reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ===================== Данные из CONFIG ===================== */
  each(root.querySelectorAll('[data-vo="name"]'), function (n) { n.textContent = CONFIG.name; });
  each(root.querySelectorAll('[data-vo="name2"]'), function (n) { n.textContent = CONFIG.name2; });
  each(root.querySelectorAll('[data-vo="phone"]'), function (n) {
    n.textContent = CONFIG.phone;
    if (n.tagName === 'A') n.href = 'tel:' + CONFIG.phone.replace(/[^\d+]/g, '');
  });
  $('vo-tg').href = CONFIG.telegramLink;
  var img = $('vo-img');
  if (CONFIG.photo && img.getAttribute('src') !== CONFIG.photo) img.src = CONFIG.photo;

  /* ===================== Мобильное меню ===================== */
  var nav = $('vo-nav');
  var burger = $('vo-burger');
  function setMenu(open) {
    nav.classList.toggle('vo-show', open);
    burger.setAttribute('aria-expanded', open ? 'true' : 'false');
    burger.setAttribute('aria-label', open ? 'Закрыть меню' : 'Открыть меню');
  }
  burger.addEventListener('click', function () { setMenu(!nav.classList.contains('vo-show')); });
  each(nav.querySelectorAll('a'), function (a) {
    a.addEventListener('click', function () { setMenu(false); });
  });

  /* ===================== Счётчики 100+ / 10 / 25+ ===================== */
  var counters = root.querySelectorAll('[data-count]');
  each(counters, function (n, i) { n.setAttribute('data-count', CONFIG.stats[i]); });
  if (reduceMotion) {
    each(counters, function (n) { n.textContent = n.getAttribute('data-count'); });
  } else {
    var start = performance.now() + 1600;
    var tick = function (now) {
      var p = Math.min(1, Math.max(0, (now - start) / 2200));
      var eased = 1 - Math.pow(1 - p, 3);
      each(counters, function (n) { n.textContent = Math.round(+n.getAttribute('data-count') * eased); });
      if (p < 1) requestAnimationFrame(tick);
    };
    tick(performance.now());
  }

  /* ===================== Ссылки на ролики ===================== */
  function youtubeId(url) {
    var m = String(url || '').match(/(?:youtu\.be\/|youtube(?:-nocookie)?\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/|live\/))([\w-]{11})/);
    return m ? m[1] : null;
  }

  function thumbFor(item) {
    if (item.thumb) return item.thumb;
    var id = youtubeId(item.url);
    return id ? 'https://img.youtube.com/vi/' + id + '/hqdefault.jpg' : '';
  }

  function iframe(src, allow, title) {
    var f = document.createElement('iframe');
    f.src = src;
    f.allow = allow;
    f.setAttribute('allowfullscreen', '');
    f.title = title || 'Видеоплеер';
    return f;
  }

  // Возвращает элемент для плеера: YouTube, Rutube, VK Видео, mp4/webm, mp3/wav/ogg/m4a
  function playerFor(url, title) {
    url = String(url || '').trim();
    if (!url) return document.createTextNode(NO_URL_TEXT);
    if (!isHttp(url)) return document.createTextNode('Ссылка на ролик должна начинаться с https://');

    var yt = youtubeId(url);
    if (yt) {
      return iframe('https://www.youtube.com/embed/' + yt + '?autoplay=1&rel=0',
        'autoplay; encrypted-media; picture-in-picture; fullscreen', title);
    }

    var rt = url.match(/rutube\.ru\/(?:video|play\/embed|shorts)\/([\w]+)/);
    if (rt) {
      return iframe('https://rutube.ru/play/embed/' + rt[1], 'autoplay; clipboard-write; fullscreen', title);
    }

    if (/vk(?:video)?\.(?:com|ru)\/video_ext\.php/.test(url)) {
      return iframe(url, 'autoplay; encrypted-media; fullscreen; picture-in-picture', title);
    }
    var vk = url.match(/(?:vk\.com|vk\.ru|vkvideo\.ru)\/(?:[^?#]*[?&]z=)?(?:video|clip)(-?\d+)_(\d+)/);
    if (vk) {
      return iframe('https://vk.com/video_ext.php?oid=' + vk[1] + '&id=' + vk[2] + '&hd=2&autoplay=1',
        'autoplay; encrypted-media; fullscreen; picture-in-picture', title);
    }

    if (/\.(mp4|webm|mov)(\?|#|$)/i.test(url)) {
      var v = document.createElement('video');
      v.src = url;
      v.controls = true;
      v.autoplay = true;
      v.playsInline = true;
      v.style.width = '100%';
      v.style.height = '100%';
      return v;
    }
    if (/\.(mp3|wav|ogg|m4a|aac)(\?|#|$)/i.test(url)) {
      var a = document.createElement('audio');
      a.src = url;
      a.controls = true;
      a.autoplay = true;
      a.style.width = '90%';
      return a;
    }
    return iframe(url, 'autoplay; encrypted-media; fullscreen', title);
  }

  /* ===================== Работы: фильтр и карточки ===================== */
  var videos = [];
  var current = 'Все';
  var chips = $('vo-chips');
  var grid = $('vo-grid');

  function renderChips() {
    var cats = FILTERS.slice();
    videos.forEach(function (v) { if (v.cat && cats.indexOf(v.cat) < 0) cats.push(v.cat); });
    chips.innerHTML = '';
    cats.forEach(function (c) {
      var b = el('button', 'vo-chip' + (c === current ? ' vo-on' : ''), c);
      b.type = 'button';
      b.setAttribute('data-c', c);
      b.setAttribute('aria-pressed', c === current ? 'true' : 'false');
      chips.appendChild(b);
    });
  }

  function renderGrid() {
    grid.innerHTML = '';
    var shown = 0;
    videos.forEach(function (v, i) {
      if (current !== 'Все' && v.cat !== current) return;
      shown++;
      var card = el('button', 'vo-card');
      card.type = 'button';
      card.setAttribute('data-i', i);

      var thumb = el('span', 'vo-thumb');
      var src = thumbFor(v);
      // Полосатый фон остаётся подложкой, если превью не загрузится
      if (src) thumb.style.backgroundImage = 'url("' + src.replace(/["\\\n\r]/g, '') + '"), ' + STRIPES;
      var play = el('u');
      play.innerHTML = '<svg width="22" height="22" viewBox="0 0 24 24" fill="#1F2227" aria-hidden="true"><path d="M7 4.5v15l12-7.5z"/></svg>';
      thumb.appendChild(play);

      var body = el('span', 'vo-cardb');
      body.appendChild(el('span', 'vo-badge', v.cat));
      body.appendChild(el('span', 'vo-ct', v.title));
      body.appendChild(el('span', 'vo-cm', v.meta));

      card.appendChild(thumb);
      card.appendChild(body);
      grid.appendChild(card);
    });
    if (!shown) grid.appendChild(el('p', 'vo-empty', 'В этой категории пока нет работ.'));
  }

  chips.addEventListener('click', function (e) {
    var b = e.target.closest('.vo-chip');
    if (!b) return;
    current = b.getAttribute('data-c');
    renderChips();
    renderGrid();
    var active = chips.querySelector('.vo-on');
    if (active) active.focus();
  });

  renderChips();
  fetch(CONFIG.videosUrl, { cache: 'no-cache' })
    .then(function (r) {
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return r.json();
    })
    .then(function (data) {
      videos = (Array.isArray(data) ? data : []).filter(function (v) {
        return v && typeof v === 'object' && !v.hidden;
      }).map(function (v) {
        return {
          cat: String(v.cat || ''),
          title: String(v.title || ''),
          meta: String(v.meta || ''),
          url: String(v.url || ''),
          thumb: String(v.thumb || '')
        };
      });
      renderChips();
      renderGrid();
    })
    .catch(function () {
      grid.innerHTML = '';
      grid.appendChild(el('p', 'vo-empty', 'Не удалось загрузить список работ. Обновите страницу чуть позже.'));
    });

  /* ===================== Окна: плеер и уведомление ===================== */
  var modal = $('vo-modal');
  var notice = buildNotice();
  var lastFocus = null;

  function lockPage(on) { document.body.classList.toggle('vo-lock', on); }

  function openModal(v) {
    lastFocus = document.activeElement;
    $('vo-mcat').textContent = v.cat;
    $('vo-mtitle').textContent = v.title;
    $('vo-mmeta').textContent = v.meta;
    var box = $('vo-video');
    box.innerHTML = '';
    box.appendChild(playerFor(v.url, v.title));
    modal.classList.add('vo-show');
    lockPage(true);
    $('vo-close').focus();
  }

  function closeModal() {
    if (!modal.classList.contains('vo-show')) return;
    modal.classList.remove('vo-show');
    lockPage(false);
    $('vo-video').innerHTML = '';
    if (lastFocus && lastFocus.focus) lastFocus.focus();
  }

  grid.addEventListener('click', function (e) {
    var card = e.target.closest('.vo-card');
    if (card) openModal(videos[+card.getAttribute('data-i')]);
  });
  $('vo-close').addEventListener('click', closeModal);
  modal.addEventListener('click', function (e) { if (e.target === modal) closeModal(); });

  // Окно уведомления о заявке создаётся из JS: так оно не зависит от версии index.html
  function buildNotice() {
    var wrap = el('div', 'vo-modal vo-notice');
    wrap.id = 'vo-notice';
    wrap.setAttribute('role', 'dialog');
    wrap.setAttribute('aria-modal', 'true');
    wrap.setAttribute('aria-labelledby', 'vo-ntitle');
    wrap.setAttribute('aria-describedby', 'vo-ntext');
    wrap.innerHTML =
      '<div class="vo-nbox">' +
        '<svg class="vo-nicon" width="56" height="56" viewBox="0 0 24 24" fill="none" stroke="#1F2227" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><path class="vo-nok" d="m8 12.5 3 3 5-6"/><path class="vo-nerr" d="M15 9l-6 6M9 9l6 6"/></svg>' +
        '<div class="vo-disp" id="vo-ntitle"></div>' +
        '<p id="vo-ntext"></p>' +
        '<div class="vo-nactions">' +
          '<a class="vo-pill vo-dark" id="vo-nlink" href="#" target="_blank" rel="noopener"><span></span> <i><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#1F2227" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg></i></a>' +
          '<button class="vo-ghost" type="button" id="vo-nclose">Хорошо</button>' +
        '</div>' +
      '</div>';
    root.appendChild(wrap);
    wrap.addEventListener('click', function (e) { if (e.target === wrap) closeNotice(); });
    wrap.querySelector('#vo-nclose').addEventListener('click', closeNotice);
    wrap.querySelector('#vo-nlink').addEventListener('click', function () { setTimeout(closeNotice, 0); });
    return wrap;
  }

  // opts: { ok, title, text, link: { href, text, newTab }, returnTo: элемент для фокуса после закрытия }
  var noticeReturn = null;
  function showNotice(opts) {
    noticeReturn = opts.returnTo || null;
    notice.classList.toggle('vo-nfail', !opts.ok);
    notice.querySelector('#vo-ntitle').textContent = opts.title;
    notice.querySelector('#vo-ntext').textContent = opts.text;
    var link = notice.querySelector('#vo-nlink');
    if (opts.link) {
      link.href = opts.link.href;
      link.querySelector('span').textContent = opts.link.text;
      if (opts.link.newTab) link.setAttribute('target', '_blank'); else link.removeAttribute('target');
      link.style.display = '';
    } else {
      link.style.display = 'none';
    }
    notice.classList.add('vo-show');
    lockPage(true);
    notice.querySelector('#vo-nclose').focus();
  }

  function closeNotice() {
    if (!notice.classList.contains('vo-show')) return;
    notice.classList.remove('vo-show');
    lockPage(false);
    if (noticeReturn && noticeReturn.focus) noticeReturn.focus();
  }

  function trapFocus(box, e) {
    var f = Array.prototype.filter.call(
      box.querySelectorAll('button, iframe, video, audio, a[href]'),
      function (n) { return n.offsetParent !== null; }
    );
    if (!f.length) return;
    var first = f[0];
    var last = f[f.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  }

  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') {
      if (notice.classList.contains('vo-show')) { closeNotice(); return; }
      closeModal();
      if (nav.classList.contains('vo-show')) { setMenu(false); burger.focus(); }
    }
    // Фокус не уходит из открытого окна
    if (e.key === 'Tab') {
      if (notice.classList.contains('vo-show')) trapFocus(notice, e);
      else if (modal.classList.contains('vo-show')) trapFocus(modal, e);
    }
  });

  /* ===================== Форма заказа ===================== */
  var type = TYPES[0];
  var typesBox = $('vo-types');

  function renderTypes() {
    typesBox.innerHTML = '';
    TYPES.forEach(function (t) {
      var b = el('button', 'vo-type' + (t === type ? ' vo-on' : ''), t);
      b.type = 'button';
      b.setAttribute('data-t', t);
      b.setAttribute('aria-pressed', t === type ? 'true' : 'false');
      typesBox.appendChild(b);
    });
  }
  renderTypes();
  typesBox.addEventListener('click', function (e) {
    var b = e.target.closest('.vo-type');
    if (!b) return;
    type = b.getAttribute('data-t');
    renderTypes();
    var active = typesBox.querySelector('.vo-on');
    if (active) active.focus();
  });

  var form = $('vo-form');
  var done = $('vo-done');
  var err = $('vo-err');
  var send = $('vo-send');
  var mail = $('vo-mail');
  var sendLabel = send.querySelector('.vo-sendtxt');
  var SEND_TEXT = 'Отправить заявку';
  var FAIL_TEXT = 'Не удалось отправить заявку. Напишите мне в Telegram.';

  // Значение поля по имени; пустая строка, если поля нет (например, в старой версии страницы из кэша)
  function val(name) {
    var n = form.elements[name];
    return n && typeof n.value === 'string' ? n.value : '';
  }

  function setSending(on) {
    send.disabled = on;
    send.setAttribute('aria-busy', on ? 'true' : 'false');
    if (sendLabel) sendLabel.textContent = on ? 'Отправляю…' : SEND_TEXT;
  }

  function showDone() {
    form.style.display = 'none';
    done.style.display = 'flex';
  }

  function sentOk() {
    showDone();
    showNotice({
      ok: true,
      title: 'Заявка отправлена',
      text: DONE_TEXT,
      returnTo: $('vo-donetitle')
    });
  }

  function sendFailed() {
    err.textContent = FAIL_TEXT;
    showNotice({
      ok: false,
      title: 'Не отправилось',
      text: 'Не удалось отправить заявку. Проверьте интернет и попробуйте ещё раз или напишите мне в Telegram.',
      link: { href: CONFIG.telegramLink, text: 'Написать в Telegram', newTab: true },
      returnTo: send
    });
  }

  $('vo-again').addEventListener('click', function () {
    mail.style.display = 'none';
    mail.setAttribute('href', '#');
    $('vo-donetxt').textContent = DONE_TEXT;
    form.reset();
    type = TYPES[0];
    renderTypes();
    err.textContent = '';
    form.style.display = '';
    done.style.display = 'none';
    $('vo-name').focus();
  });

  form.addEventListener('submit', function (e) {
    e.preventDefault();
    try {
      submitOrder();
    } catch (ex) {
      // Что бы ни случилось, человек должен увидеть результат, а не «ничего»
      setSending(false);
      sendFailed();
    }
  });

  function submitOrder() {
    err.textContent = '';
    var f = form.elements;

    // Ловушка: поле website скрыто от людей, его заполняют только боты. Делаем вид, что всё отправлено.
    var trap = val('website') || val('_gotcha');
    if (trap) { sentOk(); return; }

    if (!val('name').trim() || !val('contact').trim()) {
      err.textContent = 'Укажите имя и контакт для связи.';
      (val('name').trim() ? f.contact : f.name).focus();
      return;
    }
    if (!$('vo-agree').checked) {
      err.textContent = 'Нужно согласие на обработку персональных данных.';
      $('vo-agree').focus();
      return;
    }

    var data = {
      name: val('name').trim(),
      contact: val('contact').trim(),
      type: type,
      volume: val('volume').trim(),
      deadline: val('deadline'),
      description: val('description').trim(),
      link: val('link').trim(),
      website: ''
    };

    if (CONFIG.formEndpoint) {
      // Заявка уходит в Cloudflare Worker (worker/telegram-worker.js), он пересылает её в Telegram
      setSending(true);
      var ctrl = window.AbortController ? new AbortController() : null;
      var timer = ctrl ? setTimeout(function () { ctrl.abort(); }, 20000) : null;
      fetch(CONFIG.formEndpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify(data),
        signal: ctrl ? ctrl.signal : undefined
      })
        .then(function (r) {
          if (!r.ok) throw new Error('HTTP ' + r.status);
          sentOk();
        })
        .catch(sendFailed)
        .then(function () {
          if (timer) clearTimeout(timer);
          setSending(false);
        });
      return;
    }

    // Запасной вариант, пока formEndpoint пуст: письмо открывается кликом по ссылке mailto:
    var body = 'Имя: ' + data.name +
      '\nКонтакт: ' + data.contact +
      '\nТип проекта: ' + data.type +
      '\nОбъём: ' + data.volume +
      '\nДедлайн: ' + data.deadline +
      '\nОписание: ' + data.description +
      '\nСсылка: ' + data.link;
    var href = 'mailto:' + CONFIG.formEmail +
      '?subject=' + encodeURIComponent('Заказ озвучки: ' + data.type) +
      '&body=' + encodeURIComponent(body);
    mail.href = href;
    mail.style.display = '';
    $('vo-donetxt').textContent = 'Заявка готова. Нажмите кнопку ниже, чтобы отправить её письмом.';
    showDone();
    showNotice({
      ok: true,
      title: 'Заявка готова',
      text: 'Осталось отправить её письмом: нажмите кнопку ниже, откроется почта с заполненной заявкой.',
      link: { href: href, text: 'Открыть письмо', newTab: false },
      returnTo: $('vo-donetitle')
    });
  }
})();
