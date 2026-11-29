// MachanTalk AI V2 - Main Controller integrating Two-Way Interpreter
(function () {
  var $ = function (id) { return document.getElementById(id); };
  var activeTab = "interpreter";

  // Tabs routing
  var tabButtons = document.querySelectorAll('.tab-item');
  var views = document.querySelectorAll('.view');

  function switchTab(targetTab) {
    if (targetTab !== activeTab) {
      if (isInterpreterActive) stopInterpreter();
      else if (EchoscribeSpeech.isListening()) EchoscribeSpeech.stop().catch(showError);
      activeTab = targetTab;
    }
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
  var interpreterGeneration = 0;
  var interpreterPartial = '';
  var status = $('interpreter-status');
  var interpreter = window.MachanTalkInterpreter;

  function showError(error) {
    var display = $('err');
    display.textContent = error.message || String(error);
    display.style.display = 'block';
  }

  function setInterpreterActive(active) {
    isInterpreterActive = active;
    interpreterRecBtn.textContent = active ? 'Stop Recording' : 'Start Speaking';
    interpreterRecBtn.classList.toggle('live', active);
    sourceLangSelect.disabled = targetLangSelect.disabled = $('interpreter-swap').disabled = active;
  }

  function stopInterpreter() {
    ++interpreterGeneration;
    setInterpreterActive(false);
    interpreterPartial = '';
    renderInterpreterTranscript();
    status.textContent = 'Recording stopped.';
    EchoscribeSpeech.stop().catch(showError);
    interpreter.stop().catch(function () {});
  }

  function withTimeout(work, milliseconds, message) {
    var timer;
    return Promise.race([work, new Promise(function (_, reject) {
      timer = setTimeout(function () { reject(new Error(message)); }, milliseconds);
    })]).finally(function () { clearTimeout(timer); });
  }

  function renderInterpreterTranscript() {
    if (interpreterSegments.length === 0 && !interpreterPartial) {
      interpreterContainer.innerHTML = '<div class="placeholder-text">Tap Start Speaking below. MachanTalk will recognize speech, translate, and speak out loud!</div>';
      return;
    }

    var html = '';
    interpreterSegments.forEach(function (seg) {
      html += '<div class="interpreter-card">' +
        '<div class="original-text"><span class="lang-tag">' + seg.sourceLang + '</span> ' + escapeHtml(seg.original) + '</div>' +
        (seg.translation
          ? '<div class="translated-text"><span class="lang-tag lang-tag-target">' + seg.targetLang + '</span> ' + escapeHtml(seg.translation) + '</div>'
          : '') +
      '</div>';
    });
    if (interpreterPartial) html += '<div class="interpreter-card muted">' + escapeHtml(interpreterPartial) + '</div>';
    interpreterContainer.innerHTML = html;
    interpreterContainer.scrollTop = interpreterContainer.scrollHeight;
  }

  function oppositeLanguage(language) { return language === 'en-IN' ? 'ta-IN' : 'en-IN'; }

  sourceLangSelect.addEventListener('change', function () {
    targetLangSelect.value = oppositeLanguage(sourceLangSelect.value);
  });
  targetLangSelect.addEventListener('change', function () {
    sourceLangSelect.value = oppositeLanguage(targetLangSelect.value);
  });
  $('interpreter-swap').addEventListener('click', function () {
    sourceLangSelect.value = targetLangSelect.value;
    targetLangSelect.value = oppositeLanguage(sourceLangSelect.value);
  });

  interpreterRecBtn.addEventListener('click', async function () {
    if (isInterpreterActive) {
      stopInterpreter();
      return;
    }
    $('err').style.display = 'none';
    var generation = ++interpreterGeneration;
    setInterpreterActive(true);
    status.textContent = 'Preparing the English and Tamil translation model...';
    try {
      await withTimeout(interpreter.prepare(), 180000, 'Model preparation timed out. Try Start again.');
      if (interpreterGeneration !== generation) return;
      await EchoscribeSpeech.start(sourceLangSelect.value, true);
      if (interpreterGeneration === generation) status.textContent = 'Listening...';
    } catch (error) {
      if (interpreterGeneration !== generation) return;
      stopInterpreter();
      status.textContent = error.message;
    }
  });

  EchoscribeSpeech.setListener('onPhrase', async function (text) {
    if (!isInterpreterActive) return;
    var generation = interpreterGeneration;
    var phrase = {
      sourceLang: sourceLangSelect.value,
      targetLang: targetLangSelect.value,
      original: text,
      translation: ''
    };
    interpreterPartial = '';
    interpreterSegments.push(phrase);
    renderInterpreterTranscript();
    status.textContent = 'Translating with Google ML Kit...';
    try {
      await EchoscribeSpeech.pause();
      if (generation !== interpreterGeneration) return;
      var translation = await withTimeout(interpreter.translate(text, phrase.sourceLang, phrase.targetLang),
        15000, 'Translation timed out.');
      if (generation !== interpreterGeneration || !interpreterSegments.includes(phrase)) return;
      phrase.translation = translation;
      renderInterpreterTranscript();
      status.textContent = 'Translated by Google.';
      if ($('setting-tts').checked) {
        try {
          await withTimeout(interpreter.speak(translation, phrase.targetLang), 45000, 'Voice playback timed out.');
        } catch (error) {
          if (generation === interpreterGeneration) {
            interpreter.stop().catch(function () {});
            status.textContent = error.message;
          }
        }
      }
    } catch (error) {
      if (generation === interpreterGeneration) status.textContent = error.message;
    } finally {
      if (generation === interpreterGeneration) EchoscribeSpeech.resume();
    }
  });

  $('interpreter-clear').addEventListener('click', function () {
    interpreterSegments = [];
    renderInterpreterTranscript();
  });

  $('interpreter-copy').addEventListener('click', function () {
    var text = interpreterSegments.map(function (s) { return s.original + (s.translation ? '\n' + s.translation : ''); }).join('\n\n');
    if (!text) return;
    navigator.clipboard.writeText(text);
    alert('Copied to clipboard');
  });

  $('interpreter-save').addEventListener('click', function () {
    if (interpreterSegments.length === 0) return;
    var session = {
      title: 'Interpreter: ' + sourceLangSelect.value + ' → ' + targetLangSelect.value,
      language: sourceLangSelect.value + ' to ' + targetLangSelect.value,
      transcript: interpreterSegments.map(function (s) { return { speaker: s.sourceLang, text: s.original + (s.translation ? ' ➔ ' + s.translation : '') }; }),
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
      html += '<div class="transcript-segment"><span class="speaker-chip speaker-chip-1">' + seg.speaker + '</span> <span class="seg-text">' + escapeHtml(seg.text) + '</span></div>';
    });
    if (partial) {
      html += '<div class="transcript-segment partial"><span class="speaker-chip speaker-chip-1">Live...</span> <span class="seg-text muted-text">' + escapeHtml(partial) + '</span></div>';
    }
    transcriptContainer.innerHTML = html;
    wordCountEl.textContent = totalWords + ' words';
    transcriptContainer.scrollTop = transcriptContainer.scrollHeight;
  }

  EchoscribeSpeech.setListener('onSegment', function (segs) {
    if (!isInterpreterActive) renderTranscript(segs, '');
  });
  EchoscribeSpeech.setListener('onPartial', function (partial) {
    if (isInterpreterActive) {
      interpreterPartial = partial;
      renderInterpreterTranscript();
    } else if (activeTab === 'record') {
      renderTranscript(EchoscribeSpeech.getSegments(), partial);
    }
  });
  EchoscribeSpeech.setListener('onTimer', function (secs) {
    if (!isInterpreterActive) {
      var h = Math.floor(secs / 3600);
      var m = Math.floor((secs % 3600) / 60);
      var s = secs % 60;
      timerEl.textContent = (h < 10 ? '0' + h : h) + ':' + (m < 10 ? '0' + m : m) + ':' + (s < 10 ? '0' + s : s);
    }
  });

  EchoscribeSpeech.setListener('onStateChange', function (active) {
    if (activeTab !== 'record') return;
    recBtn.textContent = active ? 'Stop Recording' : 'Start Recording';
    recBtn.classList.toggle('live', active);
  });
  EchoscribeSpeech.setListener('onError', function (message) {
    if (isInterpreterActive) {
      stopInterpreter();
      status.textContent = message;
    } else {
      showError(message);
    }
  });
  recBtn.addEventListener('click', async function () {
    $('err').style.display = 'none';
    try {
      if (EchoscribeSpeech.isListening()) await EchoscribeSpeech.stop();
      else await EchoscribeSpeech.start($('lang').value);
    } catch (error) { showError(error); }
  });

  function recorderSession() {
    var transcript = EchoscribeSpeech.getSegments();
    return {
      title: transcript.length ? transcript[0].text.slice(0, 45) : 'Recording',
      created_at: Date.now(),
      language: $('lang').value,
      transcript: transcript,
      duration: EchoscribeSpeech.getDuration(),
      word_count: transcript.reduce(function (count, segment) { return count + segment.text.split(/\s+/).length; }, 0)
    };
  }

  $('clear').addEventListener('click', EchoscribeSpeech.clear);
  $('copy').addEventListener('click', function () {
    var session = recorderSession();
    if (session.transcript.length) navigator.clipboard.writeText(EchoscribeExport.toPlainText(session)).catch(showError);
  });
  $('share').addEventListener('click', function () {
    var session = recorderSession();
    if (session.transcript.length) EchoscribeExport.shareOrDownload(session.title, EchoscribeExport.toPlainText(session)).catch(showError);
  });
  $('save-session').addEventListener('click', function () {
    var session = recorderSession();
    if (!session.transcript.length) return;
    EchoscribeDB.save(session);
    switchTab('sessions');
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
  $('btn-clear-all').addEventListener('click', function () {
    if (confirm('Clear all?')) { EchoscribeDB.clearAll(); renderSessionsList(); }
  });

  function escapeHtml(str) {
    return String(str || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  window.addEventListener('pagehide', function () {
    if (isInterpreterActive) stopInterpreter();
    else EchoscribeSpeech.stop().catch(function () {});
  });

  renderSessionsList();
})();
