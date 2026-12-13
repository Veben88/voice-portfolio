/*
 * Админка роликов: читает и коммитит data/videos.json через GitHub REST API.
 * Токен хранится только в localStorage этого браузера и отправляется только на api.github.com
 * (это дополнительно ограничено Content-Security-Policy в admin/index.html).
 */
(function () {
  'use strict';

  var API = 'https://api.github.com';
  var LS = { token: 'vo_admin_token', settings: 'vo_admin_settings' };
  var CATS = ['Дубляж', 'Реклама', 'Анимация', 'Аудиокниги', 'Игры'];

  function $(id) { return document.getElementById(id); }
  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }

  var state = { items: [], sha: null, dirty: false, editIndex: -1, conn: null };

  /* ---------- Статус ---------- */
  function status(text, kind) {
    var s = $('ad-status');
    s.textContent = text || '';
    s.className = 'ad-status' + (kind ? ' is-' + kind : '');
  }

  /* ---------- Настройки подключения ---------- */
  function guessRepo() {
    // На адресе вида https://login.github.io/repo/admin/ берём login и repo из адреса
    var host = location.hostname;
    if (/\.github\.io$/i.test(host)) {
      var owner = host.split('.')[0];
      var first = location.pathname.split('/').filter(Boolean)[0];
      var repo = first && first !== 'admin' ? first : owner + '.github.io';
      return { owner: owner, repo: repo };
    }
    return { owner: 'Veben88', repo: 'voice-portfolio' };
  }

  function loadSettings() {
    var s = {};
    try { s = JSON.parse(localStorage.getItem(LS.settings) || '{}') || {}; } catch (e) { s = {}; }
    var g = guessRepo();
    $('ad-owner').value = s.owner || g.owner;
    $('ad-repo').value = s.repo || g.repo;
    $('ad-branch').value = s.branch || 'main';
    $('ad-path').value = s.path || 'data/videos.json';
    $('ad-token').value = localStorage.getItem(LS.token) || '';
  }

  function readConn() {
    return {
      token: $('ad-token').value.trim(),
      owner: $('ad-owner').value.trim(),
      repo: $('ad-repo').value.trim(),
      branch: $('ad-branch').value.trim() || 'main',
      path: $('ad-path').value.trim().replace(/^\/+/, '') || 'data/videos.json'
    };
  }

  /* ---------- GitHub API ---------- */
  function gh(method, url, body) {
    return fetch(API + url, {
      method: method,
      cache: 'no-store',
      headers: {
        Accept: 'application/vnd.github+json',
        Authorization: 'Bearer ' + state.conn.token,
        'X-GitHub-Api-Version': '2022-11-28',
        'Content-Type': 'application/json'
      },
      body: body ? JSON.stringify(body) : undefined
    }).then(function (r) {
      return r.text().then(function (t) {
        var data = null;
        try { data = t ? JSON.parse(t) : null; } catch (e) { data = null; }
        if (!r.ok) {
          var err = new Error((data && data.message) || ('HTTP ' + r.status));
          err.status = r.status;
          throw err;
        }
        return data;
      });
    });
  }

  function contentsUrl(c) {
    var path = c.path.split('/').map(encodeURIComponent).join('/');
    return '/repos/' + encodeURIComponent(c.owner) + '/' + encodeURIComponent(c.repo) + '/contents/' + path;
  }

  function b64encode(str) {
    var bytes = new TextEncoder().encode(str);
    var bin = '';
    for (var i = 0; i < bytes.length; i += 0x8000) {
      bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    }
    return btoa(bin);
  }

  function b64decode(b64) {
    var bin = atob(String(b64 || '').replace(/\s/g, ''));
    var bytes = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new TextDecoder().decode(bytes);
  }

  function explain(e) {
    if (e.status === 401) return 'Токен не принят (401). Проверьте, что он скопирован целиком и не истёк.';
    if (e.status === 403) return 'Нет прав (403). Токену нужен доступ Contents: Read and write к этому репозиторию. Либо превышен лимит запросов: подождите.';
    if (e.status === 404) return 'Не найдено (404). Проверьте владельца, имя репозитория, ветку и что токен выдан на этот репозиторий.';
    if (e.status === 409) return 'Конфликт (409): файл на GitHub изменился. Нажмите «Загрузить заново» и повторите правки.';
    if (e.status === 422) return 'GitHub отклонил запрос (422): ' + e.message;
    if (!e.status) return 'Нет связи с api.github.com. Проверьте интернет.';
    return 'Ошибка GitHub: ' + e.message;
  }

  /* ---------- Загрузка и сохранение ---------- */
  function normalize(v) {
    var o = {
      cat: String(v.cat || '').trim(),
      title: String(v.title || '').trim(),
      meta: String(v.meta || '').trim(),
      url: String(v.url || '').trim(),
      thumb: String(v.thumb || '').trim()
    };
    if (v.hidden) o.hidden = true;
    return o;
  }

  function load() {
    status('Загружаю ' + state.conn.path + '…');
    var c = state.conn;
    return gh('GET', contentsUrl(c) + '?ref=' + encodeURIComponent(c.branch))
      .then(function (file) {
        var data = JSON.parse(b64decode(file.content));
        if (!Array.isArray(data)) throw new Error('В файле должен быть массив роликов');
        state.items = data.filter(function (v) { return v && typeof v === 'object'; }).map(normalize);
        state.sha = file.sha;
        setDirty(false);
        render();
        $('ad-list-card').hidden = false;
        status('Загружено роликов: ' + state.items.length + '.', 'ok');
      })
      .catch(function (e) {
        if (e.status === 404) {
          // Файла нет: проверим, есть ли доступ к самому репозиторию
          return gh('GET', '/repos/' + encodeURIComponent(c.owner) + '/' + encodeURIComponent(c.repo))
            .then(function () {
              state.items = [];
              state.sha = null;
              setDirty(false);
              render();
              $('ad-list-card').hidden = false;
              status('Файл ' + c.path + ' не найден в ветке ' + c.branch + '. Добавьте ролики и сохраните: файл будет создан.', 'ok');
            })
            .catch(function (e2) { status(explain(e2), 'error'); });
        }
        status(e instanceof SyntaxError ? 'В файле на GitHub ошибка JSON: ' + e.message : explain(e), 'error');
      });
  }

  function save() {
    var c = state.conn;
    var json = JSON.stringify(state.items.map(normalize), null, 2) + '\n';
    var body = {
      message: 'Обновить список роликов (админка)',
      content: b64encode(json),
      branch: c.branch
    };
    if (state.sha) body.sha = state.sha;
    $('ad-save').disabled = true;
    status('Сохраняю на GitHub…');
    return gh('PUT', contentsUrl(c), body)
      .then(function (res) {
        state.sha = res && res.content ? res.content.sha : state.sha;
        setDirty(false);
        status('Сохранено. Сайт обновится через 1–3 минуты, когда пройдёт публикация (вкладка Actions в репозитории).', 'ok');
      })
      .catch(function (e) {
        $('ad-save').disabled = false;
        status(explain(e), 'error');
      });
  }

  function setDirty(v) {
    state.dirty = v;
    $('ad-save').disabled = !v;
    $('ad-dirty').hidden = !v;
  }

  /* ---------- Превью ---------- */
  function youtubeId(url) {
    var m = String(url || '').match(/(?:youtu\.be\/|youtube(?:-nocookie)?\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/|live\/))([\w-]{11})/);
    return m ? m[1] : null;
  }

  function thumbFor(v) {
    if (v.thumb) return v.thumb;
    var id = youtubeId(v.url);
    return id ? 'https://img.youtube.com/vi/' + id + '/hqdefault.jpg' : '';
  }

  function kindOf(url) {
    if (!url) return 'без ссылки';
    if (youtubeId(url)) return 'YouTube';
    if (/rutube\.ru/.test(url)) return 'Rutube';
    if (/vk\.com|vk\.ru|vkvideo\.ru/.test(url)) return 'VK Видео';
    if (/\.(mp4|webm|mov)(\?|#|$)/i.test(url)) return 'видеофайл';
    if (/\.(mp3|wav|ogg|m4a|aac)(\?|#|$)/i.test(url)) return 'аудиофайл';
    return 'другая ссылка';
  }

  /* ---------- Список ---------- */
  function btn(text, action, i, label, cls) {
    var b = el('button', 'ad-btn' + (cls ? ' ' + cls : ''), text);
    b.type = 'button';
    b.setAttribute('data-act', action);
    b.setAttribute('data-i', i);
    if (label) b.setAttribute('aria-label', label);
    return b;
  }

  function render() {
    var list = $('ad-list');
    list.innerHTML = '';
    $('ad-count').textContent = '(' + state.items.length + ')';
    if (!state.items.length) {
      list.appendChild(el('li', 'ad-muted', 'Пока нет роликов. Нажмите «Добавить ролик».'));
    }
    state.items.forEach(function (v, i) {
      var li = el('li', 'ad-item' + (v.hidden ? ' is-hidden' : ''));
      var th = el('div', 'ad-thumb');
      var src = thumbFor(v);
      if (src) th.style.backgroundImage = 'url("' + src.replace(/["\\\n\r]/g, '') + '"), repeating-linear-gradient(135deg, #343841 0, #343841 8px, #2f333b 8px, #2f333b 16px)';
      var info = el('div', 'ad-info');
      var top = el('div');
      top.appendChild(el('span', 'ad-badge', v.cat || 'без категории'));
      if (v.hidden) top.appendChild(el('span', 'ad-badge is-off', 'скрыт'));
      info.appendChild(top);
      info.appendChild(el('b', null, v.title || '(без названия)'));
      info.appendChild(el('small', null, [v.meta, kindOf(v.url)].filter(Boolean).join(' · ')));

      var name = '«' + (v.title || 'без названия') + '»';
      var act = el('div', 'ad-actions');
      act.appendChild(btn('↑', 'up', i, 'Поднять ' + name, 'ad-icon'));
      act.appendChild(btn('↓', 'down', i, 'Опустить ' + name, 'ad-icon'));
      act.appendChild(btn('Изменить', 'edit', i, 'Изменить ' + name));
      act.appendChild(btn(v.hidden ? 'Показать' : 'Скрыть', 'toggle', i, (v.hidden ? 'Показать ' : 'Скрыть ') + name));
      act.appendChild(btn('Удалить', 'del', i, 'Удалить ' + name, 'ad-danger'));

      li.appendChild(th);
      li.appendChild(info);
      li.appendChild(act);
      list.appendChild(li);
    });
  }

  $('ad-list').addEventListener('click', function (e) {
    var b = e.target.closest('button[data-act]');
    if (!b) return;
    var i = +b.getAttribute('data-i');
    var act = b.getAttribute('data-act');
    var items = state.items;
    if (act === 'up' && i > 0) { items.splice(i - 1, 0, items.splice(i, 1)[0]); }
    else if (act === 'down' && i < items.length - 1) { items.splice(i + 1, 0, items.splice(i, 1)[0]); }
    else if (act === 'toggle') { items[i].hidden = !items[i].hidden; }
    else if (act === 'del') {
      if (!confirm('Удалить «' + (items[i].title || 'без названия') + '»? Изменение попадёт на сайт после сохранения.')) return;
      items.splice(i, 1);
    }
    else if (act === 'edit') { openEditor(i); return; }
    else return;
    setDirty(true);
    render();
    // Вернуть фокус на ту же кнопку после перерисовки
    var target = act === 'up' ? i - 1 : act === 'down' ? i + 1 : i;
    var again = document.querySelector('#ad-list button[data-act="' + act + '"][data-i="' + target + '"]');
    if (again) again.focus();
  });

  /* ---------- Редактор ---------- */
  var dialog = $('ad-dialog');

  function fillCats() {
    var cats = CATS.slice();
    state.items.forEach(function (v) { if (v.cat && cats.indexOf(v.cat) < 0) cats.push(v.cat); });
    var dl = $('ad-cats');
    dl.innerHTML = '';
    cats.forEach(function (c) { var o = document.createElement('option'); o.value = c; dl.appendChild(o); });
  }

  function updatePreview() {
    var box = $('ad-preview');
    box.innerHTML = '';
    var v = { url: $('ad-url').value.trim(), thumb: $('ad-thumb').value.trim() };
    var src = thumbFor(v);
    box.appendChild(el('p', 'ad-muted', 'Тип ссылки: ' + kindOf(v.url) + (src ? '' : '. Превью нет: на сайте будет фон-заглушка.')));
    if (src && /^https?:\/\//i.test(src)) {
      var img = document.createElement('img');
      img.src = src;
      img.alt = 'Превью ролика';
      box.appendChild(img);
    }
  }

  function openEditor(i) {
    state.editIndex = i;
    var v = i >= 0 ? state.items[i] : { cat: CATS[0], title: '', meta: '', url: '', thumb: '' };
    $('ad-dialog-title').textContent = i >= 0 ? 'Изменить ролик' : 'Новый ролик';
    $('ad-cat').value = v.cat;
    $('ad-title').value = v.title;
    $('ad-meta').value = v.meta;
    $('ad-url').value = v.url;
    $('ad-thumb').value = v.thumb;
    $('ad-hidden').checked = !!v.hidden;
    $('ad-edit-err').textContent = '';
    fillCats();
    updatePreview();
    dialog.showModal();
    $('ad-title').focus();
  }

  $('ad-url').addEventListener('input', updatePreview);
  $('ad-thumb').addEventListener('input', updatePreview);
  $('ad-cancel').addEventListener('click', function () { dialog.close(); });

  $('ad-edit').addEventListener('submit', function (e) {
    e.preventDefault();
    var v = normalize({
      cat: $('ad-cat').value,
      title: $('ad-title').value,
      meta: $('ad-meta').value,
      url: $('ad-url').value,
      thumb: $('ad-thumb').value,
      hidden: $('ad-hidden').checked
    });
    var err = '';
    if (!v.cat) err = 'Укажите категорию.';
    else if (!v.title) err = 'Укажите название.';
    else if (v.url && !/^https?:\/\//i.test(v.url)) err = 'Ссылка на ролик должна начинаться с https://';
    else if (v.thumb && !/^https?:\/\//i.test(v.thumb)) err = 'Ссылка на превью должна начинаться с https://';
    if (err) { $('ad-edit-err').textContent = err; return; }

    if (state.editIndex >= 0) state.items[state.editIndex] = v;
    else state.items.push(v);
    dialog.close();
    setDirty(true);
    render();
  });

  /* ---------- Кнопки ---------- */
  $('ad-auth-form').addEventListener('submit', function (e) {
    e.preventDefault();
    var c = readConn();
    if (!c.token) { status('Вставьте токен.', 'error'); return; }
    if (state.dirty && !confirm('Несохранённые изменения пропадут. Продолжить?')) return;
    localStorage.setItem(LS.token, c.token);
    localStorage.setItem(LS.settings, JSON.stringify({ owner: c.owner, repo: c.repo, branch: c.branch, path: c.path }));
    state.conn = c;
    load();
  });

  $('ad-logout').addEventListener('click', function () {
    localStorage.removeItem(LS.token);
    $('ad-token').value = '';
    state.conn = null;
    state.items = [];
    setDirty(false);
    $('ad-list-card').hidden = true;
    status('Токен удалён из этого браузера.', 'ok');
  });

  $('ad-add').addEventListener('click', function () { openEditor(-1); });
  $('ad-save').addEventListener('click', save);
  $('ad-reload').addEventListener('click', function () {
    if (state.dirty && !confirm('Несохранённые изменения пропадут. Загрузить заново?')) return;
    load();
  });

  window.addEventListener('beforeunload', function (e) {
    if (state.dirty) { e.preventDefault(); e.returnValue = ''; }
  });

  loadSettings();
  if ($('ad-token').value) {
    state.conn = readConn();
    load();
  }
})();
