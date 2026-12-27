'use strict';

async function initProfilePage() {
  const requested = new URLSearchParams(location.search).get('id') || active.id;
  const current = users.find(u => u.id === requested);
  if (!current) { notice('Profile not found.'); return; }
  const own = current.id === active.id;
  const style = current.profile_style || {};
  const frames = ['none', 'cat', 'rabbit', 'fox', 'demon', 'angel', 'bat'];
  let frame = frames.includes(style.frame) ? style.frame : 'none';
  let color = /^#[0-9a-f]{6}$/i.test(style.color || '') ? style.color : '#eeeeee';
  let glow = style.glow === true;
  let particles = ['gold', 'red', 'purple'].includes(style.particles) ? style.particles : 'none';
  let owned = [...(current.profile_cosmetics || [])];
  const frameKey = value => 'frame:' + value;
  const colorKey = value => 'color:' + value.toLowerCase();
  const free = key => key === 'frame:none' || key === 'color:#eeeeee';
  const has = key => free(key) || owned.includes(key);
  if (!has(frameKey(frame))) frame = 'none';
  if (!has(colorKey(color))) color = '#eeeeee';
  if (!has('glow')) glow = false;
  if (particles !== 'none' && !has('particles:' + particles)) particles = 'none';
  function updatePurchase() {
    if (!own) return;
    $('pointbalance').textContent = pointsFor(current.id) + ' points';
    $('pointearnings').textContent = earnedPointsFor(current.id) + ' earned · Views +5 · Likes +10';
    $('styleframe').value = frame;
    $('styleglow').checked = glow;
    $('styleparticles').value = particles;
    $('styleparticles').disabled = false;
    for (const option of $('styleparticles').options) {
      if (option.value === 'none') continue;
      option.disabled = !has('particles:' + option.value);
      option.textContent = option.textContent.replace(/ · .+$/, '') + (option.disabled ? ' · Shop' : ' · Owned');
    }
    $('glowprice').textContent = has('glow') ? ' · Owned' : ' · Shop';
    for (const button of $('colorpalette').querySelectorAll('button')) {
      button.disabled = !has(colorKey(button.dataset.color));
      button.lastElementChild.textContent = button.dataset.name + (button.disabled ? ' · Locked' : '');
    }
    $('savestyle').disabled = false;
  }
  let avatar = current.profile_avatar || '';
  let music = '';
  let loading = 0;
  let musicChanged = false;

  function render() {
    $('previewframe').dataset.frame = frame;
    const validAvatar = /^data:image\/(png|jpeg|webp|gif);base64,/i.test(avatar);
    $('previewavatar').hidden = !validAvatar;
    $('avatarinitial').hidden = validAvatar;
    if (validAvatar) $('previewavatar').src = avatar;
    else $('previewavatar').removeAttribute('src');
    $('avatarinitial').textContent = current.username.slice(0, 1).toUpperCase();
    $('previewname').textContent = current.username;
    applyProfileName($('previewname'), { color, glow, particles }, current.id);
    $('previewpoints').textContent = pointsFor(current.id) + ' points';
    $('previewbio').textContent = own ? $('stylebio').value : (current.profile_bio || '');
    const player = $('previewmusic');
    const validMusic = /^data:audio\/(mpeg|mp3|x-mpeg|x-mp3);base64,/i.test(music);
    player.hidden = !validMusic;
    if (validMusic && player.getAttribute('src') !== music) player.src = music;
    if (!validMusic && player.hasAttribute('src')) { player.pause(); player.removeAttribute('src'); player.load(); }
    updatePurchase();
    if (!loading) $('musicname').textContent = validMusic ? 'MP3 ready to play' : 'No music selected';
  }

  if (own) {
    $('profilesettings').hidden = false;
    $('stylebio').value = current.profile_bio || '';
    for (const option of $('styleframe').options) {
      const key = frameKey(option.value);
      option.textContent = option.textContent.replace(/ · .+$/, '') +
        (has(key) ? (option.value === 'none' ? ' · Free' : ' · Owned') : ' · Shop');
      option.disabled = !has(key);
    }
    $('styleframe').value = frame;
    $('styleglow').checked = glow;
    $('previewlabel').textContent = 'Live preview';
    $('profilesignout').onclick = () => ask('Sign out of Leakbin?', logout);
    const palette = [
      ['White', '#eeeeee'], ['Red', '#ff4545'], ['Orange', '#ff963b'],
      ['Gold', '#ffd34d'], ['Green', '#54e68a'], ['Cyan', '#4de4ef'],
      ['Blue', '#598bff'], ['Purple', '#b77aff'], ['Pink', '#ff70bc']
    ];
    const paletteButtons = palette.map(([name, value]) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'palette-option';
      button.dataset.color = value;
      button.dataset.name = name;
      button.style.setProperty('--swatch', value);
      const dot = document.createElement('span');
      dot.className = 'palette-dot';
      const text = document.createElement('span');
      text.textContent = name;
      button.append(dot, text);
      button.onclick = () => {
        color = value;
        updatePalette();
        render();
      };
      return { button, value };
    });
    function updatePalette() {
      paletteButtons.forEach(({ button, value }) =>
        button.setAttribute('aria-pressed', String(value.toLowerCase() === color.toLowerCase())));
    }
    $('colorpalette').replaceChildren(...paletteButtons.map(x => x.button));
    updatePalette();
    $('stylebio').oninput = render;
    $('styleframe').onchange = () => { frame = $('styleframe').value; render(); };
    $('glowcontrol').hidden = !has('glow');
    $('styleglow').disabled = !has('glow');
    $('styleparticles').onchange = () => { particles = $('styleparticles').value; render(); };
    $('styleglow').onchange = () => { glow = $('styleglow').checked; render(); };
    $('removeavatar').onclick = () => { avatar = ''; render(); };
    $('removemusic').onclick = () => { musicChanged = true; music = ''; render(); };
    $('styleavatar').onchange = async () => {
      const file = $('styleavatar').files[0];
      if (!file) return;
      if (!/^image\/(png|jpeg|webp|gif)$/i.test(file.type)) { notice('Choose an image.'); return; }
      loading++;
      try { avatar = (await readMediaFile(file, 512 * 1024)).data; render(); }
      catch { notice('Picture must be under 512 KB.'); }
      finally { loading--; $('styleavatar').value = ''; }
    };
    $('stylemusic').onchange = async () => {
      const file = $('stylemusic').files[0];
      if (!file) return;
      if (!/\.mp3$/i.test(file.name)) { notice('Choose an MP3 file.'); return; }
      loading++;
      $('musicname').textContent = 'Loading MP3…';
      try {
        const data = (await readMediaFile(file, 10 * 1024 * 1024)).data;
        musicChanged = true;
        music = 'data:audio/mpeg;base64,' + data.split(',')[1];
        render();
      } catch { notice('MP3 must be 10 MB or smaller.'); }
      finally { loading--; $('stylemusic').value = ''; render(); }
    };
    $('styleform').onsubmit = async e => {
      e.preventDefault();
      if (loading) { notice('Please wait for media to load.'); return; }
      if (!profileStyleAvailable) { notice('Apply the profile-style migration first.'); return; }
      $('savestyle').disabled = true;
      try {
        const { error } = await db.from('profiles').update({
          profile_bio: $('stylebio').value.trim(), profile_avatar: avatar,
          profile_style: { frame, color, glow, particles },
          ...(musicChanged ? { profile_music: music } : {})
        }).eq('id', active.id);
        if (error) throw error;
        await loadProfiles();
        notice('Profile saved.');
      } catch (error) { notice('Could not save profile: ' + (error.message || 'Please try again.')); }
      finally { $('savestyle').disabled = false; }
    };
    if (!cosmeticsAvailable) notice('Apply the cosmetics migration to enable purchases.');
  } else {
    $('previewlabel').textContent = 'User profile';
  }
  render();
  if (profileStyleAvailable) {
    const { data, error } = await db.from('profiles').select('profile_music').eq('id', current.id).single();
    if (error) { notice('Could not load profile music: ' + error.message); return; }
    if (!musicChanged) music = data?.profile_music || '';
    render();
  }
}
