// Echoscribe PRO - Main App Controller & Router
(function () {
  var $ = function (id) { return document.getElementById(id); };
  var activeSessionId = null;

  // Tabs routing
  var tabButtons = document.querySelectorAll('.tab-item');
  var views = document.querySelectorAll('.view');

  function switchTab(targetTab) {
    tabButtons.forEach(function (btn) {
      if (btn.getAttribute('data-target') === targetTab) {
        btn.classList.add('active');
      } else {
        btn.classList.remove('active');
      }
    });

    views.forEach(function (view) {
      if (view.getAttribute('data-tab') === targetTab) {
        view.classList.add('active');
      } else {
        view.classList.remove('active');
      }
    });

    if (targetTab === 'sessions') {
      renderSessionsList();
    }
  }

  tabButtons.forEach(function (btn) {
    btn.addEventListener('click', function () {
      switchTab(btn.getAttribute('data-target'));
    });
  });

  // Theme toggle
  $('btn-theme').addEventListener('click', function () {
    var isDark = document.body.classList.toggle('dark-theme');
    EchoscribeSettings.setVal('theme', isDark ? 'dark' : 'light');
  });

  if (EchoscribeSettings.getVal('theme') === 'dark' || (EchoscribeSettings.getVal('theme') === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches)) {
    document.body.classList.add('dark-theme');
  }

  // --- RECORD VIEW LOGIC ---
  var recBtn = $('rec');
  var transcriptContainer = $('transcript-container');
  var timerEl = $('timer');
  var wordCountEl = $('word-count');
  var errEl = $('err');
  var toastEl = $('toast');

  function showError(msg) {
    errEl.textContent = msg;
    errEl.style.display = 'block';
    setTimeout(function () { errEl.style.display = 'none'; }, 4000);
  }

  function showToast(msg) {
    toastEl.textContent = msg;
    toastEl.style.display = 'block';
    setTimeout(function () { toastEl.style.display = 'none'; }, 2500);
  }

  function formatTimer(secs) {
    var h = Math.floor(secs / 3600);
    var m = Math.floor((secs % 3600) / 60);
    var s = secs % 60;
    return (h < 10 ? '0' + h : h) + ':' + (m < 10 ? '0' + m : m) + ':' + (s < 10 ? '0' + s : s);
  }

  function renderTranscript(segments, partial) {
    if (segments.length === 0 && !partial) {
      transcriptContainer.innerHTML = '<div class="placeholder-text">Tap Start below to begin live speech recognition...</div>';
      wordCountEl.textContent = '0 words';
      return;
    }

    var html = '';
    var totalWords = 0;

    segments.forEach(function (seg) {
      var words = seg.text.split(/\s+/).filter(Boolean).length;
      totalWords += words;
      var chipClass = seg.speaker === 'Speaker 1' ? 'speaker-chip-1' : 'speaker-chip-2';
      html += '<div class="transcript-segment"><span class="speaker-chip ' + chipClass + '">' + seg.speaker + '</span> <span class="seg-text">' + seg.text + '</span></div>';
    });

    if (partial) {
      html += '<div class="transcript-segment partial"><span class="speaker-chip speaker-chip-1">Live...</span> <span class="seg-text muted-text">' + partial + '</span></div>';
    }

    transcriptContainer.innerHTML = html;
    wordCountEl.textContent = totalWords + ' words';
    transcriptContainer.scrollTop = transcriptContainer.scrollHeight;
  }

  EchoscribeSpeech.setListener('onSegment', function (segs) {
    renderTranscript(segs, '');
  });

  EchoscribeSpeech.setListener('onPartial', function (partial) {
    renderTranscript(EchoscribeSpeech.getSegments(), partial);
  });

  EchoscribeSpeech.setListener('onTimer', function (secs) {
    timerEl.textContent = formatTimer(secs);
  });

  EchoscribeSpeech.setListener('onStateChange', function (isListening) {
    if (isListening) {
      recBtn.textContent = 'Stop Recording';
      recBtn.classList.add('live');
      $('waveform').classList.add('active');
    } else {
      recBtn.textContent = 'Start Recording';
      recBtn.classList.remove('live');
      $('waveform').classList.remove('active');
    }
  });

  recBtn.addEventListener('click', async function () {
    try {
      if (EchoscribeSpeech.isListening()) {
        await EchoscribeSpeech.stop();
        if (EchoscribeSettings.getVal('autosave')) {
          saveCurrentSession();
        }
      } else {
        await EchoscribeSpeech.start();
      }
    } catch (e) {
      showError(e.message || String(e));
    }
  });

  $('clear').addEventListener('click', function () {
    if (EchoscribeSpeech.isListening()) return;
    EchoscribeSpeech.clear();
    renderTranscript([], '');
    activeSessionId = null;
    showToast('Cleared');
  });

  $('copy').addEventListener('click', function () {
    var segs = EchoscribeSpeech.getSegments();
    var text = segs.map(function (s) { return '[' + s.speaker + '] ' + s.text; }).join('\n');
    if (!text) {
      showError('Nothing to copy');
      return;
    }
    navigator.clipboard.writeText(text);
    showToast('Copied to clipboard');
  });

  $('share').addEventListener('click', function () {
    var segs = EchoscribeSpeech.getSegments();
    var text = segs.map(function (s) { return '[' + s.speaker + '] ' + s.text; }).join('\n');
    if (!text) {
      showError('Nothing to share');
      return;
    }
    EchoscribeExport.shareOrDownload('Transcript', text, 'txt');
  });

  function saveCurrentSession() {
    var segs = EchoscribeSpeech.getSegments();
    if (segs.length === 0) return;
    var session = {
      id: activeSessionId,
      language: $('lang').value,
      transcript: segs,
      duration: EchoscribeSpeech.getDuration(),
      word_count: segs.reduce(function (acc, s) { return acc + s.text.split(/\s+/).filter(Boolean).length; }, 0)
    };
    var saved = EchoscribeDB.save(session);
    activeSessionId = saved.id;
    showToast('Session saved!');
  }

  $('save-session').addEventListener('click', function () {
    saveCurrentSession();
    switchTab('sessions');
  });

  // --- SESSIONS VIEW LOGIC ---
  function renderSessionsList(filter) {
    var listEl = $('sessions-list');
    var sessions = EchoscribeDB.getAll();
    if (filter) {
      filter = filter.toLowerCase();
      sessions = sessions.filter(function (s) {
        return s.title.toLowerCase().indexOf(filter) >= 0;
      });
    }

    if (sessions.length === 0) {
      listEl.innerHTML = '<div class="empty-sessions">No saved sessions found.</div>';
      return;
    }

    var html = '';
    sessions.forEach(function (s) {
      var dateStr = new Date(s.created_at).toLocaleString();
      var durationMins = Math.floor((s.duration || 0) / 60);
      html += '<div class="session-card" data-id="' + s.id + '">' +
        '<div class="session-info">' +
          '<h3>' + escapeHtml(s.title) + '</h3>' +
          '<p class="muted">' + dateStr + ' • ' + (durationMins > 0 ? durationMins + 'm' : '<1m') + ' • ' + (s.word_count || 0) + ' words</p>' +
        '</div>' +
        '<div class="session-actions">' +
          '<button class="btn-icon btn-load-session" data-id="' + s.id + '" title="Open in AI & Viewer">👁️</button>' +
          '<button class="btn-icon btn-export-session" data-id="' + s.id + '" title="Export PDF">📥</button>' +
          '<button class="btn-icon btn-delete-session" data-id="' + s.id + '" title="Delete">🗑️</button>' +
        '</div>' +
      '</div>';
    });
    listEl.innerHTML = html;

    // Bind card buttons
    listEl.querySelectorAll('.btn-load-session').forEach(function (btn) {
      btn.addEventListener('click', function (e) {
        e.stopPropagation();
        var id = btn.getAttribute('data-id');
        loadSessionIntoAI(id);
      });
    });

    listEl.querySelectorAll('.btn-export-session').forEach(function (btn) {
      btn.addEventListener('click', function (e) {
        e.stopPropagation();
        var id = btn.getAttribute('data-id');
        exportSessionPDF(id);
      });
    });

    listEl.querySelectorAll('.btn-delete-session').forEach(function (btn) {
      btn.addEventListener('click', function (e) {
        e.stopPropagation();
        var id = btn.getAttribute('data-id');
        if (confirm('Delete this session?')) {
          EchoscribeDB.delete(id);
          renderSessionsList($('session-search').value);
        }
      });
    });
  }

  $('session-search').addEventListener('input', function (e) {
    renderSessionsList(e.target.value);
  });

  function loadSessionIntoAI(id) {
    var session = EchoscribeDB.getById(id);
    if (!session) return;
    activeSessionId = session.id;
    $('ai-active-title').textContent = 'Active Session: ' + session.title;
    switchTab('ai');
    showToast('Loaded into AI Tools');
  }

  function exportSessionPDF(id) {
    try {
      var session = EchoscribeDB.getById(id);
      if (!session) return;
      var pdfDataUri = EchoscribeExport.toPDF(session);
      var a = document.createElement('a');
      a.href = pdfDataUri;
      a.download = session.title.replace(/[^a-z0-9]/gi, '_').toLowerCase() + '.pdf';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      showToast('PDF downloaded successfully');
    } catch (e) {
      showError(e.message || 'PDF export failed');
    }
  }

  // --- AI TOOLS VIEW LOGIC ---
  var aiOutput = $('ai-output-area');

  function setAiLoading(loading) {
    aiOutput.innerHTML = loading ? '<div class="ai-loading">🤖 Gemini AI is thinking...</div>' : '';
  }

  function getActiveTranscriptText() {
    if (!activeSessionId) {
      // Use live session if available
      var segs = EchoscribeSpeech.getSegments();
      if (segs.length > 0) {
        return segs.map(function (s) { return '[' + s.speaker + '] ' + s.text; }).join('\n');
      }
      throw new Error('Please record or select a saved session first.');
    }
    var session = EchoscribeDB.getById(activeSessionId);
    if (!session || !session.transcript) throw new Error('Session not found.');
    return session.transcript.map(function (s) { return '[' + s.speaker + '] ' + s.text; }).join('\n');
  }

  $('ai-btn-summary').addEventListener('click', async function () {
    try {
      setAiLoading(true);
      var text = getActiveTranscriptText();
      var res = await EchoscribeAI.summarize(text);
      aiOutput.innerHTML = '<h3>Smart Summary</h3><div class="ai-markdown">' + escapeHtml(res).replace(/\n/g, '<br>') + '</div>';
    } catch (e) {
      aiOutput.innerHTML = '<div class="error-text">' + escapeHtml(e.message) + '</div>';
    }
  });

  $('ai-btn-action-items').addEventListener('click', async function () {
    try {
      setAiLoading(true);
      var text = getActiveTranscriptText();
      var res = await EchoscribeAI.extractActionItems(text);
      aiOutput.innerHTML = '<h3>Action Items</h3><div class="ai-markdown">' + escapeHtml(res).replace(/\n/g, '<br>') + '</div>';
    } catch (e) {
      aiOutput.innerHTML = '<div class="error-text">' + escapeHtml(e.message) + '</div>';
    }
  });

  $('ai-btn-topics').addEventListener('click', async function () {
    try {
      setAiLoading(true);
      var text = getActiveTranscriptText();
      var res = await EchoscribeAI.extractTopics(text);
      aiOutput.innerHTML = '<h3>Key Topics</h3><div class="ai-markdown">' + escapeHtml(res).replace(/\n/g, '<br>') + '</div>';
    } catch (e) {
      aiOutput.innerHTML = '<div class="error-text">' + escapeHtml(e.message) + '</div>';
    }
  });

  $('ai-btn-translate').addEventListener('click', async function () {
    try {
      var lang = prompt('Enter target language (e.g., Spanish, Tamil, French, Hindi):', 'English');
      if (!lang) return;
      setAiLoading(true);
      var text = getActiveTranscriptText();
      var res = await EchoscribeAI.translate(text, lang);
      aiOutput.innerHTML = '<h3>Translation (' + escapeHtml(lang) + ')</h3><div class="ai-markdown">' + escapeHtml(res).replace(/\n/g, '<br>') + '</div>';
    } catch (e) {
      aiOutput.innerHTML = '<div class="error-text">' + escapeHtml(e.message) + '</div>';
    }
  });

  $('qa-submit').addEventListener('click', async function () {
    var q = $('qa-input').value.trim();
    if (!q) return;
    try {
      setAiLoading(true);
      var text = getActiveTranscriptText();
      var res = await EchoscribeAI.askQuestion(text, q);
      aiOutput.innerHTML = '<h3>Q&A Result</h3><p><strong>Q:</strong> ' + escapeHtml(q) + '</p><div class="ai-markdown">' + escapeHtml(res).replace(/\n/g, '<br>') + '</div>';
    } catch (e) {
      aiOutput.innerHTML = '<div class="error-text">' + escapeHtml(e.message) + '</div>';
    }
  });

  // --- SETTINGS VIEW LOGIC ---
  $('settings-apikey').value = EchoscribeAI.getKey();
  $('save-apikey').addEventListener('click', function () {
    EchoscribeAI.setKey($('settings-apikey').value);
    showToast('API Key saved');
  });

  $('setting-autosave').checked = EchoscribeSettings.getVal('autosave');
  $('setting-autosave').addEventListener('change', function (e) {
    EchoscribeSettings.setVal('autosave', e.target.checked);
  });

  $('setting-diarization').checked = EchoscribeSettings.getVal('diarization');
  $('setting-diarization').addEventListener('change', function (e) {
    EchoscribeSettings.setVal('diarization', e.target.checked);
  });

  $('btn-clear-all').addEventListener('click', function () {
    if (confirm('Are you sure you want to delete ALL saved sessions?')) {
      EchoscribeDB.clearAll();
      showToast('All sessions cleared');
      renderSessionsList();
    }
  });

  function escapeHtml(str) {
    return String(str || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  // Initial load
  renderSessionsList();
})();
