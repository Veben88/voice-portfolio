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

  /* ===================== Плеер ===================== */
  var modal = $('vo-modal');
  var lastFocus = null;

  function openModal(v) {
    lastFocus = document.activeElement;
    $('vo-mcat').textContent = v.cat;
    $('vo-mtitle').textContent = v.title;
    $('vo-mmeta').textContent = v.meta;
    var box = $('vo-video');
    box.innerHTML = '';
    box.appendChild(playerFor(v.url, v.title));
    modal.classList.add('vo-show');
    document.body.classList.add('vo-lock');
    $('vo-close').focus();
  }

  function closeModal() {
    if (!modal.classList.contains('vo-show')) return;
    modal.classList.remove('vo-show');
    document.body.classList.remove('vo-lock');
    $('vo-video').innerHTML = '';
    if (lastFocus && lastFocus.focus) lastFocus.focus();
  }

  grid.addEventListener('click', function (e) {
    var card = e.target.closest('.vo-card');
    if (card) openModal(videos[+card.getAttribute('data-i')]);
  });
  $('vo-close').addEventListener('click', closeModal);
  modal.addEventListener('click', function (e) { if (e.target === modal) closeModal(); });

  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') {
      closeModal();
      if (nav.classList.contains('vo-show')) { setMenu(false); burger.focus(); }
    }
    // Фокус не уходит из открытого плеера
    if (e.key === 'Tab' && modal.classList.contains('vo-show')) {
      var f = modal.querySelectorAll('button, iframe, video, audio, a[href]');
      if (!f.length) return;
      var first = f[0];
      var last = f[f.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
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

  function showDone() {
    form.style.display = 'none';
    done.style.display = 'flex';
    $('vo-donetitle').focus();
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
    err.textContent = '';
    var f = form.elements;

    // Ловушка: поле website скрыто от людей, его заполняют только боты. Делаем вид, что всё отправлено.
    if (f.website.value) { showDone(); return; }

    if (!f.name.value.trim() || !f.contact.value.trim()) {
      err.textContent = 'Укажите имя и контакт для связи.';
      (f.name.value.trim() ? f.contact : f.name).focus();
      return;
    }
    if (!$('vo-agree').checked) {
      err.textContent = 'Нужно согласие на обработку персональных данных.';
      $('vo-agree').focus();
      return;
    }

    var data = {
      name: f.name.value.trim(),
      contact: f.contact.value.trim(),
      type: type,
      volume: f.volume.value.trim(),
      deadline: f.deadline.value,
      description: f.description.value.trim(),
      link: f.link.value.trim(),
      website: f.website.value
    };

    if (CONFIG.formEndpoint) {
      // Заявка уходит в Cloudflare Worker (worker/telegram-worker.js), он пересылает её в Telegram
      send.disabled = true;
      fetch(CONFIG.formEndpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify(data)
      })
        .then(function (r) {
          if (!r.ok) throw new Error('HTTP ' + r.status);
          showDone();
        })
        .catch(function () {
          err.textContent = 'Не удалось отправить заявку. Напишите мне в Telegram.';
        })
        .then(function () { send.disabled = false; });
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
    mail.href = 'mailto:' + CONFIG.formEmail +
      '?subject=' + encodeURIComponent('Заказ озвучки: ' + data.type) +
      '&body=' + encodeURIComponent(body);
    mail.style.display = '';
    $('vo-donetxt').textContent = 'Заявка готова. Нажмите кнопку ниже, чтобы отправить её письмом.';
    showDone();
  });
})();
