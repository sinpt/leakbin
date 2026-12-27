// Browser-local comments for the visual preview. No shared service is connected.
(() => {
  const form = document.getElementById('comment-form');
  if (!form) return;
  const input = document.getElementById('comment-text');
  const list = document.getElementById('comment-list');
  const count = document.getElementById('comment-count');
  const key = 'leakbin-preview-comments:' + location.pathname + location.search;
  let comments = [];
  try {
    const saved = JSON.parse(localStorage.getItem(key) || '[]');
    if (Array.isArray(saved)) comments = saved;
  } catch {}
  function render() {
    list.replaceChildren();
    count.textContent = String(comments.length);
    if (!comments.length) {
      const empty = document.createElement('p');
      empty.className = 'comment-empty';
      empty.textContent = 'No comments yet.';
      list.append(empty);
    }
    for (const comment of comments) {
      const item = document.createElement('article');
      item.className = 'comment-item';
      const date = document.createElement('small');
      date.textContent = new Date(comment.date).toLocaleString();
      const text = document.createElement('p');
      text.textContent = comment.text;
      item.append(date, text);
      list.append(item);
    }
  }
  form.addEventListener('submit', event => {
    event.preventDefault();
    const text = input.value.trim();
    if (!text) return;
    comments.push({text, date: new Date().toISOString()});
    try { localStorage.setItem(key, JSON.stringify(comments)); } catch {}
    input.value = '';
    render();
  });
  render();
})();
