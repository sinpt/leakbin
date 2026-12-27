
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

async function loadProfiles() {
  const { data, error } = await db
    .from('profiles')
    .select('id, username, role')
    .order('username');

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
    body: p.content,
    author: p.user_id,
    pinned: p.pinned,
    time: new Date(p.created_at).getTime(),
    views: p.views || 0,
    likes: (p.likes || []).map(l => l.user_id)
  }));
}

async function savePost(item) {
  const record = {
    title: item.title,
    content: item.body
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
      .insert({ post_id: postId, user_id: active.id });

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

  link.textContent = 'Profile: ' + (profile?.username || 'User') + ' · Sign out';
  link.href = '#';
  link.onclick = e => {
    e.preventDefault();
    ask('Sign out of Leakbin?', logout);
  };
}

function download(name, text, type) {
  const url = URL.createObjectURL(new Blob([text], { type }));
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

  [
    x.likes.length,
    x.views,
    userName(x.author),
    new Date(x.time).toLocaleDateString()
  ].forEach(value => {
    const td = document.createElement('td');
    td.textContent = value;
    tr.append(td);
  });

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
      ...recent.slice(current * size, (current + 1) * size).map(makeRow)
    );

    $('nopins').hidden = !!pinned.length;
    $('norecent').hidden = !!recent.length;
    $('count').textContent =
      'Showing ' + (pinned.length + Math.min(size, Math.max(0, recent.length - current * size))) +
      ' (of ' + items.length + ' total) pastes';

    $('pagenum').textContent = (current + 1) + ' / ' + pages;
    $('prev').disabled = current === 0;
    $('next').disabled = current >= pages - 1;
  }

  $('query').oninput = () => { current = 0; render(); };
  $('searchbutton').onclick = () => { current = 0; render(); };
  $('query').onkeydown = e => {
    if (e.key === 'Enter') {
      e.preventDefault();
      current = 0;
      render();
    }
  };

  $('prev').onclick = () => { current = Math.max(0, current - 1); render(); };
  $('next').onclick = () => { current++; render(); };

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
      text.length + ' characters · ' + lines + (lines === 1 ? ' line' : ' lines');
  };

  $('content').addEventListener('input', updateCount);
  updateCount();

  $('writeform').onsubmit = async e => {
    e.preventDefault();

    const title = $('title').value.trim();
    const body = $('content').value;

    if (!title || !body.trim()) return;

    try {
      const postId = await savePost({ ...old, id, title, body });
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
    if (!finished &&
      ($('content').value !== (old?.body || '') ||
        $('title').value !== (old?.title || ''))) {
      e.preventDefault();
      e.returnValue = '';
    }
  });

  $('title').focus();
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
  $('meta').textContent =
    userName(x.author) + ' · ' + new Date(x.time).toLocaleDateString() +
    ' · ' + x.views + ' views';

  $('edit').href = 'add-paste.html?id=' + encodeURIComponent(id);

  const canEdit = x.author === active.id || isAdmin();
  $('edit').hidden = !canEdit;
  $('pin').hidden = !isAdmin();
  $('delete').hidden = !isAdmin();

  function updateLikes() {
    const liked = x.likes.includes(active.id);

    $('like').textContent = (liked ? 'Unlike · ' : 'Like · ') + x.likes.length;
    $('like').setAttribute('aria-pressed', String(liked));
    $('like').disabled = x.author === active.id;

    $('likestatus').textContent =
      x.likes.length + (x.likes.length === 1 ? ' like' : ' likes');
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
    $('pin').textContent = x.pinned ? 'Unpin paste' : 'Pin paste';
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
      const { error } = await db.from('posts').delete().eq('id', id);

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

    const label = document.createElement('span');
    label.textContent = u.username +
      (u.role === 'admin' ? ' · Administrator' : ' · User') +
      (u.id === active.id ? ' · Current account' : '');

    row.append(label);

    if (isAdmin() && u.id !== active.id && u.role !== 'admin') {
      const edit = document.createElement('button');
      edit.type = 'button';
      edit.textContent = 'Change username';

      edit.onclick = async () => {
        const proposed = prompt('New username:', u.username);
        if (proposed === null) return;

        const username = proposed.trim();

        if (!username || username.length > 40 ||
            username.toLowerCase() === 'sin') {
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

function initSignup() {
  $('signupform').onsubmit = async e => {
    e.preventDefault();

    const username = $('signupusername').value.trim();
    const password = $('signuppassword').value;

    if (!/^[a-zA-Z0-9_-]{3,24}$/.test(username) ||
        username.toLowerCase() === 'sin') {
      notice('Username must be 3–24 characters and cannot be sin.');
      return;
    }

    if (password.length < 8) {
      notice('Password must contain at least 8 characters.');
      return;
    }

    const button = $('signupform').querySelector('button[type="submit"]');
    button.disabled = true;

    try {
      const { data, error } = await db.functions.invoke('username-auth', {
        body: { action: 'signup', username, password }
      });

      if (error) throw error;
      if (!data?.success) {
        throw new Error(data?.error || 'Could not create the account.');
      }

      location.href = 'login.html?created=1';
    } catch (error) {
      notice(error.message || 'Could not create the account.');
      button.disabled = false;
    }
  };
}

function initLogin() {
  if (new URLSearchParams(location.search).get('created') === '1') {
    notice('Account created. You can now sign in.');
  }

  $('loginform').onsubmit = async e => {
    e.preventDefault();

    const username = $('loginusername').value.trim();
    const password = $('loginpassword').value;

    if (!username || !password) {
      notice('Enter your username and password.');
      return;
    }

    const button = $('loginform').querySelector('button[type="submit"]');
    button.disabled = true;

    try {
      const { data, error } = await db.functions.invoke('username-auth', {
        body: { action: 'login', username, password }
      });

      if (error) throw error;
      if (!data?.success || !data?.session?.access_token ||
          !data?.session?.refresh_token) {
        throw new Error(data?.error || 'Username or password is incorrect.');
      }

      const { error: sessionError } = await db.auth.setSession(data.session);
      if (sessionError) throw sessionError;

      location.href = 'index.html';
    } catch (error) {
      notice(error.message || 'Username or password is incorrect.');
      button.disabled = false;
    }
  };
}

function discordUrl() {
  try {
    return localStorage.getItem('leakbin-discord-link') || '';
  } catch {
    return '';
  }
}

function validDiscordLink(value) {
  try {
    const u = new URL(value);
    return u.protocol === 'https:' &&
      ((u.hostname.toLowerCase() === 'discord.gg' && u.pathname.length > 1) ||
        (u.hostname.toLowerCase() === 'discord.com' && /^\/invite\/[^/]+/.test(u.pathname)));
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

function initDiscord() {
  const url = discordUrl();
  $('discordurl').value = url;

  function refresh() {
    const current = discordUrl();
    $('discordcurrent').textContent =
      current ? 'Community link configured.' : 'No community link configured yet.';
    $('opendiscord').hidden = !validDiscordLink(current);
    if (validDiscordLink(current)) $('opendiscord').href = current;
  }

  $('discordform').onsubmit = e => {
    e.preventDefault();
    const value = $('discordurl').value.trim();

    if (!validDiscordLink(value)) {
      notice('Enter a valid Discord invite link.');
      return;
    }

    localStorage.setItem('leakbin-discord-link', value);
    refresh();
    setupDiscordLinks();
    notice('Discord link saved.');
  };

  refresh();
}

function initBackups() {
  $('backupstats').textContent = items.length + ' pastes';

  $('export').onclick = () => {
    download(
      'leakbin-backup.json',
      JSON.stringify({
        version: 2,
        items: items.map(x => ({
          title: x.title,
          body: x.body,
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

      if (data.version !== 2 || !Array.isArray(data.items)) {
        throw new Error('Invalid backup');
      }

      ask('Import these pastes?', async () => {
        try {
          for (const item of data.items) {
            if (typeof item.title !== 'string' ||
              typeof item.body !== 'string') continue;

            const { error } = await db.from('posts').insert({
              title: item.title,
              content: item.body,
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

  if (page === 'welcome') {
    location.replace('login.html');
    return;
  }

  if (page === 'signup' || page === 'login') {
    const { data } = await db.auth.getSession();

    if (data.session) {
      location.href = 'index.html';
      return;
    }

    if (page === 'signup') initSignup();
    if (page === 'login') initLogin();
    return;
  }

  const { data, error } = await db.auth.getUser();

  if (error || !data.user) {
    location.replace('login.html');
    return;
  }

  active = data.user;

  const { data: currentProfile, error: profileError } = await db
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

  document.querySelector('[data-nav="' + page + '"]')?.classList.add('active');
  setupProfileLink();
  setupDiscordLinks();

  const pages = {
    home: initHome,
    add: initWriter,
    read: initRead,
    users: initUsers,
    backups: initBackups,
    discord: initDiscord
  };

  pages[page]?.();
}

start().catch(error => notice(error.message));
