// MachanTalk AI V2 - Main Controller integrating Two-Way Interpreter
(function () {
  var $ = function (id) { return document.getElementById(id); };
  var activeTab = "interpreter";
  var toastTimer;

  // Tabs routing
  var tabButtons = document.querySelectorAll('.tab-item');
  var views = document.querySelectorAll('.view');

  function switchTab(targetTab) {
    if (targetTab !== activeTab) {
      if (activeTab === "settings") interpreter.stop().catch(function () {});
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

  function notify(message) {
    var toast = $('toast');
    toast.textContent = message;
    toast.style.display = 'block';
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toast.style.display = 'none'; }, 2500);
  }

  async function copyText(text) {
    try {
      if (!text) return notify('No transcript to copy.');
      if (window.Capacitor && window.Capacitor.isNativePlatform()) await interpreter.copy(text);
      else await navigator.clipboard.writeText(text);
      notify('Copied to clipboard.');
    } catch (error) { showError(error); }
  }

  function saveSession(session) {
    try {
      if (!session.transcript.length) return notify('No transcript to save.');
      var saved = EchoscribeDB.save(session);
      $('session-search').value = '';
      switchTab('sessions');
      openSession(saved.id);
      notify('Session saved.');
    } catch (error) { showError(error); }
  }

  $('interpreter-copy').addEventListener('click', function () {
    copyText(interpreterSegments.map(function (s) {
      return s.original + (s.translation ? '\n' + s.translation : '');
    }).join('\n\n'));
  });

  $('interpreter-save').addEventListener('click', function () {
    var transcript = interpreterSegments.map(function (s) {
      return { speaker: s.sourceLang, text: s.original + (s.translation ? ' \u2192 ' + s.translation : '') };
    });
    saveSession({
      title: 'Interpreter: ' + (transcript.length ? transcript[0].text.slice(0, 45) : ''),
      language: 'English / Tamil',
      transcript: transcript,
      word_count: countWords(transcript)
    });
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
    segments.forEach(function (seg) {
      html += '<div class="transcript-segment">' + escapeHtml(seg.text) + '</div>';
    });
    if (partial) {
      html += '<div class="transcript-segment partial"><span class="speaker-chip speaker-chip-1">Live...</span> <span class="seg-text muted-text">' + escapeHtml(partial) + '</span></div>';
    }
    transcriptContainer.innerHTML = html;
    wordCountEl.textContent = countWords(segments) + ' words';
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
      word_count: countWords(transcript)
    };
  }

  function countWords(transcript) {
    return transcript.reduce(function (count, segment) {
      return count + segment.text.split(/\s+/).filter(Boolean).length;
    }, 0);
  }

  async function shareSession(session) {
    if (!session.transcript.length) return notify('No transcript to share.');
    try {
      await EchoscribeExport.shareOrDownload(session.title, EchoscribeExport.toPlainText(session));
    } catch (error) { showError(error); }
  }

  $('clear').addEventListener('click', EchoscribeSpeech.clear);
  $('copy').addEventListener('click', function () {
    var session = recorderSession();
    copyText(session.transcript.length ? EchoscribeExport.toPlainText(session) : '');
  });
  $('share').addEventListener('click', function () { shareSession(recorderSession()); });
  $('save-session').addEventListener('click', function () { saveSession(recorderSession()); });

  function openSession(id) {
    var session = EchoscribeDB.getById(id);
    if (!session) return;
    var detail = $('session-detail');
    $('sessions-list').hidden = $('session-search').hidden = true;
    detail.hidden = false;
    detail.innerHTML = '<button class="btn-secondary" data-action="back">Back to sessions</button><h3>' +
      escapeHtml(session.title) + '</h3><p class="muted">' + escapeHtml(session.language) +
      '</p><div class="quick-action-bar"><button class="btn-secondary" data-action="copy">Copy</button>' +
      '<button class="btn-secondary" data-action="share">Share</button></div>' +
      session.transcript.map(function (line) { return '<p>' + escapeHtml(line.text) + '</p>'; }).join('');
    detail.querySelector('[data-action="back"]').onclick = renderSessionsList;
    detail.querySelector('[data-action="copy"]').onclick = function () {
      copyText(EchoscribeExport.toPlainText(session));
    };
    detail.querySelector('[data-action="share"]').onclick = function () { shareSession(session); };
  }

  function renderSessionsList() {
    var list = $('sessions-list');
    $('session-detail').hidden = true;
    list.hidden = $('session-search').hidden = false;
    var query = $('session-search').value.trim().toLowerCase();
    var sessions = EchoscribeDB.getAll();
    var matches = sessions.filter(function (session) {
      return !query || [session.title, session.language].concat(session.transcript.map(function (line) {
        return line.text;
      })).some(function (text) { return String(text || '').toLowerCase().includes(query); });
    });
    list.replaceChildren();
    if (!matches.length) {
      list.innerHTML = '<div class="empty-sessions">' +
        (sessions.length ? 'No matching sessions.' : 'No saved sessions yet.') + '</div>';
      return;
    }
    matches.forEach(function (session) {
      var card = document.createElement('div');
      card.className = 'session-card';
      card.innerHTML = '<div class="session-info"><h3>' + escapeHtml(session.title) +
        '</h3><p class="muted">' + new Date(session.created_at).toLocaleString() +
        '</p></div><div class="session-actions"><button class="btn-secondary">Open</button>' +
        '<button class="btn-secondary">Delete</button></div>';
      var buttons = card.querySelectorAll('button');
      buttons[0].onclick = function () { openSession(session.id); };
      buttons[1].onclick = function () {
        if (!confirm('Delete this saved session?')) return;
        try { EchoscribeDB.delete(session.id); renderSessionsList(); }
        catch (error) { showError(error); }
      };
      list.append(card);
    });
  }

  $('session-search').addEventListener('input', renderSessionsList);
  $('setting-tts').checked = EchoscribeSettings.getVal('autoSpeak');
  $('setting-tts').addEventListener('change', function (event) {
    try { EchoscribeSettings.setVal('autoSpeak', event.target.checked); notify('Voice preference saved.'); }
    catch (error) { showError(error); }
  });
  async function testVoice(language, text) {
    var voiceStatus = $('voice-status');
    var buttons = [$('test-voice-en'), $('test-voice-ta')];
    buttons.forEach(function (button) { button.disabled = true; });
    voiceStatus.textContent = 'Playing Android voice...';
    try {
      await withTimeout(interpreter.speak(text, language), 15000, 'Android voice test timed out.');
      voiceStatus.textContent = 'Voice playback completed.';
    } catch (error) {
      interpreter.stop().catch(function () {});
      voiceStatus.textContent = error.message;
    } finally {
      buttons.forEach(function (button) { button.disabled = false; });
    }
  }
  $('test-voice-en').onclick = function () { testVoice('en-IN', 'Hello. This is the English voice.'); };
  $('test-voice-ta').onclick = function () {
    testVoice('ta-IN', '\u0BB5\u0BA3\u0B95\u0BCD\u0B95\u0BAE\u0BCD.');
  };
  $('btn-clear-all').addEventListener('click', function () {
    if (!EchoscribeDB.getAll().length) return notify('No saved sessions to clear.');
    if (!confirm('Delete all saved sessions from this device?')) return;
    try { EchoscribeDB.clearAll(); renderSessionsList(); notify('Saved sessions cleared.'); }
    catch (error) { showError(error); }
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
