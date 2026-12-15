/* ==========================================================================
   VAHI-Kernel — Site Interactions (Projects + Core)
   ========================================================================== */

(function() {
  'use strict';

  // --- Constants ---
  const ORG = 'VAHI-PROJECT';
  const GITHUB_API = 'https://api.github.com';
  const THEME_KEY = 'vahi-kernel-theme';
  const COMMON_MD_FILES = ['README.md', 'CHANGELOG.md', 'CONTRIBUTING.md', 'LICENSE.md', 'LICENSE', 'AGENTS.md', 'CODE_OF_CONDUCT.md', 'SECURITY.md'];

  // --- Cache (localStorage, 1h TTL) ---
  const CACHE_PREFIX = 'vahi-site:cache:';
  const CACHE_TTL = 60 * 60 * 1000; // 1 hour

  function cacheKey(path) { return CACHE_PREFIX + path; }

  function cacheGet(path) {
    try {
      const raw = localStorage.getItem(cacheKey(path));
      if (!raw) return null;
      const entry = JSON.parse(raw);
      if (Date.now() - entry.ts > CACHE_TTL) { localStorage.removeItem(cacheKey(path)); return null; }
      return entry.data;
    } catch { return null; }
  }

  function cacheSet(path, data) {
    try {
      const raw = JSON.stringify({ ts: Date.now(), data });
      if (raw.length > 2 * 1024 * 1024) return; // skip huge entries (quota safety)
      localStorage.setItem(cacheKey(path), raw);
    } catch { /* quota exceeded — keep using network */ }
  }

  function getCacheStats() {
    let count = 0, bytes = 0, newest = 0;
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (!k || !k.startsWith(CACHE_PREFIX)) continue;
        const raw = localStorage.getItem(k);
        count++;
        bytes += raw.length;
        try { newest = Math.max(newest, JSON.parse(raw).ts); } catch {}
      }
    } catch {}
    return { count, kb: (bytes / 1024).toFixed(0), ts: newest };
  }

  function clearCache() {
    const keys = [];
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k && k.startsWith(CACHE_PREFIX)) keys.push(k);
      }
      keys.forEach(k => localStorage.removeItem(k));
    } catch {}
    return keys.length;
  }

  function updateCacheStatus() {
    const el = document.getElementById('cacheStatus');
    if (!el) return;
    const s = getCacheStats();
    if (!s.count) {
      el.innerHTML = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg> Cache empty';
    } else {
      const when = s.ts ? new Date(s.ts).toLocaleTimeString() : '';
      el.innerHTML = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 12a9 9 0 11-3-6.7"/><polyline points="21 3 21 9 15 9"/></svg> ${s.count} cached · ${s.kb} KB${when ? ` · ${when}` : ''}`;
    }
  }

  function showToast(msg, type) {
    let toast = document.getElementById('siteToast');
    if (!toast) {
      toast = document.createElement('div');
      toast.id = 'siteToast';
      toast.className = 'site-toast';
      toast.setAttribute('role', 'status');
      document.body.appendChild(toast);
    }
    toast.className = `site-toast show ${type || ''}`;
    toast.textContent = msg;
    clearTimeout(showToast._timer);
    showToast._timer = setTimeout(() => { toast.className = 'site-toast'; }, 2500);
  }

  // --- Theme Toggle ---
  function syncThemeColor() {
    const meta = document.getElementById('themeColorMeta');
    if (!meta) return;
    const theme = document.documentElement.getAttribute('data-theme');
    meta.setAttribute('content', theme === 'dark' ? '#0b0f17' : '#ffffff');
  }

  function applyTheme(theme) {
    document.documentElement.setAttribute('data-theme', theme);
    syncThemeColor();
  }

  function initTheme() {
    const stored = localStorage.getItem(THEME_KEY);
    if (stored) { applyTheme(stored); return; }
    applyTheme(window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
  }

  function toggleTheme() {
    const html = document.documentElement;
    const current = html.getAttribute('data-theme');
    const next = current === 'dark' ? 'light' : 'dark';
    applyTheme(next);
    localStorage.setItem(THEME_KEY, next);
  }

  function setupThemeToggle() {
    const themeToggle = document.getElementById('themeToggle');
    if (!themeToggle) return;
    themeToggle.addEventListener('click', toggleTheme);
    themeToggle.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggleTheme(); } });
  }

  const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
  const onSchemeChange = (e) => { if (!localStorage.getItem(THEME_KEY)) applyTheme(e.matches ? 'dark' : 'light'); };
  if (mediaQuery.addEventListener) mediaQuery.addEventListener('change', onSchemeChange);
  else if (mediaQuery.addListener) mediaQuery.addListener(onSchemeChange);

  // --- Smooth Scroll ---
  function getHeaderHeight() { const h = document.querySelector('.header'); return h ? h.offsetHeight : 72; }

  function setupSmoothScroll() {
    document.querySelectorAll('a[href^="#"]').forEach(anchor => {
      anchor.addEventListener('click', function(e) {
        const targetId = this.getAttribute('href');
        if (targetId === '#') return;
        const target = document.querySelector(targetId);
        if (target) {
          e.preventDefault();
          const headerHeight = getHeaderHeight();
          const targetPosition = target.getBoundingClientRect().top + window.pageYOffset - headerHeight;
          window.scrollTo({ top: targetPosition, behavior: 'smooth' });
          history.pushState(null, '', targetId);
        }
      });
    });
  }

  // --- Reveal Animations ---
  function setupRevealAnimations() {
    const revealElements = document.querySelectorAll('.status-column, .crate-item, .phase, .verify-block, .project-card, .project-list-item');
    if (!('IntersectionObserver' in window) || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      revealElements.forEach(el => el.classList.add('is-visible'));
      return;
    }
    const revealObserver = new IntersectionObserver((entries) => {
      entries.forEach(entry => { if (entry.isIntersecting) { entry.target.classList.add('is-visible'); revealObserver.unobserve(entry.target); } });
    }, { threshold: 0.1, rootMargin: '0px 0px -50px 0px' });
    revealElements.forEach(el => { el.classList.add('reveal'); revealObserver.observe(el); });
  }

  // --- Copy Code Blocks ---
  function setupCodeCopy() {
    const copySVG = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect><path d="M5 15H4a2 2 0 01-2-2V4a2 2 0 012-2h9a2 2 0 012 2v1"></path></svg>';
    const checkSVG = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"></polyline></svg>';
    document.querySelectorAll('.code-content code, .markdown-body pre code').forEach(block => {
      const wrapper = block.closest('.code-content, .markdown-body pre'); if (!wrapper) return;
      if (wrapper.querySelector('.copy-btn')) return;
      const copyBtn = document.createElement('button'); copyBtn.className = 'copy-btn'; copyBtn.setAttribute('aria-label', 'Copy code'); copyBtn.innerHTML = copySVG;
      copyBtn.style.cssText = `position:absolute;top:8px;right:8px;padding:6px;border:1px solid var(--border-strong);border-radius:var(--radius-sm);background:var(--bg-elevated);color:var(--fg-muted);cursor:pointer;opacity:0;transition:opacity var(--transition-fast),color var(--transition-fast),border-color var(--transition-fast);`;
      wrapper.style.position = 'relative'; wrapper.appendChild(copyBtn);
      const showCopy = () => { copyBtn.style.opacity = '1'; };
      const hideCopy = () => { if (document.activeElement !== copyBtn && !wrapper.matches(':hover')) copyBtn.style.opacity = '0'; };
      wrapper.addEventListener('mouseenter', showCopy); wrapper.addEventListener('mouseleave', hideCopy);
      copyBtn.addEventListener('focus', showCopy); copyBtn.addEventListener('blur', hideCopy);
      copyBtn.addEventListener('click', async () => {
        const text = block.textContent; if (!navigator.clipboard || !text.trim()) return;
        try { await navigator.clipboard.writeText(text); copyBtn.innerHTML = checkSVG; copyBtn.classList.add('copied'); setTimeout(() => { copyBtn.innerHTML = copySVG; copyBtn.classList.remove('copied'); }, 1500); } catch (err) {}
      });
    });
  }

  // --- GitHub API (cached) ---
  async function ghFetch(path, bypassCache) {
    if (!bypassCache) {
      const cached = cacheGet(path);
      if (cached !== null) return cached;
    }
    const res = await fetch(`${GITHUB_API}${path}`, { headers: { Accept: 'application/vnd.github+json' } });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(`${res.status} ${res.statusText}${err.message ? ': ' + err.message : ''}`);
    }
    const data = await res.json();
    cacheSet(path, data);
    return data;
  }

  async function fetchOrgRepos() {
    const all = [];
    let page = 1;
    while (true) {
      const data = await ghFetch(`/orgs/${ORG}/repos?per_page=100&page=${page}&type=public&sort=updated`);
      if (!data.length) break;
      all.push(...data);
      page++;
    }
    return all.filter(r => !r.fork && !r.archived);
  }

  async function fetchRepoContents(owner, repo, path) {
    try {
      const data = await ghFetch(`/repos/${owner}/${repo}/contents/${path}`);
      if (Array.isArray(data)) return data;
      if (data.content) return atob(data.content.replace(/\n/g, ''));
      return null;
    } catch { return null; }
  }

  async function fetchAllMarkdown(owner, repo) {
    const results = {};
    await Promise.all(COMMON_MD_FILES.map(async name => {
      const content = await fetchRepoContents(owner, repo, name);
      if (content) results[name] = content;
    }));
    // Also check root for any .md files
    try {
      const root = await ghFetch(`/repos/${owner}/${repo}/contents/`);
      const mdFiles = root.filter(f => f.name.endsWith('.md') && !COMMON_MD_FILES.includes(f.name));
      await Promise.all(mdFiles.slice(0, 5).map(async f => {
        const content = await fetchRepoContents(owner, repo, f.name);
        if (content) results[f.name] = content;
      }));
    } catch {}
    return results;
  }

  async function fetchLanguages(owner, repo) {
    try { return await ghFetch(`/repos/${owner}/${repo}/languages`); } catch { return {}; }
  }

  async function fetchTopics(owner, repo) {
    try { const data = await ghFetch(`/repos/${owner}/${repo}/topics`); return data.names || []; } catch { return []; }
  }

  async function fetchReleases(owner, repo) {
    try { return await ghFetch(`/repos/${owner}/${repo}/releases?per_page=5`); } catch { return []; }
  }

  // --- Markdown Parser (line-based, handles badges/tables/quotes/code) ---
  function mdInline(text) {
    let s = text;
    // Protect inline code spans from other formatting
    const codes = [];
    s = s.replace(/`([^`]+)`/g, (_, code) => {
      codes.push(code.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'));
      return `\u0000C${codes.length - 1}\u0000`;
    });
    // Escape HTML outside code
    s = s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    // Badges: [![alt](img)](url) — must run before plain images/links
    s = s.replace(/\[!\[([^\]]*)\]\(([^)\s]+)\)\]\(([^)\s]+)\)/g,
      '<a href="$3" target="_blank" rel="noopener"><img class="md-badge" src="$2" alt="$1" loading="lazy"></a>');
    // Plain images
    s = s.replace(/!\[([^\]]*)\]\(([^)\s]+)\)/g, '<img src="$2" alt="$1" loading="lazy">');
    // Links
    s = s.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>');
    // Bold + italic
    s = s.replace(/\*\*\*(.+?)\*\*\*/g, '<strong><em>$1</em></strong>');
    s = s.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
    s = s.replace(/__(.+?)__/g, '<strong>$1</strong>');
    s = s.replace(/(^|[^*])\*([^*\n]+)\*/g, '$1<em>$2</em>');
    // Strikethrough
    s = s.replace(/~~(.+?)~~/g, '<del>$1</del>');
    // Restore code spans
    s = s.replace(/\u0000C(\d+)\u0000/g, (_, i) => `<code>${codes[+i]}</code>`);
    return s;
  }

  function parseMarkdown(md) {
    if (!md) return '';
    const lines = md.split('\n');
    let html = '';
    let i = 0;

    const isBlock = (l) => /^```/.test(l) || /^#{1,6}\s/.test(l) || /^>\s?/.test(l) ||
      /^\s*([-*+]|\d+\.)\s+/.test(l) || /^(-{3,}|\*{3,}|_{3,})$/.test(l.trim());

    while (i < lines.length) {
      const line = lines[i];

      // Fenced code block
      if (/^```/.test(line)) {
        const lang = line.slice(3).trim();
        const code = [];
        i++;
        while (i < lines.length && !/^```/.test(lines[i])) { code.push(lines[i]); i++; }
        i++; // skip closing fence
        html += `<pre><code class="language-${escapeHtml(lang)}">${code.join('\n').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')}</code></pre>`;
        continue;
      }

      // Heading
      const h = line.match(/^(#{1,6})\s+(.*)$/);
      if (h) { const n = h[1].length; html += `<h${n}>${mdInline(h[2])}</h${n}>`; i++; continue; }

      // Horizontal rule
      if (/^(-{3,}|\*{3,}|_{3,})$/.test(line.trim())) { html += '<hr>'; i++; continue; }

      // Blockquote (consecutive > lines)
      if (/^>\s?/.test(line)) {
        const q = [];
        while (i < lines.length && /^>\s?/.test(lines[i])) { q.push(lines[i].replace(/^>\s?/, '')); i++; }
        html += `<blockquote>${mdInline(q.join(' '))}</blockquote>`;
        continue;
      }

      // Table (header + separator row)
      if (line.includes('|') && i + 1 < lines.length && /^\s*\|?[\s:|-]*-[\s:|-]*\|?\s*$/.test(lines[i + 1])) {
        const cells = (row) => row.replace(/^\s*\|/, '').replace(/\|\s*$/, '').split('|').map(c => c.trim());
        const headers = cells(line);
        i += 2; // skip header and separator
        const rows = [];
        while (i < lines.length && lines[i].includes('|') && lines[i].trim()) { rows.push(cells(lines[i])); i++; }
        html += '<table><thead><tr>' + headers.map(x => `<th>${mdInline(x)}</th>`).join('') + '</tr></thead><tbody>';
        rows.forEach(r => { html += '<tr>' + r.map(c => `<td>${mdInline(c)}</td>`).join('') + '</tr>'; });
        html += '</tbody></table>';
        continue;
      }

      // Lists (unordered, ordered, task items)
      if (/^\s*([-*+]|\d+\.)\s+/.test(line)) {
        const ordered = /^\s*\d+\.\s+/.test(line);
        const tag = ordered ? 'ol' : 'ul';
        html += `<${tag}>`;
        while (i < lines.length && /^\s*([-*+]|\d+\.)\s+/.test(lines[i])) {
          const content = lines[i].match(/^\s*([-*+]|\d+\.)\s+(.*)$/)[2];
          const task = content.match(/^\[( |x|X)\]\s+(.*)$/);
          if (task) {
            html += `<li class="task-list-item"><input type="checkbox" ${task[1].toLowerCase() === 'x' ? 'checked' : ''} disabled> ${mdInline(task[2])}</li>`;
          } else {
            html += `<li>${mdInline(content)}</li>`;
          }
          i++;
        }
        html += `</${tag}>`;
        continue;
      }

      // Blank line
      if (!line.trim()) { i++; continue; }

      // Paragraph
      const para = [line];
      i++;
      while (i < lines.length && lines[i].trim() && !isBlock(lines[i])) { para.push(lines[i]); i++; }
      html += `<p>${mdInline(para.join(' '))}</p>`;
    }
    return html;
  }

  // --- Changelog Parser (Keep a Changelog) ---
  function parseChangelog(md) {
    if (!md) return [];
    const versions = [];
    const lines = md.split('\n');
    let current = null;
    for (const line of lines) {
      const verMatch = line.match(/^##\s+\[?([\d.]+(?:-[\w.]+)?)\]?\s*-?\s*(\d{4}-\d{2}-\d{2})?/);
      if (verMatch) {
        if (current) versions.push(current);
        current = { version: verMatch[1], date: verMatch[2] || '', sections: {}, currentSection: null, raw: [] };
        continue;
      }
      if (current) current.raw.push(line);
      const secMatch = line.match(/^###\s+(Added|Changed|Deprecated|Removed|Fixed|Security)/i);
      if (secMatch && current) {
        current.currentSection = secMatch[1].toLowerCase();
        current.sections[current.currentSection] = [];
        continue;
      }
      if (current && current.currentSection && line.trim().match(/^[-*+]\s/)) {
        current.sections[current.currentSection].push(line.trim().slice(1).trim());
      }
    }
    if (current) versions.push(current);
    return versions;
  }

  function renderChangelog(versions) {
    if (!versions.length) return '<p class="modal-empty">No changelog found.</p>';
    return versions.map(v => {
      let html = `<details class="changelog-version" ${versions.indexOf(v) === 0 ? 'open' : ''}>`;
      html += `<summary><strong>v${escapeHtml(v.version)}</strong>${v.date ? ` <span class="changelog-date">${escapeHtml(v.date)}</span>` : ''}</summary>`;
      Object.entries(v.sections).forEach(([sec, items]) => {
        if (items.length) {
          html += `<h5>${sec.charAt(0).toUpperCase() + sec.slice(1)}</h5><ul>`;
          items.forEach(item => { html += `<li>${escapeHtml(item)}</li>`; });
          html += `</ul>`;
        }
      });
      html += `</details>`;
      return html;
    }).join('');
  }

  // --- Language Colors ---
  const LANG_COLORS = {
    Rust: '#dea584', JavaScript: '#f1e05a', TypeScript: '#2b7489', Python: '#3572A5',
    Go: '#00ADD8', C: '#555555', 'C++': '#f34b7d', 'C#': '#178600', Shell: '#89e051',
    HTML: '#e34c26', CSS: '#563d7c', Dockerfile: '#384d54', Makefile: '#427819',
    Vue: '#41b883', Svelte: '#ff3e00', Swift: '#fa7343', Kotlin: '#7f52ff',
    Ruby: '#701516', PHP: '#4F5D95', Java: '#b07219', Lua: '#000080', R: '#198ce7'
  };

  function langColor(lang) { return LANG_COLORS[lang] || '#64748b'; }

  // --- HTML Escape ---
  function escapeHtml(str) {
    return String(str).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  }

  // --- Format Meta ---
  function formatMeta(repo, languages) {
    const parts = [];
    if (repo.stargazers_count) parts.push(`<span class="meta-item" title="Stars"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg> ${repo.stargazers_count.toLocaleString()}</span>`);
    if (repo.forks_count) parts.push(`<span class="meta-item" title="Forks"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 5v14M5 12h14"/></svg> ${repo.forks_count.toLocaleString()}</span>`);
    if (repo.watchers_count) parts.push(`<span class="meta-item" title="Watchers"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg> ${repo.watchers_count.toLocaleString()}</span>`);
    if (repo.open_issues_count) parts.push(`<span class="meta-item" title="Open Issues"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg> ${repo.open_issues_count}</span>`);
    const topLangs = Object.entries(languages).sort((a,b) => b[1]-a[1]).slice(0, 3);
    topLangs.forEach(([lang, bytes]) => {
      parts.push(`<span class="meta-item lang" style="--lang-color: ${langColor(lang)}" title="${lang}: ${(bytes/1024).toFixed(1)} KB">${lang}</span>`);
    });
    if (repo.license?.spdx_id) parts.push(`<span class="meta-item" title="License"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M15 3h6a2 2 0 012 2v14a2 2 0 01-2 2h-6"/><path d="M10 3H5a2 2 0 00-2 2v14a2 2 0 002 2h5"/><line x1="10" y1="3" x2="10" y2="21"/></svg> ${repo.license.spdx_id}</span>`);
    const updated = new Date(repo.updated_at).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
    parts.push(`<span class="meta-item" title="Last updated"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg> ${updated}</span>`);
    return parts.join('');
  }

  // --- State ---
  let reposCache = [];
  let currentSort = 'stars';
  let currentView = 'grid';
  let currentFilter = '';
  let modalRepo = null;
  let modalData = null;

  // --- Render Project Card (Grid) ---
  function renderProjectCard(repo, languages) {
    const desc = repo.description || 'No description provided';
    const card = document.createElement('article');
    card.className = 'project-card reveal';
    card.setAttribute('role', 'listitem');
    card.dataset.repo = repo.name;
    card.innerHTML = `
      <div class="project-card-header">
        <h3 class="project-name">${escapeHtml(repo.name)}</h3>
        <span class="project-visibility">${repo.private ? 'Private' : 'Public'}</span>
      </div>
      <p class="project-desc">${escapeHtml(desc)}</p>
      <div class="project-meta">${formatMeta(repo, languages)}</div>
      <div class="project-topics" id="topics-${repo.name}"></div>
      <div class="project-actions">
        <button class="btn btn--secondary btn-sm view-modal" data-repo="${repo.name}" type="button">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>
          Quick View
        </button>
        <a class="btn btn--primary btn-sm" href="${repo.html_url}" target="_blank" rel="noopener">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><path d="M12 0C5.374 0 0 5.373 0 12c0 5.302 3.438 9.8 8.207 11.387.599.111.793-.261.793-.577v-2.234c-3.338.726-4.033-1.416-4.033-1.416-.546-1.387-1.333-1.756-1.333-1.756-1.089-.745.083-.729.083-.729 1.205.084 1.839 1.237 1.839 1.237 1.07 1.834 2.807 1.304 3.492.997.107-.775.418-1.305.762-1.604-2.665-.305-5.467-1.334-5.467-5.931 0-1.311.469-2.381 1.236-3.221-.124-.303-.535-1.524.117-3.176 0 0 1.008-.322 3.301 1.23A11.509 11.509 0 0112 5.803c1.02.005 2.047.138 3.006.404 2.291-1.552 3.297-1.23 3.297-1.23.653 1.653.242 2.874.118 3.176.77.84 1.235 1.911 1.235 3.221 0 4.609-2.807 5.624-5.479 5.921.43.372.823 1.102.823 2.222v3.293c0 .319.192.694.801.576C20.566 21.797 24 17.3 24 12c0-6.627-5.373-12-12-12z"/></svg>
          GitHub
        </a>
      </div>
    `;
    card.querySelector('.view-modal').addEventListener('click', (e) => { e.stopPropagation(); openModal(repo); });
    card.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openModal(repo); } });
    card.setAttribute('tabindex', '0');
    return card;
  }

  // --- Render Project Item (List) ---
  function renderProjectListItem(repo, languages) {
    const item = document.createElement('div');
    item.className = 'project-list-item reveal';
    item.setAttribute('role', 'listitem');
    item.dataset.repo = repo.name;
    const desc = repo.description || 'No description provided';
    item.innerHTML = `
      <div class="list-item-main">
        <div class="list-item-header">
          <a class="list-item-name" href="${repo.html_url}" target="_blank" rel="noopener">${escapeHtml(repo.name)}</a>
          <span class="project-visibility">${repo.private ? 'Private' : 'Public'}</span>
        </div>
        <p class="list-item-desc">${escapeHtml(desc)}</p>
        <div class="list-item-topics" id="list-topics-${repo.name}"></div>
      </div>
      <div class="list-item-meta">${formatMeta(repo, languages)}</div>
      <div class="list-item-actions">
        <button class="btn btn--secondary btn-sm view-modal" data-repo="${repo.name}" type="button">Quick View</button>
        <a class="btn btn--primary btn-sm" href="${repo.html_url}" target="_blank" rel="noopener">GitHub</a>
      </div>
    `;
    item.querySelector('.view-modal').addEventListener('click', (e) => { e.stopPropagation(); openModal(repo); });
    return item;
  }

  // --- Load Projects ---
  async function loadProjects() {
    const grid = document.getElementById('projectsGrid');
    const list = document.getElementById('projectsList');
    const errorEl = document.getElementById('projectsError');
    const emptyEl = document.getElementById('projectsEmpty');
    const subtitle = document.getElementById('projectsSubtitle');
    const langFilter = document.getElementById('languageFilter');
    if (!grid || !list) return;

    try {
      subtitle.textContent = `Loading ${ORG} repositories…`;
      reposCache = await fetchOrgRepos();

      // Populate language filter (clear old entries first to avoid duplicates on reload)
      const allLangs = new Set();
      await Promise.all(reposCache.map(async repo => {
        const langs = await fetchLanguages(ORG, repo.name);
        repo._languages = langs;
        Object.keys(langs).forEach(l => allLangs.add(l));
      }));
      while (langFilter.options.length > 1) langFilter.remove(1);
      const prevFilter = langFilter.value;
      Array.from(allLangs).sort().forEach(lang => {
        const opt = document.createElement('option');
        opt.value = lang; opt.textContent = lang;
        langFilter.appendChild(opt);
      });
      if (Array.from(langFilter.options).some(o => o.value === prevFilter)) langFilter.value = prevFilter;

      subtitle.textContent = `${reposCache.length} repositories`;
      renderAll();
      setupRevealAnimations();
      updateCacheStatus();
    } catch (err) {
      subtitle.textContent = 'Failed to load';
      errorEl.style.display = 'block';
      errorEl.innerHTML = `<p class="error-msg">Could not fetch repositories: ${escapeHtml(err.message)}</p><p class="error-hint">GitHub API limit: 60 requests/hour per IP. Try again later or <a href="https://github.com/${ORG}" target="_blank" rel="noopener">view on GitHub</a>.</p>`;
    }
  }

  function renderAll() {
    const grid = document.getElementById('projectsGrid');
    const list = document.getElementById('projectsList');
    const emptyEl = document.getElementById('projectsEmpty');
    const search = document.getElementById('projectSearch')?.value.toLowerCase() || '';
    const lang = document.getElementById('languageFilter')?.value || '';

    let filtered = reposCache.filter(repo => {
      if (search && !repo.name.toLowerCase().includes(search) && !(repo.description||'').toLowerCase().includes(search)) return false;
      if (lang && !repo._languages?.[lang]) return false;
      return true;
    });

    // Sort
    filtered.sort((a, b) => {
      switch (currentSort) {
        case 'stars': return (b.stargazers_count||0) - (a.stargazers_count||0);
        case 'forks': return (b.forks_count||0) - (a.forks_count||0);
        case 'updated': return new Date(b.updated_at) - new Date(a.updated_at);
        case 'name': return a.name.localeCompare(b.name);
        case 'size': return (b.size||0) - (a.size||0);
        default: return 0;
      }
    });

    if (filtered.length === 0) {
      grid.innerHTML = ''; list.innerHTML = '';
      emptyEl.style.display = 'flex';
      return;
    }
    emptyEl.style.display = 'none';

    if (currentView === 'grid') {
      grid.hidden = false; list.hidden = true;
      grid.innerHTML = '';
      filtered.forEach(repo => grid.appendChild(renderProjectCard(repo, repo._languages || {})));
      filtered.forEach(repo => {
        const topicsEl = document.getElementById(`topics-${repo.name}`);
        if (topicsEl && repo.topics?.length) topicsEl.innerHTML = repo.topics.map(t => `<span class="topic">${escapeHtml(t)}</span>`).join('');
      });
    } else {
      grid.hidden = true; list.hidden = false;
      list.innerHTML = '';
      filtered.forEach(repo => list.appendChild(renderProjectListItem(repo, repo._languages || {})));
      filtered.forEach(repo => {
        const topicsEl = document.getElementById(`list-topics-${repo.name}`);
        if (topicsEl && repo.topics?.length) topicsEl.innerHTML = repo.topics.map(t => `<span class="topic">${escapeHtml(t)}</span>`).join('');
      });
    }
  }

  // --- Modal ---
  function getModal() { return document.getElementById('projectModal'); }
  function getModalBody() { return document.getElementById('modalBody'); }
  function getModalTitle() { return document.getElementById('modalRepoName'); }
  function getModalLink() { return document.getElementById('modalRepoLink'); }
  function getModalMeta() { return document.getElementById('modalMeta'); }
  function getModalVisibility() { return document.getElementById('modalVisibility'); }
  function getModalTabs() { return document.getElementById('modalTabs'); }
  function getModalClose() { return document.getElementById('modalClose'); }
  function getModalViewFull() { return document.getElementById('modalViewFull'); }

  function updateUrl(repoName) {
    const url = repoName ? `projects.html#${repoName}` : 'projects.html';
    history.pushState({ repo: repoName }, '', url);
  }

  function closeModal() {
    const modal = getModal();
    modal.hidden = true;
    document.body.style.overflow = '';
    modalRepo = null;
    modalData = null;
    updateUrl(null);
  }

  async function openModal(repo) {
    const modal = getModal();
    modalRepo = repo;
    getModalTitle().textContent = repo.name;
    getModalLink().href = repo.html_url;
    getModalVisibility().textContent = repo.private ? 'Private' : 'Public';
    getModalVisibility().className = `modal-visibility ${repo.private ? 'private' : 'public'}`;
    getModalMeta().innerHTML = formatMeta(repo, repo._languages || {});
    getModalViewFull().href = `project.html#${repo.name}`;
    getModalBody().innerHTML = '<div class="modal-loading"><svg class="spinner" width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10" stroke-opacity="0.25"/><path d="M12 2a10 10 0 0110 10" stroke-linecap="round"><animateTransform attributeName="transform" type="rotate" dur="1s" from="0 12 12" to="360 12 12" repeatCount="indefinite"/></path></svg><p>Loading documentation…</p></div>';
    modal.hidden = false;
    document.body.style.overflow = 'hidden';
    updateUrl(repo.name);

    try {
      const [mdFiles, releases, topics] = await Promise.all([
        fetchAllMarkdown(ORG, repo.name),
        fetchReleases(ORG, repo.name),
        fetchTopics(ORG, repo.name)
      ]);

      modalData = { mdFiles, releases, topics };

      // Update tabs based on available files
      const tabs = getModalTabs();
      const tabMap = {
        readme: 'README.md',
        changelog: 'CHANGELOG.md',
        contributing: 'CONTRIBUTING.md',
        license: 'LICENSE.md',
        files: null
      };
      tabs.querySelectorAll('.modal-tab').forEach(btn => {
        const key = btn.dataset.tab;
        if (key === 'files') {
          btn.style.display = 'inline-flex';
        } else if (mdFiles[tabMap[key]]) {
          btn.style.display = 'inline-flex';
        } else {
          btn.style.display = 'none';
        }
      });

      // Activate first visible tab
      const firstVisible = tabs.querySelector('.modal-tab[style*="inline-flex"], .modal-tab:not([style*="none"])');
      if (firstVisible) switchTab(firstVisible.dataset.tab);

      setupCodeCopy();
    } catch (err) {
      getModalBody().innerHTML = `<div class="error-msg">Failed to load details: ${escapeHtml(err.message)}</div>`;
    }
  }

  function switchTab(tabName) {
    const tabs = getModalTabs();
    const body = getModalBody();
    if (!modalData) return;

    tabs.querySelectorAll('.modal-tab').forEach(btn => {
      btn.setAttribute('aria-selected', btn.dataset.tab === tabName);
    });

    const { mdFiles, releases, topics } = modalData;

    let html = '';
    switch (tabName) {
      case 'readme':
        html = mdFiles['README.md'] ? `<div class="markdown-body">${parseMarkdown(mdFiles['README.md'])}</div>` : '<p class="modal-empty">No README found.</p>';
        break;
      case 'changelog':
        html = mdFiles['CHANGELOG.md'] ? renderChangelog(parseChangelog(mdFiles['CHANGELOG.md'])) : '<p class="modal-empty">No CHANGELOG found.</p>';
        break;
      case 'contributing':
        html = mdFiles['CONTRIBUTING.md'] ? `<div class="markdown-body">${parseMarkdown(mdFiles['CONTRIBUTING.md'])}</div>` : '<p class="modal-empty">No CONTRIBUTING guide found.</p>';
        break;
      case 'license':
        const licenseContent = mdFiles['LICENSE.md'] || mdFiles['LICENSE'];
        html = licenseContent ? `<div class="markdown-body license-text">${parseMarkdown(licenseContent)}</div>` : '<p class="modal-empty">No LICENSE file found.</p>';
        break;
      case 'files':
        html = renderFilesTab(mdFiles, releases, topics);
        break;
    }
    body.innerHTML = html;
    setupCodeCopy();
  }

  function renderFilesTab(mdFiles, releases, topics) {
    let html = '<div class="files-tab">';
    if (topics.length) {
      html += `<h4>Topics</h4><div class="topic-cloud">${topics.map(t => `<span class="topic">${escapeHtml(t)}</span>`).join('')}</div>`;
    }
    if (releases.length) {
      html += `<h4>Recent Releases</h4><ul class="release-list">`;
      releases.forEach(r => {
        html += `<li><a href="${r.html_url}" target="_blank" rel="noopener"><strong>${escapeHtml(r.tag_name)}</strong></a> ${r.name ? `— ${escapeHtml(r.name)}` : ''} <span class="release-date">${new Date(r.published_at).toLocaleDateString()}</span></li>`;
      });
      html += `</ul>`;
    }
    html += `<h4>Documentation Files</h4><ul class="doc-list">`;
    Object.entries(mdFiles).forEach(([name, content]) => {
      const lines = content.split('\n').length;
      const size = (content.length / 1024).toFixed(1);
      html += `<li><strong>${escapeHtml(name)}</strong> <span class="doc-meta">${lines} lines · ${size} KB</span></li>`;
    });
    html += `</ul></div>`;
    return html;
  }

  function setupModal() {
    const modal = getModal();
    const closeBtn = getModalClose();
    const tabs = getModalTabs();
    if (!modal || !closeBtn || !tabs) return;

    closeBtn.addEventListener('click', closeModal);
    modal.addEventListener('click', (e) => { if (e.target === modal) closeModal(); });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !modal.hidden) closeModal(); });

    tabs.addEventListener('click', (e) => {
      const tab = e.target.closest('.modal-tab');
      if (tab && !tab.style.display.includes('none')) switchTab(tab.dataset.tab);
    });

    // Handle hash on load
    window.addEventListener('popstate', (e) => {
      if (e.state?.repo && reposCache.length) {
        const repo = reposCache.find(r => r.name === e.state.repo);
        if (repo) openModal(repo);
        else closeModal();
      } else if (!e.state?.repo) {
        closeModal();
      }
    });

    // Initial hash
    if (location.hash) {
      const name = location.hash.slice(1);
      const check = setInterval(() => {
        if (reposCache.length) {
          const repo = reposCache.find(r => r.name === name);
          if (repo) openModal(repo);
          clearInterval(check);
        }
      }, 100);
    }
  }

  // --- UI Controls ---
  function setupUIControls() {
    const viewToggle = document.getElementById('viewToggle');
    const sortToggle = document.getElementById('sortToggle');
    const search = document.getElementById('projectSearch');
    const langFilter = document.getElementById('languageFilter');
    const clearCacheBtn = document.getElementById('clearCacheBtn');
    const refreshBtn = document.getElementById('refreshBtn');

    updateCacheStatus();

    if (clearCacheBtn) {
      clearCacheBtn.addEventListener('click', () => {
        const n = clearCache();
        reposCache = [];
        projectData = null;
        showToast(`Cache cleared (${n} entries); reloading…`, 'success');
        updateCacheStatus();
        if (document.getElementById('projectsGrid')) loadProjects();
        else if (document.getElementById('projectHero')) loadProjectPage();
      });
    }

    if (refreshBtn) {
      refreshBtn.addEventListener('click', async () => {
        showToast('Refreshing from GitHub…', 'info');
        clearCache();
        reposCache = [];
        await loadProjects();
        updateCacheStatus();
        showToast('Up to date', 'success');
      });
    }

    if (viewToggle) {
      viewToggle.addEventListener('click', () => {
        currentView = currentView === 'grid' ? 'list' : 'grid';
        viewToggle.querySelector('span').textContent = currentView === 'grid' ? 'Grid View' : 'List View';
        viewToggle.querySelector('svg').innerHTML = currentView === 'grid'
          ? '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>'
          : '<line x1="3" y1="12" x2="21" y2="12"/><line x1="3" y1="6" x2="21" y2="6"/><line x1="3" y1="18" x2="21" y2="18"/>';
        renderAll();
      });
    }

    if (sortToggle) {
      const sorts = ['stars', 'forks', 'updated', 'name', 'size'];
      sortToggle.addEventListener('click', () => {
        const idx = sorts.indexOf(currentSort);
        currentSort = sorts[(idx + 1) % sorts.length];
        sortToggle.querySelector('span').textContent = `Sort: ${currentSort.charAt(0).toUpperCase() + currentSort.slice(1)}`;
        renderAll();
      });
    }

    if (search) {
      let debounce;
      search.addEventListener('input', () => {
        clearTimeout(debounce);
        debounce = setTimeout(renderAll, 150);
      });
    }

    if (langFilter) {
      langFilter.addEventListener('change', renderAll);
    }
  }

  // --- Project Page Logic ---
  let projectRepo = null;
  let projectData = null;

  async function loadProjectPage() {
    const hero = document.getElementById('projectHero');
    const docs = document.getElementById('projectDocs');
    const sidebar = document.getElementById('projectSidebar');
    const loading = document.querySelector('.project-hero-loading');
    const error = document.getElementById('projectError');
    if (!hero) return; // Not on project page

    const name = location.hash.slice(1);
    if (!name) {
      showError('No project specified');
      return;
    }

    try {
      loading?.parentElement?.removeAttribute('hidden');
      hero.hidden = true; docs.hidden = true; sidebar.hidden = true; error.hidden = true;

      const [repo, mdFiles, releases, topics, languages] = await Promise.all([
        ghFetch(`/repos/${ORG}/${name}`),
        fetchAllMarkdown(ORG, name),
        fetchReleases(ORG, name),
        fetchTopics(ORG, name),
        fetchLanguages(ORG, name)
      ]);

      projectRepo = repo;
      projectData = { mdFiles, releases, topics, languages };

      renderProjectHero(repo, mdFiles, topics, languages);
      renderDocTabs(mdFiles, releases, topics);
      renderSidebar(repo, languages, releases, topics);

      loading?.parentElement?.setAttribute('hidden', '');
      hero.hidden = false; docs.hidden = false; sidebar.hidden = false;
      setupDocTabs();
      setupCodeCopy();
      setupRevealAnimations();
      updateCacheStatus();
    } catch (err) {
      loading?.parentElement?.setAttribute('hidden', '');
      showError(err.message);
    }
  }

  function showError(msg) {
    const error = document.getElementById('projectError');
    const title = document.getElementById('errorTitle');
    const msgEl = document.getElementById('errorMsg');
    const loading = document.querySelector('.project-hero-loading');
    loading?.parentElement?.setAttribute('hidden', '');
    title.textContent = 'Failed to Load';
    msgEl.textContent = msg;
    error.hidden = false;
  }

  function renderProjectHero(repo, mdFiles, topics, languages) {
    document.getElementById('breadcrumbName').textContent = repo.name;
    document.getElementById('project-title').textContent = repo.name;
    document.getElementById('projectDesc').textContent = repo.description || 'No description provided';
    document.getElementById('githubLink').href = repo.html_url;
    document.getElementById('cloneLink').href = repo.clone_url;
    document.getElementById('projectVisibility').textContent = repo.private ? 'Private' : 'Public';
    document.getElementById('projectVisibility').className = `project-visibility ${repo.private ? 'private' : 'public'}`;

    // Stats
    const stats = document.getElementById('projectStats');
    stats.innerHTML = `
      <span><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg> ${repo.stargazers_count.toLocaleString()}</span>
      <span><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 5v14M5 12h14"/></svg> ${repo.forks_count.toLocaleString()}</span>
      <span><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg> ${new Date(repo.updated_at).toLocaleDateString()}</span>
      <span><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg> ${repo.open_issues_count}</span>
    `;

    // Topics
    const topicsEl = document.getElementById('projectTopics');
    if (topics.length) {
      topicsEl.innerHTML = topics.map(t => `<span class="topic">${escapeHtml(t)}</span>`).join('');
    } else {
      topicsEl.innerHTML = '';
    }
  }

  function renderDocTabs(mdFiles, releases, topics) {
    const tabs = document.getElementById('docTabs');
    const panels = document.getElementById('docPanels');
    const tabMap = {
      readme: 'README.md',
      changelog: 'CHANGELOG.md',
      contributing: 'CONTRIBUTING.md',
      license: 'LICENSE.md',
      security: 'SECURITY.md',
      'code-of-conduct': 'CODE_OF_CONDUCT.md',
      files: null
    };

    // Show/hide tabs based on available files
    tabs.querySelectorAll('.doc-tab').forEach(btn => {
      const key = btn.dataset.tab;
      if (key === 'files') {
        btn.style.display = 'inline-flex';
      } else if (mdFiles[tabMap[key]]) {
        btn.style.display = 'inline-flex';
      } else {
        btn.style.display = 'none';
      }
    });

    // Render panels
    let panelsHtml = '';
    Object.entries(tabMap).forEach(([key, filename]) => {
      let content = '';
      if (key === 'files') {
        content = renderFilesPanel(mdFiles, releases, topics);
      } else if (filename && mdFiles[filename]) {
        if (key === 'changelog') {
          content = renderChangelog(parseChangelog(mdFiles[filename]));
        } else if (key === 'license') {
          content = `<div class="markdown-body license-text">${parseMarkdown(mdFiles[filename])}</div>`;
        } else {
          content = `<div class="markdown-body">${parseMarkdown(mdFiles[filename])}</div>`;
        }
      } else {
        content = `<div class="doc-empty"><svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/></svg><p>No ${key.charAt(0).toUpperCase() + key.slice(1)} file found.</p></div>`;
      }
      panelsHtml += `<div class="doc-panel" id="panel-${key}" role="tabpanel" ${key === 'readme' ? '' : 'hidden'}>${content}</div>`;
    });
    panels.innerHTML = panelsHtml;
  }

  function renderFilesPanel(mdFiles, releases, topics) {
    let html = '<div class="files-panel">';
    if (topics.length) {
      html += `<h3>Topics</h3><div class="topic-cloud">${topics.map(t => `<span class="topic">${escapeHtml(t)}</span>`).join('')}</div>`;
    }
    if (releases.length) {
      html += `<h3>Recent Releases</h3><ul class="release-list">`;
      releases.forEach(r => {
        html += `<li><a href="${r.html_url}" target="_blank" rel="noopener"><strong>${escapeHtml(r.tag_name)}</strong></a> ${r.name ? `— ${escapeHtml(r.name)}` : ''} <span class="release-date">${new Date(r.published_at).toLocaleDateString()}</span></li>`;
      });
      html += `</ul>`;
    }
    html += `<h3>Documentation Files</h3><ul class="doc-list">`;
    Object.entries(mdFiles).forEach(([name, content]) => {
      const lines = content.split('\n').length;
      const size = (content.length / 1024).toFixed(1);
      html += `<li><strong>${escapeHtml(name)}</strong> <span class="doc-meta">${lines} lines · ${size} KB</span></li>`;
    });
    html += `</ul></div>`;
    return html;
  }

  function renderSidebar(repo, languages, releases, topics) {
    const meta = document.getElementById('sidebarMeta');
    meta.innerHTML = `
      <dl>
        <dt>Description</dt><dd>${escapeHtml(repo.description || 'No description')}</dd>
        <dt>Created</dt><dd>${new Date(repo.created_at).toLocaleDateString()}</dd>
        <dt>Updated</dt><dd>${new Date(repo.updated_at).toLocaleDateString()}</dd>
        <dt>Size</dt><dd>${(repo.size / 1024).toFixed(1)} MB</dd>
        <dt>Default Branch</dt><dd>${repo.default_branch}</dd>
        <dt>License</dt><dd>${repo.license?.spdx_id || 'None detected'}</dd>
        <dt>Visibility</dt><dd>${repo.private ? 'Private' : 'Public'}</dd>
      </dl>
    `;

    const langs = document.getElementById('sidebarLanguages');
    const total = Object.values(languages).reduce((a,b) => a+b, 0);
    langs.innerHTML = Object.entries(languages)
      .sort((a,b) => b[1]-a[1])
      .map(([lang, bytes]) => `
        <div class="lang-bar">
          <span class="lang-name" style="--lang-color: ${langColor(lang)}">${lang}</span>
          <span class="lang-pct">${((bytes/total)*100).toFixed(1)}%</span>
          <div class="lang-progress"><div class="lang-fill" style="width: ${(bytes/total)*100}%; background: ${langColor(lang)}"></div></div>
        </div>
      `).join('');

    const releasesEl = document.getElementById('sidebarReleases');
    if (releases.length) {
      releasesEl.innerHTML = releases.slice(0, 5).map(r => `
        <li><a href="${r.html_url}" target="_blank" rel="noopener">${escapeHtml(r.tag_name)}</a> <span class="release-date">${new Date(r.published_at).toLocaleDateString()}</span></li>
      `).join('');
    } else {
      releasesEl.innerHTML = '<li class="sidebar-empty">No releases</li>';
    }

    document.getElementById('sidebarIssues').href = `${repo.html_url}/issues`;
    document.getElementById('sidebarPRs').href = `${repo.html_url}/pulls`;
    document.getElementById('sidebarWiki').href = `${repo.html_url}/wiki`;
  }

  function setupDocTabs() {
    const tabs = document.getElementById('docTabs');
    const panels = document.getElementById('docPanels');
    if (!tabs || !panels) return;

    tabs.addEventListener('click', (e) => {
      const tab = e.target.closest('.doc-tab');
      if (!tab || tab.style.display === 'none') return;

      tabs.querySelectorAll('.doc-tab').forEach(btn => {
        btn.setAttribute('aria-selected', btn === tab);
      });
      panels.querySelectorAll('.doc-panel').forEach(panel => {
        panel.hidden = panel.id !== `panel-${tab.dataset.tab}`;
      });
      setupCodeCopy();
    });
  }

  // --- Initialize ---
  function init() {
    initTheme();
    setupThemeToggle();
    setupSmoothScroll();
    setupRevealAnimations();
    setupCodeCopy();
    setupModal();
    setupUIControls();

    if (document.getElementById('projectsGrid')) {
      loadProjects();
    }
    if (document.getElementById('projectHero')) {
      loadProjectPage();
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();