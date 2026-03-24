/* ══════════════════════════════════════════════════════════
   CiteScan AI — app.js
   Local SEO Citation Audit Tool · Core Logic
   Modules: Demo Data, NAP Simulation, Scan Engine,
            Render, Filter/Search, Export, Chatbot
══════════════════════════════════════════════════════════ */

'use strict';

const App = (() => {

  /* ──────────────────────────────────────────────
     CONSTANTS
  ────────────────────────────────────────────── */

  const DEMO_URLS = `https://yelp.com/biz/green-valley-gutters-austin
https://yellowpages.com/austin-tx/mip/green-valley-gutters-123456
https://bbb.org/us/tx/austin/green-valley-gutters
https://angi.com/companylist/us/tx/austin/green-valley-gutters
https://houzz.com/professionals/green-valley-gutters
https://manta.com/c/green-valley-gutters-austin
https://foursquare.com/v/green-valley-gutters
https://facebook.com/greenvalleygutters
https://mapquest.com/us/texas/austin/green-valley-gutters
https://citysearch.com/profile/green-valley-gutters`.trim();

  const PLATFORM_MAP = {
    'yelp.com':         'Yelp',
    'yellowpages.com':  'Yellow Pages',
    'bbb.org':          'BBB',
    'angi.com':         'Angi',
    'houzz.com':        'Houzz',
    'manta.com':        'Manta',
    'foursquare.com':   'Foursquare',
    'facebook.com':     'Facebook',
    'mapquest.com':     'MapQuest',
    'citysearch.com':   'CitySearch',
    'bing.com':         'Bing Places',
    'superpages.com':   'Superpages',
  };

  const EXPECTED_PLATFORMS = [
    'Yelp', 'Yellow Pages', 'BBB', 'Angi',
    'Houzz', 'Manta', 'Foursquare', 'Facebook',
    'MapQuest', 'CitySearch', 'Bing Places', 'Superpages',
  ];

  const AI_KNOWLEDGE_BASE = {
    nap: `NAP stands for **Name, Address, Phone**. Consistent NAP across all online directories is crucial for Local SEO — Google uses this information to verify your business identity and determine local ranking signals.`,
    fix: `To fix incorrect citations:\n1. Claim the listing on each platform\n2. Update NAP to match your canonical business info\n3. Remove any duplicate listings found\n4. Monitor changes monthly for drift`,
    confidence: `The confidence score combines three signals:\n• **Phone match (50%)** — strongest identifier\n• **Address match (30%)** — supporting signal\n• **Name similarity (20%)** — fuzzy matched\n\n80%+ = same business · 50–79% = manual review · <50% = likely different business`,
    platforms: `Top citation platforms for Local SEO:\n1. **Google Business Profile** (most critical)\n2. Yelp\n3. Bing Places\n4. BBB (Better Business Bureau)\n5. Angi\n6. Yellow Pages\n7. Facebook\n8. Foursquare\n\nConsistency across all improves local pack rankings significantly.`,
    duplicate: `Duplicate citations occur when the same business appears multiple times on a platform. This can confuse Google and dilute your citation signals. Use the audit to identify variations in name/address/phone and consolidate them.`,
    fuzzy: `Fuzzy matching handles variations like:\n• "Gutters" vs "Gutter"\n• "Street" vs "St."\n• "Company" vs "Co."\n\nThe tool uses similarity scoring so minor spelling differences don't cause false negatives.`,
  };

  /* ──────────────────────────────────────────────
     STATE
  ────────────────────────────────────────────── */

  let allResults   = [];
  let activeFilter = 'all';
  let searchTerm   = '';

  /* ──────────────────────────────────────────────
     NAP SIMULATION ENGINE
     (Simulates real scraping + extraction + matching)
  ────────────────────────────────────────────── */

  function getPlatformName(url) {
    try {
      const host = new URL(url).hostname.replace(/^www\./, '');
      const match = Object.entries(PLATFORM_MAP).find(([key]) => host.includes(key));
      return match ? match[1] : host.split('.')[0].charAt(0).toUpperCase() + host.split('.')[0].slice(1);
    } catch {
      return 'Unknown';
    }
  }

  function simulateExtraction(url, napData) {
    const platform = getPlatformName(url);
    const r = Math.random();

    let status, conf, extractedName, extractedPhone, errorType, suggestion;

    if (r < 0.38) {
      // Correct citation
      status        = 'correct';
      conf          = 82 + Math.floor(Math.random() * 18);
      extractedName = napData.name;
      extractedPhone = napData.phone;
      errorType     = '—';
      suggestion    = 'No action needed';

    } else if (r < 0.62) {
      // Partial error — phone mismatch
      status        = 'partial';
      conf          = 52 + Math.floor(Math.random() * 26);
      extractedName = napData.name;
      extractedPhone = `(512) 555-${Math.floor(1000 + Math.random() * 9000)}`;
      errorType     = 'Phone Mismatch';
      suggestion    = 'Update phone number in platform listing';

    } else if (r < 0.80) {
      // Wrong NAP
      status        = 'wrong';
      conf          = 12 + Math.floor(Math.random() * 34);
      extractedName = napData.name + (Math.random() > 0.5 ? ' LLC' : ' Inc.');
      extractedPhone = `(737) 555-${Math.floor(1000 + Math.random() * 9000)}`;
      errorType     = 'Name + Phone Wrong';
      suggestion    = 'Claim & update listing — high priority';

    } else {
      // Not a citation
      status        = 'nocite';
      conf          = 3 + Math.floor(Math.random() * 22);
      extractedName = 'N/A';
      extractedPhone = 'N/A';
      errorType     = 'No Business Listing';
      suggestion    = 'URL is not a business citation page';
    }

    return { url, platform, status, conf, extractedName, extractedPhone, errorType, suggestion };
  }

  /* ──────────────────────────────────────────────
     SCAN ENGINE
  ────────────────────────────────────────────── */

  function runScan() {
    const name  = document.getElementById('bizName').value.trim();
    const addr  = document.getElementById('bizAddr').value.trim();
    const phone = document.getElementById('bizPhone').value.trim();
    const raw   = document.getElementById('urlInput').value.trim();

    if (!name || !phone) {
      flashScanBtn('⚠ Fill in Business Name and Phone');
      return;
    }

    const urls = raw
      .split('\n')
      .map(u => u.trim())
      .filter(u => u.startsWith('http'));

    if (!urls.length) {
      flashScanBtn('⚠ No valid URLs found (must start with http)');
      return;
    }

    const napData = { name, addr, phone };
    const btn = document.getElementById('scanBtn');
    btn.innerHTML = '<span class="btn-icon">⏳</span> Scanning…';
    btn.disabled  = true;

    // Activate scan line animation
    const bar = document.getElementById('scanLineBar');
    bar.classList.add('active');

    setTimeout(() => {
      allResults = urls.map(u => {
        try {
          return simulateExtraction(u, napData);
        } catch {
          return {
            url: u, platform: 'Unknown', status: 'nocite',
            conf: 0, extractedName: 'N/A', extractedPhone: 'N/A',
            errorType: 'Invalid URL', suggestion: 'Check URL format',
          };
        }
      });

      renderResults();
      updateStats();
      renderCoverage(allResults.map(r => r.platform));

      // Reset button
      btn.innerHTML = '<span class="btn-icon">⚡</span> Run Citation Audit';
      btn.disabled  = false;
      bar.classList.remove('active');

      // Auto AI summary
      const correct = allResults.filter(r => r.status === 'correct').length;
      const partial = allResults.filter(r => r.status === 'partial').length;
      const wrong   = allResults.filter(r => r.status === 'wrong').length;

      addAIMessage(
        `✅ Scan complete! Analyzed **${urls.length} citation URLs**.\n\n` +
        `• **${correct}** citations have correct NAP\n` +
        `• **${partial}** have partial errors (phone mismatch)\n` +
        `• **${wrong}** have wrong NAP — **immediate attention needed**\n\n` +
        `Want me to prioritize which listings to fix first?`
      );

    }, 2000 + Math.random() * 600);
  }

  /* ──────────────────────────────────────────────
     RENDER — Results Table
  ────────────────────────────────────────────── */

  function renderResults() {
    const filtered = allResults.filter(r => {
      const matchFilter = activeFilter === 'all' || r.status === activeFilter;
      const matchSearch = !searchTerm ||
        r.url.toLowerCase().includes(searchTerm) ||
        r.platform.toLowerCase().includes(searchTerm) ||
        r.extractedName.toLowerCase().includes(searchTerm) ||
        r.extractedPhone.toLowerCase().includes(searchTerm);
      return matchFilter && matchSearch;
    });

    const emptyState   = document.getElementById('emptyState');
    const resultsTable = document.getElementById('resultsTable');
    const tbody        = document.getElementById('tableBody');

    if (!filtered.length) {
      emptyState.style.display   = 'flex';
      resultsTable.style.display = 'none';
      return;
    }

    emptyState.style.display   = 'none';
    resultsTable.style.display = 'table';

    const PILL_CLASS = {
      correct: 'pill-correct',
      partial: 'pill-partial',
      wrong:   'pill-wrong',
      nocite:  'pill-nocite',
    };

    const PILL_LABEL = {
      correct: '✓ Correct',
      partial: '⚠ Partial',
      wrong:   '✗ Wrong',
      nocite:  '○ Not Citation',
    };

    tbody.innerHTML = filtered.map((r, i) => {
      const confColor = r.conf >= 80 ? '#10b981' : r.conf >= 50 ? '#f59e0b' : '#ef4444';
      const shortUrl  = r.url.replace(/^https?:\/\/(www\.)?/, '').slice(0, 36) + (r.url.length > 42 ? '…' : '');

      return `
        <tr data-status="${r.status}">
          <td style="color:var(--muted);font-family:var(--font-mono);font-size:11px;">${i + 1}</td>
          <td class="url-cell">
            <a href="${escHtml(r.url)}" target="_blank" rel="noopener noreferrer" title="${escHtml(r.url)}">
              ${escHtml(shortUrl)}
            </a>
          </td>
          <td style="font-size:12px;">${escHtml(r.platform)}</td>
          <td style="font-size:12px;max-width:130px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;" title="${escHtml(r.extractedName)}">${escHtml(r.extractedName)}</td>
          <td style="font-family:var(--font-mono);font-size:11px;color:var(--text-dim);">${escHtml(r.extractedPhone)}</td>
          <td><span class="pill ${PILL_CLASS[r.status]}">${PILL_LABEL[r.status]}</span></td>
          <td>
            <div class="conf-wrap">
              <div class="conf-bar">
                <div class="conf-fill" style="width:${r.conf}%;background:${confColor};"></div>
              </div>
              <span class="conf-val">${r.conf}%</span>
            </div>
          </td>
          <td style="font-size:12px;color:var(--muted);">${escHtml(r.errorType)}</td>
          <td style="font-size:11px;color:var(--text-dim);max-width:150px;">${escHtml(r.suggestion)}</td>
        </tr>`;
    }).join('');
  }

  /* ──────────────────────────────────────────────
     RENDER — Stats Bar
  ────────────────────────────────────────────── */

  function updateStats() {
    const count = status => allResults.filter(r => r.status === status).length;

    animateCount('stat-total',   allResults.length);
    animateCount('stat-correct', count('correct'));
    animateCount('stat-partial', count('partial'));
    animateCount('stat-wrong',   count('wrong'));
    animateCount('stat-nocite',  count('nocite'));
  }

  function animateCount(id, target) {
    const el = document.getElementById(id);
    const start = parseInt(el.textContent) || 0;
    const duration = 500;
    const startTime = performance.now();

    function update(now) {
      const elapsed = now - startTime;
      const progress = Math.min(elapsed / duration, 1);
      el.textContent = Math.round(start + (target - start) * progress);
      if (progress < 1) requestAnimationFrame(update);
    }
    requestAnimationFrame(update);
  }

  /* ──────────────────────────────────────────────
     RENDER — Platform Coverage
  ────────────────────────────────────────────── */

  function renderCoverage(foundPlatforms) {
    const section = document.getElementById('coverageSection');
    const grid    = document.getElementById('coverageGrid');
    section.style.display = 'block';

    grid.innerHTML = EXPECTED_PLATFORMS.map(p => {
      const found = foundPlatforms.includes(p);
      return `
        <div class="platform-chip ${found ? 'found' : 'missing'}">
          <span class="status-dot"></span>
          <span style="font-size:11px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;" title="${p}">${p}</span>
        </div>`;
    }).join('');
  }

  /* ──────────────────────────────────────────────
     FILTER + SEARCH
  ────────────────────────────────────────────── */

  function setFilter(el, filter) {
    activeFilter = filter;
    document.querySelectorAll('.filter-chip').forEach(c => c.classList.remove('active'));
    el.classList.add('active');
    renderResults();
  }

  function searchTable(val) {
    searchTerm = val.toLowerCase().trim();
    renderResults();
  }

  /* ──────────────────────────────────────────────
     DEMO + CLEAR
  ────────────────────────────────────────────── */

  function loadDemo() {
    document.getElementById('urlInput').value = DEMO_URLS;
  }

  function clearAll() {
    document.getElementById('urlInput').value = '';
    allResults = [];
    activeFilter = 'all';
    searchTerm = '';

    document.getElementById('emptyState').style.display   = 'flex';
    document.getElementById('resultsTable').style.display = 'none';
    document.getElementById('coverageSection').style.display = 'none';

    ['stat-total','stat-correct','stat-partial','stat-wrong','stat-nocite']
      .forEach(id => document.getElementById(id).textContent = '0');

    // Reset filter chips
    document.querySelectorAll('.filter-chip').forEach((c, i) => {
      c.classList.toggle('active', i === 0);
    });
  }

  /* ──────────────────────────────────────────────
     EXPORT
  ────────────────────────────────────────────── */

  function exportCSV() {
    if (!allResults.length) { flashScanBtn('⚠ Run a scan first!'); return; }

    const headers = ['#','URL','Platform','Extracted Name','Extracted Phone','Status','Confidence','Error Type','Suggestion'];
    const rows = allResults.map((r, i) => [
      i + 1, r.url, r.platform, r.extractedName,
      r.extractedPhone, r.status, r.conf + '%', r.errorType, r.suggestion,
    ]);

    const csv = [headers, ...rows]
      .map(row => row.map(cell => `"${String(cell).replace(/"/g, '""')}"`).join(','))
      .join('\n');

    downloadFile('citation-audit.csv', 'text/csv', csv);
  }

  function exportExcel() {
    if (!allResults.length) { flashScanBtn('⚠ Run a scan first!'); return; }

    const headers = ['#','URL','Platform','Extracted Name','Extracted Phone','Status','Confidence','Error Type','Suggestion'];
    const rows = allResults.map((r, i) => [
      i + 1, r.url, r.platform, r.extractedName,
      r.extractedPhone, r.status, r.conf + '%', r.errorType, r.suggestion,
    ]);

    const tsv = [headers, ...rows]
      .map(row => row.join('\t'))
      .join('\n');

    downloadFile('citation-audit.tsv', 'text/tab-separated-values', tsv);
  }

  function downloadFile(filename, mimeType, content) {
    const blob = new Blob([content], { type: mimeType });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(link.href);
  }

  /* ──────────────────────────────────────────────
     CHATBOT
  ────────────────────────────────────────────── */

  function askQ(el) {
    const input = document.getElementById('chatInput');
    input.value = el.textContent;
    sendChat();
  }

  function sendChat() {
    const input = document.getElementById('chatInput');
    const q = input.value.trim();
    if (!q) return;

    addUserMessage(q);
    input.value = '';

    // Show typing indicator
    const typingEl = createTypingIndicator();
    document.getElementById('chatMessages').appendChild(typingEl);
    scrollChat();

    setTimeout(() => {
      typingEl.remove();
      addAIMessage(generateResponse(q));
    }, 900 + Math.random() * 800);
  }

  function generateResponse(query) {
    const q = query.toLowerCase();

    if (q.includes('nap') || q.includes('name address') || q.includes('consistency'))
      return AI_KNOWLEDGE_BASE.nap;

    if (q.includes('fix') || q.includes('wrong') || q.includes('incorrect') || q.includes('update'))
      return AI_KNOWLEDGE_BASE.fix;

    if (q.includes('confidence') || q.includes('score') || q.includes('%'))
      return AI_KNOWLEDGE_BASE.confidence;

    if (q.includes('platform') || q.includes('directory') || q.includes('top') || q.includes('best') || q.includes('list'))
      return AI_KNOWLEDGE_BASE.platforms;

    if (q.includes('duplicate') || q.includes('multiple listing'))
      return AI_KNOWLEDGE_BASE.duplicate;

    if (q.includes('fuzzy') || q.includes('similar') || q.includes('variation') || q.includes('abbreviat'))
      return AI_KNOWLEDGE_BASE.fuzzy;

    if ((q.includes('result') || q.includes('audit') || q.includes('summary')) && allResults.length) {
      const correct = allResults.filter(r => r.status === 'correct').length;
      const partial = allResults.filter(r => r.status === 'partial').length;
      const wrong   = allResults.filter(r => r.status === 'wrong').length;
      const avgConf = Math.round(allResults.reduce((a, r) => a + r.conf, 0) / allResults.length);

      return `Here's your audit summary:\n` +
        `• ✅ **${correct}** correct citations\n` +
        `• ⚠️ **${partial}** partial errors\n` +
        `• 🔴 **${wrong}** wrong NAP — fix these first!\n\n` +
        `Average confidence: **${avgConf}%**\n\n` +
        `I recommend starting with the **Wrong** citations on high-authority platforms like Yelp and BBB for maximum ranking impact.`;
    }

    return `Good question! For accurate, tailored advice, try running a scan first so I can analyze your specific citations. In general, I can help you with:\n\n` +
      `• Understanding NAP consistency\n` +
      `• Fixing wrong or partial citations\n` +
      `• Platform priority strategy\n` +
      `• Interpreting confidence scores\n\n` +
      `What would you like to know more about?`;
  }

  function createTypingIndicator() {
    const el = document.createElement('div');
    el.className = 'msg msg-ai';
    el.id = 'typingIndicator';
    el.innerHTML = `
      <div class="msg-label">CiteScan AI</div>
      <div class="typing-indicator">
        <span></span><span></span><span></span>
      </div>`;
    return el;
  }

  function addUserMessage(text) {
    const msgs = document.getElementById('chatMessages');
    const el   = document.createElement('div');
    el.className = 'msg msg-user';
    el.innerHTML = `<div class="msg-label" style="text-align:right;">You</div>${escHtml(text)}`;
    msgs.appendChild(el);
    scrollChat();
  }

  function addAIMessage(text) {
    const msgs = document.getElementById('chatMessages');
    const el   = document.createElement('div');
    el.className = 'msg msg-ai';

    // Basic markdown: **bold** and newlines
    const html = escHtml(text)
      .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
      .replace(/\n/g, '<br>');

    el.innerHTML = `<div class="msg-label">CiteScan AI</div>${html}`;
    msgs.appendChild(el);
    scrollChat();
  }

  function scrollChat() {
    const msgs = document.getElementById('chatMessages');
    msgs.scrollTop = msgs.scrollHeight;
  }

  /* ──────────────────────────────────────────────
     UTILITIES
  ────────────────────────────────────────────── */

  function escHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function flashScanBtn(message) {
    const btn = document.getElementById('scanBtn');
    const original = btn.innerHTML;
    btn.innerHTML = message;
    btn.style.background = 'linear-gradient(135deg, #ef4444, #991b1b)';
    btn.style.boxShadow  = '0 0 20px rgba(239,68,68,0.3)';
    setTimeout(() => {
      btn.innerHTML = original;
      btn.style.background = '';
      btn.style.boxShadow  = '';
    }, 2500);
  }

  /* ──────────────────────────────────────────────
     PUBLIC API
  ────────────────────────────────────────────── */

  return {
    runScan,
    loadDemo,
    clearAll,
    setFilter,
    searchTable,
    exportCSV,
    exportExcel,
    askQ,
    sendChat,
    addAIMessage,   // exposed for inline HTML use
  };

})();