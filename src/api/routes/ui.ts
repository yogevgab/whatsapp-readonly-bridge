import type { FastifyInstance } from 'fastify';

const HTML = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>WhatsApp Bridge</title>
  <style>
    *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }
    body { font-family: system-ui, sans-serif; background: #f0f2f5; height: 100vh; display: flex; flex-direction: column; }
    #auth-bar { background: #075e54; color: #fff; padding: 10px 16px; display: flex; align-items: center; gap: 8px; flex-shrink: 0; }
    #auth-bar label { font-size: 13px; white-space: nowrap; }
    #auth-bar input { flex: 1; padding: 5px 8px; border-radius: 4px; border: none; font-size: 13px; max-width: 320px; }
    #auth-bar button { padding: 5px 12px; border-radius: 4px; border: none; background: #25d366; color: #fff; cursor: pointer; font-size: 13px; }
    #auth-bar .status { font-size: 12px; color: #a7f3d0; margin-left: auto; }
    #app { display: flex; flex: 1; overflow: hidden; }
    #sidebar { width: 320px; min-width: 220px; background: #fff; border-right: 1px solid #e5e7eb; display: flex; flex-direction: column; overflow: hidden; }
    #sidebar-header { padding: 12px 16px; font-weight: 600; font-size: 15px; border-bottom: 1px solid #e5e7eb; background: #f9fafb; }
    #chat-list { overflow-y: auto; flex: 1; }
    .chat-item { padding: 12px 16px; cursor: pointer; border-bottom: 1px solid #f3f4f6; transition: background 0.1s; }
    .chat-item:hover, .chat-item.active { background: #e7f3ef; }
    .chat-item .name { font-weight: 500; font-size: 14px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .chat-item .jid { font-size: 11px; color: #6b7280; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .chat-item .badge { font-size: 10px; color: #fff; background: #25d366; border-radius: 8px; padding: 1px 5px; margin-left: 4px; }
    #main { flex: 1; display: flex; flex-direction: column; overflow: hidden; }
    #main-header { padding: 12px 16px; background: #075e54; color: #fff; font-weight: 500; font-size: 15px; display: flex; align-items: center; gap: 8px; flex-shrink: 0; }
    #main-header .jid { font-size: 11px; opacity: 0.7; }
    #messages { flex: 1; overflow-y: auto; padding: 12px 16px; display: flex; flex-direction: column; gap: 6px; }
    .msg-bubble { max-width: 65%; padding: 8px 12px; border-radius: 10px; font-size: 13px; line-height: 1.45; word-break: break-word; }
    .msg-bubble.from-them { background: #fff; align-self: flex-start; border-bottom-left-radius: 2px; box-shadow: 0 1px 2px rgba(0,0,0,0.1); }
    .msg-bubble.from-me { background: #dcf8c6; align-self: flex-end; border-bottom-right-radius: 2px; box-shadow: 0 1px 2px rgba(0,0,0,0.1); }
    .msg-bubble .sender { font-size: 11px; font-weight: 600; color: #075e54; margin-bottom: 2px; }
    .msg-bubble .body { }
    .msg-bubble .meta { font-size: 10px; color: #9ca3af; text-align: right; margin-top: 2px; }
    .msg-bubble .media-tag { font-size: 11px; font-style: italic; color: #6b7280; }
    .msg-bubble.redacted .body { color: #9ca3af; font-style: italic; }
    #load-more { text-align: center; padding: 8px; }
    #load-more button { border: none; background: #e5e7eb; border-radius: 12px; padding: 4px 16px; cursor: pointer; font-size: 12px; color: #374151; }
    #load-more button:hover { background: #d1d5db; }
    #empty { flex: 1; display: flex; align-items: center; justify-content: center; color: #9ca3af; font-size: 14px; }
    .spinner { width: 24px; height: 24px; border: 3px solid #e5e7eb; border-top-color: #075e54; border-radius: 50%; animation: spin 0.7s linear infinite; margin: 20px auto; }
    @keyframes spin { to { transform: rotate(360deg); } }
  </style>
</head>
<body>
  <div id="auth-bar">
    <label for="token-input">API Token:</label>
    <input id="token-input" type="password" placeholder="Paste bearer token from startup logs" />
    <button id="load-btn">Load Chats</button>
    <span class="status" id="conn-status"></span>
  </div>
  <div id="app">
    <div id="sidebar">
      <div id="sidebar-header">Chats</div>
      <div id="chat-list"><div id="empty" style="padding:24px;color:#9ca3af;font-size:13px">Enter token and click Load Chats</div></div>
    </div>
    <div id="main">
      <div id="main-header"><span id="chat-name">Select a chat</span></div>
      <div id="messages"><div id="empty-msg" style="padding:24px;color:#9ca3af;font-size:13px;text-align:center">No chat selected</div></div>
    </div>
  </div>
  <script>
    const BASE = '';
    let token = localStorage.getItem('wa_bridge_token') || '';
    let activeChatJid = null;
    let activeChatName = '';
    let msgCursor = null; // oldest timestamp loaded so far

    const tokenInput = document.getElementById('token-input');
    const loadBtn = document.getElementById('load-btn');
    const chatList = document.getElementById('chat-list');
    const messagesEl = document.getElementById('messages');
    const chatNameEl = document.getElementById('chat-name');
    const connStatus = document.getElementById('conn-status');

    // Pre-fill from URL param or localStorage
    const urlToken = new URLSearchParams(location.search).get('token');
    if (urlToken) { token = urlToken; localStorage.setItem('wa_bridge_token', token); history.replaceState({}, '', location.pathname); }
    if (token) tokenInput.value = token;

    function headers() { return { 'Authorization': 'Bearer ' + token }; }

    async function fetchStatus() {
      try {
        const r = await fetch('/status', { headers: headers() });
        if (r.ok) {
          const d = await r.json();
          connStatus.textContent = 'WA: ' + d.status + ' | msgs: ' + d.messageCount;
        } else { connStatus.textContent = ''; }
      } catch { connStatus.textContent = ''; }
    }

    async function loadChats() {
      token = tokenInput.value.trim();
      if (!token) { alert('Please enter the API bearer token.'); return; }
      localStorage.setItem('wa_bridge_token', token);
      chatList.innerHTML = '<div class="spinner"></div>';
      try {
        const r = await fetch('/chats?limit=200', { headers: headers() });
        if (!r.ok) { chatList.innerHTML = '<div style="padding:16px;color:#ef4444;font-size:13px">Error ' + r.status + ': check token</div>'; return; }
        const { chats } = await r.json();
        renderChatList(chats);
        await fetchStatus();
      } catch (e) { chatList.innerHTML = '<div style="padding:16px;color:#ef4444;font-size:13px">Network error</div>'; }
    }

    function renderChatList(chats) {
      if (!chats.length) { chatList.innerHTML = '<div style="padding:16px;color:#9ca3af;font-size:13px">No chats synced yet. Enable syncFullHistory in config and restart.</div>'; return; }
      chatList.innerHTML = '';
      for (const c of chats) {
        const el = document.createElement('div');
        el.className = 'chat-item';
        el.dataset.jid = c.jid;
        el.innerHTML = '<div class="name">' + esc(c.name) + (c.type === 'group' ? '<span class="badge">group</span>' : '') + '</div><div class="jid">' + esc(c.jid) + '</div>';
        el.addEventListener('click', () => openChat(c.jid, c.name));
        chatList.appendChild(el);
      }
    }

    async function openChat(jid, name) {
      activeChatJid = jid;
      activeChatName = name;
      msgCursor = null;
      document.querySelectorAll('.chat-item').forEach(el => el.classList.toggle('active', el.dataset.jid === jid));
      chatNameEl.innerHTML = esc(name) + ' <span class="jid">' + esc(jid) + '</span>';
      messagesEl.innerHTML = '<div class="spinner"></div>';
      await loadMessages(true);
    }

    async function loadMessages(replace) {
      if (!activeChatJid) return;
      let url = '/chats/' + encodeURIComponent(activeChatJid) + '/messages?limit=50';
      if (msgCursor !== null) url += '&before=' + msgCursor;
      try {
        const r = await fetch(url, { headers: headers() });
        if (!r.ok) { if (replace) messagesEl.innerHTML = '<div style="color:#ef4444;padding:16px">Error ' + r.status + '</div>'; return; }
        const { messages } = await r.json();
        if (replace) messagesEl.innerHTML = '';
        // Remove old load-more button
        const existing = document.getElementById('load-more');
        if (existing) existing.remove();
        if (messages.length === 0 && replace) {
          messagesEl.innerHTML = '<div style="padding:16px;color:#9ca3af;font-size:13px;text-align:center">No messages</div>';
          return;
        }
        const frag = document.createDocumentFragment();
        if (messages.length === 50) {
          const lm = document.createElement('div');
          lm.id = 'load-more';
          lm.innerHTML = '<button id="lm-btn">Load older</button>';
          frag.appendChild(lm);
        }
        for (const m of [...messages].reverse()) {
          frag.appendChild(makeBubble(m));
        }
        if (replace) {
          messagesEl.appendChild(frag);
          messagesEl.scrollTop = messagesEl.scrollHeight;
        } else {
          const scrollBottom = messagesEl.scrollHeight - messagesEl.scrollTop;
          messagesEl.prepend(frag);
          messagesEl.scrollTop = messagesEl.scrollHeight - scrollBottom;
        }
        if (messages.length > 0) msgCursor = messages[messages.length - 1].timestamp;
        const lmBtn = document.getElementById('lm-btn');
        if (lmBtn) lmBtn.addEventListener('click', () => loadMessages(false));
      } catch (e) { if (replace) messagesEl.innerHTML = '<div style="color:#ef4444;padding:16px">Network error</div>'; }
    }

    function makeBubble(m) {
      const el = document.createElement('div');
      el.className = 'msg-bubble ' + (m.from_me ? 'from-me' : 'from-them') + (m.is_redacted ? ' redacted' : '');
      const ts = m.timestamp ? new Date(m.timestamp * 1000).toLocaleString() : '';
      const sender = (!m.from_me && m.sender_name) ? '<div class="sender">' + esc(m.sender_name) + '</div>' : '';
      const body = m.body ? '<div class="body">' + esc(m.body) + '</div>' : (m.media_type ? '<div class="media-tag">[' + esc(m.media_type) + ']</div>' : '<div class="body" style="color:#9ca3af">(empty)</div>');
      el.innerHTML = sender + body + '<div class="meta">' + ts + '</div>';
      return el;
    }

    function esc(s) {
      if (!s) return '';
      return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
    }

    loadBtn.addEventListener('click', loadChats);
    tokenInput.addEventListener('keydown', e => { if (e.key === 'Enter') loadChats(); });

    // Auto-load if token already set
    if (token) loadChats();
  </script>
</body>
</html>`;

export async function uiRoutes(fastify: FastifyInstance): Promise<void> {
  fastify.get('/ui', async (_request, reply) => {
    return reply
      .code(200)
      .header('Content-Type', 'text/html; charset=utf-8')
      .send(HTML);
  });
}
