'use strict';

const $ = id => document.getElementById(id);
const db = window.leakbinSupabase;
const page = document.body.dataset.page;

let active = null;
let profile = null;
let items = [];
let users = [];
let noticeTimer;
let confirmAction = null;

function notice(message) {
  const box = $('notice');
  if (!box) return;
  box.textContent = message;
  box.hidden = false;
  clearTimeout(noticeTimer);
  noticeTimer = setTimeout(() => box.hidden = true, 4500);
}

function isAdmin() {
  return profile?.role === 'admin';
}

function userName(id) {
  return users.find(u => u.id === id)?.username || 'Unknown';
}

function ask(message, fn) {
  if (!$('confirm')) return;
  $('question').textContent = message;
  confirmAction = fn;
  $('confirm').showModal();
}

if ($('no')) $('no').onclick = () => $('confirm').close();

if ($('yes')) $('yes').onclick = async () => {
  $('confirm').close();
  if (confirmAction) await confirmAction();
};

const MEDIA_PREFIX = 'LEAKBIN_MEDIA_V1\n';

function unpackContent(content) {
  if (typeof content !== 'string') return { body: '', media: [] };
  if (!content.startsWith(MEDIA_PREFIX)) return { body: content, media: [] };

  try {
    const data = JSON.parse(content.slice(MEDIA_PREFIX.length));

    if (typeof data.body !== 'string' || !Array.isArray(data.media)) {
      throw new Error();
    }

    return {
      body: data.body,
      media: data.media.filter(m =>
        m &&
        typeof m.name === 'string' &&
        typeof m.data === 'string' &&
        /^data:(image\/(png|jpeg|gif|webp)|audio\/(mpeg|ogg|wav|mp4|webm|x-wav)|video\/(mp4|webm|ogg));base64,/i.test(m.data)
      )
    };
  } catch {
    return { body: content, media: [] };
  }
}

function packContent(item) {
  return item.media?.length
    ? MEDIA_PREFIX + JSON.stringify({ body: item.body, media: item.media })
    : item.body;
}

function readMediaFile(file, limit) {
  return new Promise((resolve, reject) => {
    if (file.size > limit) {
      reject(new Error('File is too large.'));
      return;
    }

    const reader = new FileReader();

    reader.onload = () => resolve({
      name: file.name,
      type: file.type,
      data: reader.result
    });

    reader.onerror = () => reject(new Error('Could not read the file.'));
    reader.readAsDataURL(file);
  });
}

function displayNameFor(id) {
  return users.find(u => u.id === id)?.username || 'Local';
}

const orbitObservers = new WeakMap();

function setNameParticles(element, effect) {
  orbitObservers.get(element)?.disconnect();
  orbitObservers.delete(element);

  element.querySelector(':scope > .particle-orbit')?.remove();
  element.classList.remove('particle-name');
  delete element.dataset.particles;

  if (!['gold', 'red', 'purple'].includes(effect)) return;

  element.classList.add('particle-name');
  element.dataset.particles = effect;

  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');

  svg.classList.add('particle-orbit');
  svg.setAttribute('aria-hidden', 'true');

  const motions = [];

  for (let i = 0; i < 12; i++) {
    const spark = document.createElementNS(ns, 'g');
    const duration = 2.2 + (i % 4) * .25;
    const begin = -((i * .23) % duration) + 's';

    const motion = document.createElementNS(ns, 'animateMotion');
    motion.setAttribute('dur', duration + 's');
    motion.setAttribute('begin', begin);
    motion.setAttribute('repeatCount', 'indefinite');

    const shape = document.createElementNS(ns, 'path');
    const size = 1.5 + (i % 3) * .7;

    shape.setAttribute(
      'd',
      'M 0 ' + (-size * 1.8) +
      ' L ' + size + ' 0 L 0 ' +
      (size * 1.8) + ' L ' + (-size) + ' 0 Z'
    );

    const fade = document.createElementNS(ns, 'animate');
    fade.setAttribute('attributeName', 'opacity');
    fade.setAttribute('values', '0;1;.8;0');
    fade.setAttribute('keyTimes', '0;.16;.55;1');
    fade.setAttribute('dur', duration + 's');
    fade.setAttribute('begin', begin);
    fade.setAttribute('repeatCount', 'indefinite');

    const shrink = document.createElementNS(ns, 'animateTransform');
    shrink.setAttribute('attributeName', 'transform');
    shrink.setAttribute('type', 'scale');
    shrink.setAttribute('values', '1;1;.15');
    shrink.setAttribute('dur', duration + 's');
    shrink.setAttribute('begin', begin);
    shrink.setAttribute('repeatCount', 'indefinite');

    shape.append(shrink);
    spark.append(motion, fade, shape);
    svg.append(spark);
    motions.push(motion);
  }

  element.append(svg);

  function updatePath() {
    const w = element.offsetWidth;
    const h = element.offsetHeight;

    if (!w || !h) return;

    motions.forEach((motion, i) => {
      const x = w * ((i * 5 % 12) / 11);
      const y = h * (.35 + (i % 3) * .2);
      const sway = (i % 2 ? 1 : -1) * (9 + i % 4 * 3);
      const rise = 24 + i % 5 * 6;

      motion.setAttribute(
        'path',
        'M ' + x + ' ' + y + ' C ' +
        (x + sway) + ' ' + (y - rise * .3) + ' ' +
        (x - sway * .5) + ' ' + (y - rise * .7) + ' ' +
        (x + sway * .6) + ' ' + (y - rise)
      );
    });

    if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
      svg.pauseAnimations?.();
    }
  }

  const observer = new ResizeObserver(updatePath);
  observer.observe(element);
  orbitObservers.set(element, observer);

  requestAnimationFrame(updatePath);
}

const rainbowProfileId = '56e2730c-0d6d-4147-8ace-921349294e94';

function applyProfileName(element, style, userId) {
  const rainbow = String(userId || '').toLowerCase() === rainbowProfileId;

  element.classList.toggle('rainbow-username', rainbow);

  const color = /^#[0-9a-f]{6}$/i.test(style?.color || '')
    ? style.color
    : '#eeeeee';

  if (rainbow) {
    element.style.removeProperty('color');
    element.style.removeProperty('text-shadow');
  } else {
    element.style.color = color;
    element.style.textShadow = style?.glow === true
      ? '0 0 10px ' + color
      : 'none';
  }

  setNameParticles(element, style?.particles);
}

function profileAuthorLink(id) {
  const u = users.find(user => user.id === id);
  const link = document.createElement('a');

  link.href = 'profile.html?id=' + encodeURIComponent(id);
  link.textContent = u?.username || 'Unknown';

  applyProfileName(link, u?.profile_style, id);

  return link;
}

const cosmeticPrices = {
  'frame:silver': 100,
  'frame:gold': 150,
  'frame:neon': 200,
  'frame:double': 250,
  'frame:cat': 100,
  'frame:rabbit': 100,
  'frame:fox': 100,
  'frame:demon': 100,
  'frame:angel': 100,
  'frame:bat': 100,
  'color:#ff4545': 15,
  'color:#ff963b': 15,
  'color:#ffd34d': 15,
  'color:#54e68a': 15,
  'color:#4de4ef': 15,
  'color:#598bff': 15,
  'color:#b77aff': 15,
  'color:#ff70bc': 15,
  glow: 150,
  'particles:gold': 60,
  'particles:red': 60,
  'particles:purple': 60
};

function earnedPointsFor(id) {
  const bonus = Number(
    users.find(u => u.id === id)?.profile_bonus
  ) || 0;

  return items
    .filter(p => p.author === id)
    .reduce(
      (n, p) => n + (p.views || 0) * 5 + (p.likes || []).length * 10,
      bonus
    );
}

function pointsFor(id) {
  const owned = users.find(u => u.id === id)?.profile_cosmetics || [];

  return earnedPointsFor(id) -
    owned.reduce((sum, key) => sum + (cosmeticPrices[key] || 0), 0);
}

let profileFieldsAvailable = true;
let profileStyleAvailable = true;
let cosmeticsAvailable = true;

async function loadProfiles() {
  let { data, error } = await db
    .from('profiles')
    .select('id, username, role, profile_bio, profile_avatar, profile_style, profile_cosmetics, profile_bonus')
    .order('username');

  cosmeticsAvailable = !error;
  profileStyleAvailable = true;
  profileFieldsAvailable = true;

  if (error && ['42703', 'PGRST204'].includes(error.code)) {
    ({ data, error } = await db
      .from('profiles')
      .select('id, username, role, profile_bio, profile_avatar, profile_style')
      .order('username'));

    profileStyleAvailable = !error;

    if (error && ['42703', 'PGRST204'].includes(error.code)) {
      ({ data, error } = await db
        .from('profiles')
        .select('id, username, role, profile_bio, profile_avatar')
        .order('username'));

      profileFieldsAvailable = !error;

      if (error && ['42703', 'PGRST204'].includes(error.code)) {
        ({ data, error } = await db
          .from('profiles')
          .select('id, username, role')
          .order('username'));
      }
    }
  }

  if (error) throw error;

  users = data || [];
}

async function loadPosts() {
  const { data, error } = await db
    .from('posts')
    .select('*, likes(user_id)')
    .order('created_at', { ascending: false });

  if (error) throw error;

  items = (data || []).map(p => ({
    id: p.id,
    title: p.title,
    ...unpackContent(p.content),
    author: p.user_id,
    pinned: p.pinned,
    time: new Date(p.created_at).getTime(),
    views: Number(p.views) || 0,
    likes: (p.likes || []).map(l => l.user_id)
  }));
}

async function savePost(item) {
  const record = {
    title: item.title,
    content: packContent(item)
  };

  if (item.id) {
    const { error } = await db
      .from('posts')
      .update(record)
      .eq('id', item.id);

    if (error) throw error;

    return item.id;
  }

  const { data, error } = await db
    .from('posts')
    .insert({
      ...record,
      user_id: active.id,
      pinned: false
    })
    .select('id')
    .single();

  if (error) throw error;

  return data.id;
}

async function toggleLike(postId, liked) {
  if (liked) {
    const { error } = await db
      .from('likes')
      .delete()
      .eq('post_id', postId)
      .eq('user_id', active.id);

    if (error) throw error;
  } else {
    const { error } = await db
      .from('likes')
      .insert({
        post_id: postId,
        user_id: active.id
      });

    if (error) throw error;
  }
}

async function logout() {
  const { error } = await db.auth.signOut();

  if (error) {
    notice(error.message);
    return;
  }

  location.href = 'login.html';
}

function setupProfileLink() {
  const link = $('profilelink');
  if (!link) return;

  const name = document.createElement('span');

  name.textContent = profile?.username || 'User';
  name.classList.toggle(
    'rainbow-username',
    profile?.id === rainbowProfileId
  );

  link.replaceChildren('Profile: ', name);
  link.href = 'profile.html';
}

function download(name, text, type) {
  const url = URL.createObjectURL(
    new Blob([text], { type })
  );

  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();

  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function makeRow(x) {
  const tr = document.createElement('tr');
  const title = document.createElement('td');
  const a = document.createElement('a');

  a.href = 'read.html?id=' + encodeURIComponent(x.id);
  a.textContent = x.title;

  title.append(a);
  tr.append(title);

  const likes = document.createElement('td');
  likes.textContent = x.likes.length;
  tr.append(likes);

  const views = document.createElement('td');
  views.textContent = x.views;
  tr.append(views);

  const author = document.createElement('td');
  author.append(profileAuthorLink(x.author));
  tr.append(author);

  const date = document.createElement('td');
  date.textContent = new Date(x.time).toLocaleDateString();
  tr.append(date);

  return tr;
}

function initHome() {
  let current = 0;
  const size = 20;

  function render() {
    const q = $('query').value.trim().toLowerCase();

    const all = items.filter(x =>
      (x.title + ' ' + x.body).toLowerCase().includes(q)
    );

    const pinned = all.filter(x => x.pinned);
    const recent = all.filter(x => !x.pinned);

    $('pincount').textContent = pinned.length;
    $('recentcount').textContent = recent.length;

    const pages = Math.max(1, Math.ceil(recent.length / size));
    current = Math.min(current, pages - 1);

    $('pinned').replaceChildren(...pinned.map(makeRow));

    $('recent').replaceChildren(
      ...recent
        .slice(current * size, (current + 1) * size)
        .map(makeRow)
    );

    $('nopins').hidden = !!pinned.length;
    $('norecent').hidden = !!recent.length;

    $('count').textContent =
      'Showing ' +
      (pinned.length + Math.min(
        size,
        Math.max(0, recent.length - current * size)
      )) +
      ' (of ' + items.length + ' total) pastes';

    $('pagenum').textContent = (current + 1) + ' / ' + pages;
    $('prev').disabled = current === 0;
    $('next').disabled = current >= pages - 1;
  }

  $('query').oninput = () => {
    current = 0;
    render();
  };

  $('searchbutton').onclick = () => {
    current = 0;
    render();
  };

  $('query').onkeydown = e => {
    if (e.key === 'Enter') {
      e.preventDefault();
      current = 0;
      render();
    }
  };

  $('prev').onclick = () => {
    current = Math.max(0, current - 1);
    render();
  };

  $('next').onclick = () => {
    current++;
    render();
  };

  render();
}

function initWriter() {
  const id = new URLSearchParams(location.search).get('id');
  const old = items.find(x => x.id === id);

  if (old && old.author !== active.id && !isAdmin()) {
    notice('You cannot edit this paste.');
    location.href = 'index.html';
    return;
  }

  $('content').value = old?.body || '';
  $('title').value = old?.title || '';

  let finished = false;

  const updateCount = () => {
    const text = $('content').value;
    const lines = text.split('\n').length;

    $('writecount').textContent =
      text.length + ' characters · ' +
      lines + (lines === 1 ? ' line' : ' lines');
  };

  let media = [...(old?.media || [])];
  let loading = false;

  const list = $('medialist');

  function renderMedia() {
    list.replaceChildren();

    media.forEach((m, i) => {
      const row = document.createElement('div');
      row.className = 'media-item';

      const label = document.createElement('span');
      label.textContent = m.name;

      const remove = document.createElement('button');
      remove.type = 'button';
      remove.textContent = 'Remove';

      remove.onclick = () => {
        media.splice(i, 1);
        renderMedia();
      };

      row.append(label, remove);
      list.append(row);
    });
  }

  $('mediafiles').onchange = async () => {
    const files = [...$('mediafiles').files];
    $('mediafiles').value = '';

    if (media.length + files.length > 3) {
      notice('Attach up to 3 files.');
      return;
    }

    loading = true;

    try {
      const added = [];

      for (const file of files) {
        if (!/^(image\/(png|jpeg|gif|webp)|audio\/(mpeg|ogg|wav|mp4|webm|x-wav)|video\/(mp4|webm|ogg))$/i.test(file.type)) {
          throw new Error('Unsupported media format.');
        }

        added.push(
          await readMediaFile(file, 2 * 1024 * 1024)
        );
      }

      media.push(...added);
      renderMedia();
    } catch (error) {
      notice(error.message);
    } finally {
      loading = false;
    }
  };

  renderMedia();

  $('content').addEventListener('input', updateCount);
  updateCount();

  $('writeform').onsubmit = async e => {
    e.preventDefault();

    if (loading) {
      notice('Please wait for the media files to finish loading.');
      return;
    }

    const title = $('title').value.trim();
    const body = $('content').value;

    if (!title || !body.trim()) return;

    try {
      const postId = await savePost({
        ...old,
        id,
        title,
        body,
        media
      });

      finished = true;

      location.href = 'read.html?id=' + encodeURIComponent(postId);
    } catch (error) {
      notice(error.message);
    }
  };

  document.addEventListener('keydown', e => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
      e.preventDefault();
      $('writeform').requestSubmit();
    }
  });

  window.addEventListener('beforeunload', e => {
    if (
      !finished &&
      (
        $('content').value !== (old?.body || '') ||
        $('title').value !== (old?.title || '')
      )
    ) {
      e.preventDefault();
      e.returnValue = '';
    }
  });

  $('title').focus();
}

/* Regista uma visualização através da função RPC do Supabase. */
async function recordPostView(id) {
  if (!active?.id || !id) {
    throw new Error('Invalid user or post.');
  }

  const { data, error } = await db.rpc('record_post_view', {
    p_post_id: id
  });

  if (error) {
    console.error('View error:', error);
    throw new Error(
      'Could not record this view: ' + error.message
    );
  }

  const count = Number(data);

  if (
    data == null ||
    !Number.isSafeInteger(count) ||
    count < 0
  ) {
    throw new Error('Invalid view count returned by the server.');
  }

  return count;
}

function initRead() {
  const id = new URLSearchParams(location.search).get('id');
  const x = items.find(v => v.id === id);

  if (!x) {
    $('readtitle').textContent = 'Paste not found';
    return;
  }

  $('readtitle').textContent = x.title;
  $('readbody').textContent = x.body;

  const gallery = $('postmedia');

  (x.media || []).forEach(m => {
    const type = m.data.split(';')[0];

    const el = document.createElement(
      type.startsWith('data:image/')
        ? 'img'
        : type.startsWith('data:audio/')
          ? 'audio'
          : 'video'
    );

    el.src = m.data;

    if (el.tagName === 'IMG') {
      el.alt = m.name;
    } else {
      el.controls = true;
    }

    gallery.append(el);
  });

  const showMeta = () => {
    $('meta').replaceChildren(
      profileAuthorLink(x.author),
      ' · ' + pointsFor(x.author) +
      ' points · ' +
      new Date(x.time).toLocaleDateString() +
      ' · ' + x.views + ' views'
    );
  };

  showMeta();

  /* Atualiza a contagem no post e na lista local após a resposta do servidor. */
  recordPostView(id)
    .then(count => {
      x.views = count;

      const post = items.find(item => item.id === id);
      if (post) post.views = count;

      showMeta();
    })
    .catch(error => {
      console.error(error);
      notice(error.message);
    });

  $('edit').href =
    'add-paste.html?id=' + encodeURIComponent(id);

  const canEdit = x.author === active.id || isAdmin();

  $('edit').hidden = !canEdit;
  $('pin').hidden = !isAdmin();
  $('delete').hidden = !isAdmin();

  function updateLikes() {
    const liked = x.likes.includes(active.id);

    $('like').textContent =
      (liked ? 'Unlike · ' : 'Like · ') + x.likes.length;

    $('like').setAttribute('aria-pressed', String(liked));
    $('like').disabled = x.author === active.id;

    $('likestatus').textContent =
      x.likes.length +
      (x.likes.length === 1 ? ' like' : ' likes');
  }

  updateLikes();

  $('like').onclick = async () => {
    if (x.author === active.id) return;

    const liked = x.likes.includes(active.id);

    try {
      await toggleLike(id, liked);
      await loadPosts();
      location.reload();
    } catch (error) {
      notice(error.message);
    }
  };

  function updatePin() {
    $('pin').textContent = x.pinned
      ? 'Unpin paste'
      : 'Pin paste';
  }

  updatePin();

  $('pin').onclick = async () => {
    if (!isAdmin()) return;

    try {
      const { error } = await db
        .from('posts')
        .update({ pinned: !x.pinned })
        .eq('id', id);

      if (error) throw error;

      location.reload();
    } catch (error) {
      notice(error.message);
    }
  };

  $('copy').onclick = async () => {
    try {
      await navigator.clipboard.writeText(x.body);
      notice('Copied.');
    } catch {
      notice('Select the text to copy it.');
    }
  };

  $('download').onclick = () =>
    download('paste.txt', x.body, 'text/plain');

  $('delete').onclick = () => {
    if (!isAdmin()) return;

    ask('Permanently delete this paste?', async () => {
      const { error } = await db
        .from('posts')
        .delete()
        .eq('id', id);

      if (error) {
        notice(error.message);
        return;
      }

      location.href = 'index.html';
    });
  };
}

function initUsers() {
  const form = $('userform');
  if (form) form.hidden = true;

  const list = $('userlist');
  list.replaceChildren();

  if (!users.length) {
    list.textContent = 'No users yet.';
    return;
  }

  users.forEach(u => {
    const row = document.createElement('div');
    row.className = 'user-row';

    const label = document.createElement('a');
    label.href = 'profile.html?id=' + encodeURIComponent(u.id);
    label.textContent = u.username;

    applyProfileName(label, u.profile_style, u.id);

    const details = document.createElement('span');

    details.textContent =
      ' · ' + pointsFor(u.id) + ' points' +
      (u.role === 'admin' ? ' · Administrator' : ' · User') +
      (u.id === active.id ? ' · Current account' : '');

    if (
      u.profile_avatar &&
      /^data:image\/(png|jpeg|webp|gif);base64,/i.test(u.profile_avatar)
    ) {
      const img = document.createElement('img');
      img.className = 'profile-avatar';
      img.alt = '';
      img.src = u.profile_avatar;
      row.append(img);
    } else if (
      u.profile_avatar &&
      /^data:video\/mp4;base64,/i.test(u.profile_avatar)
    ) {
      const video = document.createElement('video');

      video.className = 'profile-avatar';
      video.muted = true;
      video.autoplay = true;
      video.loop = true;
      video.playsInline = true;
      video.src = u.profile_avatar;

      row.append(video);
    }

    const info = document.createElement('div');
    info.append(label, details);

    if (u.profile_bio) {
      const bio = document.createElement('p');
      bio.className = 'muted';
      bio.textContent = u.profile_bio;
      info.append(bio);
    }

    row.append(info);

    if (isAdmin() && u.id !== active.id && u.role !== 'admin') {
      const edit = document.createElement('button');

      edit.type = 'button';
      edit.textContent = 'Change username';

      edit.onclick = async () => {
        const proposed = prompt('New username:', u.username);
        if (proposed === null) return;

        const username = proposed.trim();

        if (
          !username ||
          username.length > 40 ||
          username.toLowerCase() === 'sin'
        ) {
          notice('Invalid or reserved username.');
          return;
        }

        try {
          const { error } = await db
            .from('profiles')
            .update({ username })
            .eq('id', u.id);

          if (error) throw error;

          await loadProfiles();
          initUsers();
          notice('Username updated.');
        } catch (error) {
          notice(error.message);
        }
      };

      row.append(edit);
    }

    list.append(row);
  });
}

async function initWelcome() {
  const signupForm = $('signupform');
  const loginForm = $('loginform');

  async function usernameAuth(action, username, password) {
    const { data, error } = await db.functions.invoke(
      'username-auth',
      {
        body: { action, username, password }
      }
    );

    if (error) throw error;
    if (data?.error) throw new Error(data.error);

    return data;
  }

  signupForm?.addEventListener('submit', async event => {
    event.preventDefault();

    const username = $('signupusername').value.trim();
    const password = $('signuppassword').value;

    if (!username || !password) {
      return notice('Enter a username and password.');
    }

    try {
      const result = await usernameAuth(
        'signup',
        username,
        password
      );

      notice(
        result?.message ||
        'Account created. You can now sign in.'
      );

      signupForm.reset();
    } catch (error) {
      notice(error.message || 'Could not create account.');
    }
  });

  loginForm?.addEventListener('submit', async event => {
    event.preventDefault();

    const username = $('loginusername').value.trim();
    const password = $('loginpassword').value;

    if (!username || !password) {
      return notice('Enter a username and password.');
    }

    try {
      const result = await usernameAuth(
        'login',
        username,
        password
      );

      if (!result?.access_token || !result?.refresh_token) {
        throw new Error(
          'Authentication did not return valid session tokens.'
        );
      }

      const { data, error } = await db.auth.setSession({
        access_token: result.access_token,
        refresh_token: result.refresh_token
      });

      if (error) throw error;

      if (!data.session) {
        throw new Error('Could not create your login session.');
      }

      location.href = 'index.html';
    } catch (error) {
      notice(
        error.message ||
        'Incorrect username or password.'
      );
    }
  });
}

let siteSettings = {};
let settingsOwner = null;
let settingsAvailable = false;

async function loadSiteSettings() {
  const { data, error } = await db
    .from('profiles')
    .select('id, site_settings')
    .eq('role', 'admin')
    .order('username')
    .limit(1)
    .maybeSingle();

  settingsAvailable = !error && !!data;

  if (settingsAvailable) {
    settingsOwner = data.id;
    siteSettings = data.site_settings || {};
  }
}

function discordUrl() {
  return typeof siteSettings.discord === 'string'
    ? siteSettings.discord
    : '';
}

function validDiscordLink(value) {
  try {
    const u = new URL(value);

    return u.protocol === 'https:' &&
      (
        (
          u.hostname.toLowerCase() === 'discord.gg' &&
          u.pathname.length > 1
        ) ||
        (
          u.hostname.toLowerCase() === 'discord.com' &&
          /^\/invite\/[^/]+/.test(u.pathname)
        )
      );
  } catch {
    return false;
  }
}

function setupDiscordLinks() {
  const url = discordUrl();

  if (!validDiscordLink(url)) return;

  document.querySelectorAll('.discord-link').forEach(a => {
    a.href = url;
    a.target = '_blank';
    a.rel = 'noopener';
    a.title = 'Open Discord';
  });
}

function applySiteSettings() {
  const announcement = $('homeannouncement');

  if (announcement && siteSettings.announcement) {
    announcement.textContent = siteSettings.announcement;
    announcement.hidden = false;
  }

  const shopMessage = $('shopmessage');

  if (shopMessage && siteSettings.shopMessage) {
    shopMessage.textContent = siteSettings.shopMessage;
    shopMessage.hidden = false;
  }

  if (isAdmin() && !$('adminnav')) {
    const profileLink = $('profilelink');

    if (profileLink) {
      const link = document.createElement('a');

      link.id = 'adminnav';
      link.href = 'admin.html';
      link.textContent = 'Admin';

      if (page === 'admin') {
        link.classList.add('active');
      }

      profileLink.before(link);
    }
  }
}

function initDiscord() {
  const url = 'https://discord.gg/9Abp86wzYr';

  const current = $('discordcurrent');
  const open = $('opendiscord');
  const admin = $('discordadmin');

  if (current) {
    current.textContent = 'Official Leakbin Discord community.';
  }

  if (open) {
    open.href = url;
    open.hidden = false;
    open.textContent = 'Join Discord ↗';
    open.target = '_blank';
    open.rel = 'noopener noreferrer';
  }

  if (admin && isAdmin()) {
    admin.hidden = false;
  }
}

function initPointGrants() {
  const form = $('pointsform');
  const select = $('pointuser');
  const status = $('pointstatus');
  const search = $('pointsearch');

  function showBalance() {
    const target = users.find(u => u.id === select.value);

    $('pointbalance').textContent = target
      ? pointsFor(target.id) + ' pts'
      : '—';

    $('grantpoints').disabled =
      $('removepoints').disabled = !target;
  }

  function filterUsers() {
    const previous = select.value;
    const query = search.value.trim().toLowerCase();

    const matches = users.filter(u =>
      u.username.toLowerCase().includes(query)
    );

    select.replaceChildren(
      ...matches.map(user => {
        const option = document.createElement('option');

        option.value = user.id;
        option.textContent =
          user.username + ' · ' + pointsFor(user.id) + ' pts';

        return option;
      })
    );

    if (matches.some(u => u.id === previous)) {
      select.value = previous;
    }

    showBalance();
  }

  search.oninput = filterUsers;
  select.onchange = showBalance;

  form.querySelectorAll('[data-amount]').forEach(button => {
    button.onclick = () => {
      $('pointamount').value = button.dataset.amount;
    };
  });

  async function adjust(direction) {
    const target = users.find(u => u.id === select.value);
    const amount = Number($('pointamount').value);

    if (
      !target ||
      !Number.isSafeInteger(amount) ||
      amount < 1 ||
      amount > 1000000
    ) {
      status.textContent =
        'Choose a user and enter 1–1,000,000 points.';
      return;
    }

    if (direction < 0 && amount > pointsFor(target.id)) {
      status.textContent =
        'Cannot remove more than the available balance.';
      return;
    }

    const previous = Number(target.profile_bonus) || 0;

    $('grantpoints').disabled =
      $('removepoints').disabled = true;

    try {
      const { data, error } = await db
        .from('profiles')
        .update({
          profile_bonus: previous + direction * amount
        })
        .eq('id', target.id)
        .eq('profile_bonus', previous)
        .select('profile_bonus')
        .maybeSingle();

      if (error) throw error;

      if (!data) {
        throw new Error(
          'Balance changed or update was unavailable. Refresh and try again.'
        );
      }

      target.profile_bonus = Number(data.profile_bonus);

      const message =
        (direction > 0 ? 'Added ' : 'Removed ') +
        amount + ' points · ' + target.username;

      status.textContent = message;

      const activity = $('pointactivity');

      if (!activity.dataset.started) {
        activity.replaceChildren();
        activity.dataset.started = 'true';
      }

      const entry = document.createElement('p');

      entry.textContent =
        new Date().toLocaleTimeString() + ' · ' + message;

      activity.prepend(entry);

      $('pointamount').value = '';

      filterUsers();
    } catch (error) {
      status.textContent =
        'Could not adjust points: ' + error.message;
    } finally {
      showBalance();
    }
  }

  form.onsubmit = e => {
    e.preventDefault();
    adjust(1);
  };

  $('removepoints').onclick = () => {
    const target = users.find(u => u.id === select.value);
    const amount = Number($('pointamount').value);

    if (
      !target ||
      !Number.isSafeInteger(amount) ||
      amount < 1 ||
      amount > 1000000
    ) {
      status.textContent = 'Enter a valid amount first.';
      return;
    }

    ask(
      'Remove ' + amount + ' points from ' + target.username + '?',
      () => adjust(-1)
    );
  };

  filterUsers();
}

function initAdminOverview() {
  $('statusers').textContent = users.length.toLocaleString();
  $('statposts').textContent = items.length.toLocaleString();

  $('statviews').textContent = items
    .reduce((n, p) => n + p.views, 0)
    .toLocaleString();

  $('statlikes').textContent = items
    .reduce((n, p) => n + p.likes.length, 0)
    .toLocaleString();

  const list = $('adminposts');

  function renderPosts() {
    list.replaceChildren();

    if (!items.length) {
      list.textContent = 'No posts yet.';
      return;
    }

    for (const post of items.slice(0, 8)) {
      const row = document.createElement('div');
      row.className = 'admin-post-row';

      const link = document.createElement('a');

      link.href =
        'read.html?id=' + encodeURIComponent(post.id);

      link.textContent = post.title;

      const meta = document.createElement('small');
      meta.className = 'muted';

      meta.textContent =
        userName(post.author) +
        ' · ' + post.views + ' views · ' +
        post.likes.length + ' likes';

      const info = document.createElement('div');
      info.append(link, meta);

      const pin = document.createElement('button');
      pin.type = 'button';
      pin.textContent = post.pinned ? 'Unpin' : 'Pin';

      pin.onclick = async () => {
        pin.disabled = true;

        try {
          const { error } = await db
            .from('posts')
            .update({ pinned: !post.pinned })
            .eq('id', post.id);

          if (error) throw error;

          post.pinned = !post.pinned;
          renderPosts();
          notice('Post updated.');
        } catch (error) {
          notice(error.message);
          pin.disabled = false;
        }
      };

      row.append(info, pin);
      list.append(row);
    }
  }

  renderPosts();
}

function initAdmin() {
  if (!isAdmin()) {
    $('adminstatus').textContent =
      'Admin panel unavailable for this profile.';
    return;
  }

  $('adminworkspace').hidden = false;

  initPointGrants();
  initAdminOverview();

  const legacy = (() => {
    try {
      return localStorage.getItem('leakbin-discord-link') || '';
    } catch {
      return '';
    }
  })();

  $('admindiscord').value =
    siteSettings.discord || legacy;

  $('adminannouncement').value =
    siteSettings.announcement || '';

  $('adminshopmessage').value =
    siteSettings.shopMessage || '';

  if (!settingsAvailable) {
    $('adminstatus').textContent =
      'Apply site-admin-migration.sql to enable shared settings.';
  }

  if (settingsAvailable && settingsOwner !== active.id) {
    $('adminstatus').textContent =
      'Shared settings belong to the primary admin profile.';

    $('adminsave').disabled = true;
  }

  $('adminform').onsubmit = async e => {
    e.preventDefault();

    const discord = $('admindiscord').value.trim();

    if (discord && !validDiscordLink(discord)) {
      notice('Enter a valid Discord invite link.');
      return;
    }

    if (!settingsAvailable || settingsOwner !== active.id) {
      return;
    }

    const updated = {
      discord,
      announcement: $('adminannouncement').value.trim(),
      shopMessage: $('adminshopmessage').value.trim()
    };

    $('adminsave').disabled = true;

    try {
      const { error } = await db
        .from('profiles')
        .update({ site_settings: updated })
        .eq('id', active.id);

      if (error) throw error;

      siteSettings = updated;

      $('adminstatus').textContent =
        'Settings saved for the site.';

      notice('Site settings saved.');
    } catch (error) {
      notice('Could not save settings: ' + error.message);
    } finally {
      $('adminsave').disabled = false;
    }
  };
}

function initBackups() {
  $('backupstats').textContent =
    items.length + ' pastes';

  $('export').onclick = () => {
    download(
      'leakbin-backup.json',
      JSON.stringify({
        version: 3,
        items: items.map(x => ({
          title: x.title,
          body: x.body,
          media: x.media || [],
          pinned: isAdmin() && x.pinned
        }))
      }, null, 2),
      'application/json'
    );
  };

  $('import').onclick = () => $('file').click();

  $('file').onchange = async () => {
    const file = $('file').files[0];
    $('file').value = '';

    if (!file) return;

    try {
      const data = JSON.parse(await file.text());

      if (
        ![2, 3].includes(data.version) ||
        !Array.isArray(data.items)
      ) {
        throw new Error('Invalid backup');
      }

      ask('Import these pastes?', async () => {
        try {
          for (const item of data.items) {
            if (
              typeof item.title !== 'string' ||
              typeof item.body !== 'string'
            ) {
              continue;
            }

            const { error } = await db
              .from('posts')
              .insert({
                title: item.title,
                content: packContent({
                  body: item.body,
                  media: Array.isArray(item.media)
                    ? unpackContent(
                        packContent({
                          body: item.body,
                          media: item.media
                        })
                      ).media
                    : []
                }),
                user_id: active.id,
                pinned: false
              });

            if (error) throw error;
          }

          location.reload();
        } catch (error) {
          notice(error.message);
        }
      });
    } catch {
      notice('Invalid backup file.');
    }
  };
}

async function start() {
  if (!db) {
    notice('Supabase configuration not found.');
    return;
  }

  if (['welcome', 'login', 'signup'].includes(page)) {
    const { data, error } = await db.auth.getSession();

    if (error) {
      notice(error.message);
      return;
    }

    if (data.session) {
      location.href = 'index.html';
      return;
    }

    await initWelcome();
    return;
  }

  const { data, error } = await db.auth.getUser();

  if (error || !data.user) {
    location.replace('login.html');
    return;
  }

  active = data.user;

  const {
    data: currentProfile,
    error: profileError
  } = await db
    .from('profiles')
    .select('id, username, role')
    .eq('id', active.id)
    .single();

  if (profileError || !currentProfile) {
    notice('Could not load your account profile.');
    return;
  }

  profile = currentProfile;

  try {
    await loadProfiles();
    await loadPosts();
  } catch (err) {
    notice(err.message);
    return;
  }

  document
    .querySelector('[data-nav="' + page + '"]')
    ?.classList.add('active');

  await loadSiteSettings();

  setupProfileLink();
  setupDiscordLinks();
  applySiteSettings();

  const pages = {
    home: initHome,
    add: initWriter,
    read: initRead,
    users: initUsers,

    // Estas funções só são chamadas se estiverem definidas.
    profile: () => {
      if (typeof initProfilePage === 'function') {
        initProfilePage();
      } else {
        notice('Profile page function is not available.');
      }
    },

    shop: () => {
      if (typeof initShop === 'function') {
        initShop();
      } else {
        notice('Shop page function is not available.');
      }
    },

    admin: initAdmin,
    backups: initBackups,
    discord: initDiscord
  };

  pages[page]?.();
}

start().catch(error => {
  console.error(error);
  notice(error.message || 'An unexpected error occurred.');
});

// Decorative sparks for the existing rainbow name style.
(() => {
  function addSparks(name) {
    if (name.querySelector(':scope > .rp-sparks')) return;

    const layer = document.createElement('span');

    layer.className = 'rp-sparks';
    layer.setAttribute('aria-hidden', 'true');

    for (let i = 0; i < 28; i++) {
      const spark = document.createElement('i');
      spark.className = 'rp-spark';

      const duration = 1.1 + (i % 6) * .18;

      const props = {
        start: (3 + (i * 37) % 95) + '%',
        top: (15 + (i * 19) % 72) + '%',
        dx: (((i * 23) % 65) - 32) + 'px',
        dy: -(25 + (i * 17) % 55) + 'px',
        size: (2 + i % 4) + 'px',
        hue: (i * 47 % 360) + '',
        duration: duration.toFixed(2) + 's',
        delay: '-' + ((i * .137) % duration).toFixed(2) + 's'
      };

      for (const [key, value] of Object.entries(props)) {
        spark.style.setProperty('--' + key, value);
      }

      layer.append(spark);
    }

    name.append(layer);
  }

  function visit(node) {
    if (!(node instanceof Element)) return;

    if (node.matches('.rainbow-username')) {
      addSparks(node);
    }

    node.querySelectorAll('.rainbow-username').forEach(addSparks);
  }

  visit(document.documentElement);

  new MutationObserver(records => {
    for (const record of records) {
      if (record.type === 'attributes') {
        if (record.target.matches('.rainbow-username')) {
          addSparks(record.target);
        }
      } else {
        if (
          record.target instanceof Element &&
          record.target.matches('.rainbow-username')
        ) {
          addSparks(record.target);
        }

        record.addedNodes.forEach(visit);
      }
    }
  }).observe(document.documentElement, {
    subtree: true,
    childList: true,
    attributes: true,
    attributeFilter: ['class']
  });
})();
