// MachanTalk AI V2 - Main Controller integrating Two-Way Interpreter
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

  // --- INTERPRETER TAB LOGIC (MACHANTALK V2) ---
  var interpreterRecBtn = $('interpreter-rec');
  var interpreterContainer = $('interpreter-transcript-container');
  var sourceLangSelect = $('source-lang');
  var targetLangSelect = $('target-lang');
  var interpreterSegments = [];
  var isInterpreterActive = false;

  function renderInterpreterTranscript() {
    if (interpreterSegments.length === 0) {
      interpreterContainer.innerHTML = '<div class="placeholder-text">Tap Start Speaking below. MachanTalk will recognize speech, translate, and speak out loud!</div>';
      return;
    }

    var html = '';
    interpreterSegments.forEach(function (seg) {
      html += '<div class="interpreter-card">' +
        '<div class="original-text"><span class="lang-tag">' + seg.sourceLang + '</span> ' + escapeHtml(seg.original) + '</div>' +
        '<div class="translated-text"><span class="lang-tag lang-tag-target">' + seg.targetLang + '</span> ' + escapeHtml(seg.translation) + '</div>' +
      '</div>';
    });
    interpreterContainer.innerHTML = html;
    interpreterContainer.scrollTop = interpreterContainer.scrollHeight;
  }

  interpreterRecBtn.addEventListener('click', async function () {
    if (isInterpreterActive) {
      isInterpreterActive = false;
      interpreterRecBtn.textContent = 'Start Speaking';
      interpreterRecBtn.classList.remove('live');
      try { await EchoscribeSpeech.stop(); } catch (e) {}
      return;
    }

    // Start interpreter
    isInterpreterActive = true;
    interpreterRecBtn.textContent = 'Listening... (Tap to Stop)';
    interpreterRecBtn.classList.add('live');
    EchoscribeSpeech.setListener('onSegment', async function (segs) {
      if (!isInterpreterActive) return;
      if (segs.length > 0) {
        var latest = segs[segs.length - 1];
        // Prevent duplicate segments
        if (interpreterSegments.length > 0 && interpreterSegments[interpreterSegments.length - 1].original === latest.text) {
          return;
        }

        // Prevent TTS audio loopback if speaking
        if (window.MachanTalkInterpreter.isSpeaking()) return;

        var src = sourceLangSelect.value;
        var tgt = targetLangSelect.value;

        try {
          var translated = await window.MachanTalkInterpreter.translate(latest.text, src, tgt);
          interpreterSegments.push({
            sourceLang: src,
            targetLang: tgt,
            original: latest.text,
            translation: translated,
            timestamp: Date.now()
          });
          renderInterpreterTranscript();

          // Speak translated text if enabled
          var ttsEnabled = $('setting-tts') ? $('setting-tts').checked : true;
          if (ttsEnabled) {
            window.MachanTalkInterpreter.speak(translated, tgt);
          }
        } catch (e) {
          console.error('Translation error:', e);
        }
      }
    });

    try {
      // Temporarily set speech language to source language
      $('lang').value = sourceLangSelect.value;
      await EchoscribeSpeech.start();
    } catch (e) {
      isInterpreterActive = false;
      interpreterRecBtn.textContent = 'Start Speaking';
      interpreterRecBtn.classList.remove('live');
      alert(e.message || String(e));
    }
  });

  $('interpreter-clear').addEventListener('click', function () {
    interpreterSegments = [];
    renderInterpreterTranscript();
  });

  $('interpreter-copy').addEventListener('click', function () {
    var text = interpreterSegments.map(function (s) { return 'Orig: ' + s.original + '\nTrans: ' + s.translation; }).join('\n\n');
    if (!text) return;
    navigator.clipboard.writeText(text);
    alert('Copied to clipboard');
  });

  $('interpreter-save').addEventListener('click', function () {
    if (interpreterSegments.length === 0) return;
    var session = {
      title: 'Interpreter: ' + sourceLangSelect.value + ' → ' + targetLangSelect.value,
      language: sourceLangSelect.value + ' to ' + targetLangSelect.value,
      transcript: interpreterSegments.map(function (s) { return { speaker: s.sourceLang, text: s.original + ' ➔ ' + s.translation }; }),
      duration: 60,
      word_count: interpreterSegments.length * 10
    };
    EchoscribeDB.save(session);
    alert('Session saved successfully!');
    switchTab('sessions');
  });


  // --- ORIGINAL RECORDER TAB LOGIC ---
  var recBtn = $('rec');
  var transcriptContainer = $('transcript-container');
  var timerEl = $('timer');
  var wordCountEl = $('word-count');

  function renderTranscript(segments, partial) {
    if (segments.length === 0 && !partial) {
      transcriptContainer.innerHTML = '<div class="placeholder-text">Tap Start below to begin live speech recognition...</div>';
      wordCountEl.textContent = '0 words';
      return;
    }

    var html = '';
    var totalWords = 0;
    segments.forEach(function (seg) {
      totalWords += seg.text.split(/\s+/).filter(Boolean).length;
      html += '<div class="transcript-segment"><span class="speaker-chip speaker-chip-1">' + seg.speaker + '</span> <span class="seg-text">' + seg.text + '</span></div>';
    });
    if (partial) {
      html += '<div class="transcript-segment partial"><span class="speaker-chip speaker-chip-1">Live...</span> <span class="seg-text muted-text">' + partial + '</span></div>';
    }
    transcriptContainer.innerHTML = html;
    wordCountEl.textContent = totalWords + ' words';
    transcriptContainer.scrollTop = transcriptContainer.scrollHeight;
  }

  EchoscribeSpeech.setListener('onSegment', function (segs) {
    if (!isInterpreterActive) renderTranscript(segs, '');
  });
  EchoscribeSpeech.setListener('onPartial', function (partial) {
    if (!isInterpreterActive) renderTranscript(EchoscribeSpeech.getSegments(), partial);
  });
  EchoscribeSpeech.setListener('onTimer', function (secs) {
    if (!isInterpreterActive) {
      var h = Math.floor(secs / 3600);
      var m = Math.floor((secs % 3600) / 60);
      var s = secs % 60;
      timerEl.textContent = (h < 10 ? '0' + h : h) + ':' + (m < 10 ? '0' + m : m) + ':' + (s < 10 ? '0' + s : s);
    }
  });

  recBtn.addEventListener('click', async function () {
    try {
      if (EchoscribeSpeech.isListening()) {
        await EchoscribeSpeech.stop();
        recBtn.textContent = 'Start Recording';
        recBtn.classList.remove('live');
      } else {
        await EchoscribeSpeech.start();
        recBtn.textContent = 'Stop Recording';
        recBtn.classList.add('live');
      }
    } catch (e) {
      alert(e.message || String(e));
    }
  });

  // --- SESSIONS & SETTINGS ---
  function renderSessionsList(filter) {
    var listEl = $('sessions-list');
    var sessions = EchoscribeDB.getAll();
    if (sessions.length === 0) {
      listEl.innerHTML = '<div class="empty-sessions">No saved sessions yet.</div>';
      return;
    }
    var html = '';
    sessions.forEach(function (s) {
      html += '<div class="session-card"><div><h3>' + escapeHtml(s.title) + '</h3><p class="muted">' + new Date(s.created_at).toLocaleString() + '</p></div>' +
        '<button class="btn-icon btn-delete-session" data-id="' + s.id + '">🗑️</button></div>';
    });
    listEl.innerHTML = html;
    listEl.querySelectorAll('.btn-delete-session').forEach(function (btn) {
      btn.addEventListener('click', function () {
        EchoscribeDB.delete(btn.getAttribute('data-id'));
        renderSessionsList();
      });
    });
  }

  $('session-search').addEventListener('input', function (e) { renderSessionsList(e.target.value); });
  $('settings-apikey').value = EchoscribeAI.getKey();
  $('save-apikey').addEventListener('click', function () {
    EchoscribeAI.setKey($('settings-apikey').value);
    alert('API Key saved');
  });
  $('btn-clear-all').addEventListener('click', function () {
    if (confirm('Clear all?')) { EchoscribeDB.clearAll(); renderSessionsList(); }
  });

  function escapeHtml(str) {
    return String(str || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  renderSessionsList();
})();
