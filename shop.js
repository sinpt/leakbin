'use strict';

function initShop() {
  const current = users.find(u => u.id === active.id);
  if (!current) return;
  const groups = [
    { title: 'Frames', items: [
      ['frame:cat', 'Cat ears', 'cat'], ['frame:rabbit', 'Rabbit ears', 'rabbit'],
      ['frame:fox', 'Fox ears', 'fox'], ['frame:demon', 'Demon horns', 'demon'],
      ['frame:angel', 'Angel halo', 'angel'], ['frame:bat', 'Bat wings', 'bat']
    ] },
    { title: 'Name colors', items: [
      ['color:#ff4545', 'Red'], ['color:#ff963b', 'Orange'], ['color:#ffd34d', 'Gold'],
      ['color:#54e68a', 'Green'], ['color:#4de4ef', 'Cyan'], ['color:#598bff', 'Blue'],
      ['color:#b77aff', 'Purple'], ['color:#ff70bc', 'Pink']
    ] },
    { title: 'Animated particles', items: [
      ['particles:gold', 'Golden sparks'], ['particles:red', 'Red embers'],
      ['particles:purple', 'Purple stars']
    ] }
  ];

  function render() {
    const owned = current.profile_cosmetics || [];
    $('shopbalance').textContent = pointsFor(active.id) + ' points';
    if (!cosmeticsAvailable) $('shopstatus').textContent = 'Apply site-admin-migration.sql to enable purchases.';
    const catalog = $('shopcatalog');
    catalog.replaceChildren();
    for (const group of groups) {
      const section = document.createElement('section');
      const heading = document.createElement('h2');
      heading.textContent = group.title;
      const grid = document.createElement('div');
      grid.className = 'shop-grid';
      for (const [key, name, frame] of group.items) {
        const card = document.createElement('article');
        card.className = 'shop-card';
        const sample = document.createElement('div');
        sample.className = 'shop-sample';
        if (frame) {
          sample.className = 'profile-frame';
          sample.dataset.frame = frame;
          sample.textContent = 'L';
        } else {
          sample.textContent = current.username;
          const style = key === 'glow' ? { color: '#eeeeee', glow: true } :
            key.startsWith('particles:') ? { color: '#eeeeee', particles: key.split(':')[1] } :
            { color: key.split(':')[1] };
          applyProfileName(sample, style);
        }
        const title = document.createElement('h3');
        title.textContent = name;
        const button = document.createElement('button');
        const cost = cosmeticPrices[key];
        button.textContent = owned.includes(key) ? 'Owned' : 'Buy · ' + cost + ' pts';
        button.disabled = owned.includes(key) || !cosmeticsAvailable || pointsFor(active.id) < cost;
        button.onclick = () => ask('Buy ' + name + ' for ' + cost + ' points?', async () => {
          button.disabled = true;
          try {
            const { data, error } = await db.rpc('buy_profile_cosmetic', { p_item: key });
            if (error) throw error;
            current.profile_cosmetics = data || owned;
            notice('Purchased! Equip it from your profile.');
          } catch (error) { notice('Purchase failed: ' + (error.message || 'Please try again.')); }
          finally { render(); }
        });
        card.append(sample, title, button);
        grid.append(card);
      }
      section.append(heading, grid);
      catalog.append(section);
    }
  }
  render();
}
