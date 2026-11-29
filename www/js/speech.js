// Echoscribe PRO - Speech Recognition Engine with Speaker Diarization & Smart Punctuation
(function (window) {
  var SR = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.SpeechRecognition;
  
  var listening = false;
  var busy = false;
  var segments = []; // [{speaker, text, timestamp}]
  var currentPartial = '';
  var currentSpeaker = 'Speaker 1';
  var lastSpeechTime = Date.now();
  var timerInterval = null;
  var secondsElapsed = 0;
  var failures = 0;
  var listeners = {
    onSegment: function () {},
    onPartial: function () {},
    onStateChange: function () {},
    onTimer: function () {}
  };

  function addSmartPunctuation(text) {
    if (!text) return '';
    text = text.trim();
    // Capitalize first letter
    text = text.charAt(0).toUpperCase() + text.slice(1);
    
    // Check if it's a question
    var qWords = ['what', 'why', 'how', 'when', 'where', 'who', 'which', 'என்ன', 'எது', 'ஏன்', 'எப்படி', 'எங்கு', 'எப்போது', 'யார்', 'कहाँ', 'क्या', 'क्यों', 'cómo', 'qué'];
    var lower = text.toLowerCase();
    var isQ = false;
    for (var i = 0; i < qWords.length; i++) {
      if (lower.indexOf(qWords[i]) === 0) {
        isQ = true;
        break;
      }
    }

    var lastChar = text.slice(-1);
    if (lastChar !== '.' && lastChar !== '?' && lastChar !== '!') {
      text += (isQ ? '?' : '.');
    }
    return text;
  }

  function commitPartial(text) {
    if (!text) return;
    var cleaned = addSmartPunctuation(text);
    
    // Speaker Diarization heuristic: if silent for > 4 seconds, switch speaker
    var now = Date.now();
    if (now - lastSpeechTime > 4000) {
      currentSpeaker = currentSpeaker === 'Speaker 1' ? 'Speaker 2' : 'Speaker 1';
    }
    lastSpeechTime = now;

    segments.push({
      speaker: currentSpeaker,
      text: cleaned,
      timestamp: now
    });
    currentPartial = '';
    listeners.onSegment(segments);
  }

  async function ensurePermission() {
    if (!SR) return true;
    var p = await SR.checkPermissions();
    if (p.speechRecognition === 'granted') return true;
    p = await SR.requestPermissions();
    return p.speechRecognition === 'granted';
  }

  async function startSession() {
    if (!listening || busy || !SR) return;
    busy = true;
    try {
      var langSelect = document.getElementById('lang');
      var lang = langSelect ? langSelect.value : 'en-IN';
      await SR.start({ language: lang, maxResults: 1, partialResults: true, popup: false });
      failures = 0;
    } catch (e) {
      failures += 1;
      if (failures >= 3) {
        listening = false;
        listeners.onStateChange(false);
      } else {
        setTimeout(startSession, 500);
      }
    } finally {
      busy = false;
    }
  }

  var Engine = {
    setListener: function (event, cb) {
      if (listeners[event]) listeners[event] = cb;
    },

    getSegments: function () {
      return segments;
    },

    getDuration: function () {
      return secondsElapsed;
    },

    clear: function () {
      segments = [];
      currentPartial = '';
      secondsElapsed = 0;
      listeners.onSegment(segments);
      listeners.onTimer(secondsElapsed);
    },

    start: async function () {
      if (!SR) {
        console.warn('SpeechRecognition plugin not available. Running browser mock mode.');
        listening = true;
        listeners.onStateChange(true);
        startTimer();
        return;
      }

      var av = await SR.available();
      if (!av.available) {
        throw new Error('Speech recognition is not available on this device.');
      }
      if (!(await ensurePermission())) {
        throw new Error('Microphone permission denied.');
      }

      listening = true;
      failures = 0;
      listeners.onStateChange(true);
      startTimer();
      startSession();
    },

    stop: async function () {
      listening = false;
      if (currentPartial) {
        commitPartial(currentPartial);
      }
      stopTimer();
      listeners.onStateChange(false);
      if (SR) {
        try { await SR.stop(); } catch (e) {}
      }
    },

    isListening: function () {
      return listening;
    }
  };

  function startTimer() {
    stopTimer();
    timerInterval = setInterval(function () {
      if (!listening) return;
      secondsElapsed++;
      listeners.onTimer(secondsElapsed);
    }, 1000);
  }

  function stopTimer() {
    if (timerInterval) {
      clearInterval(timerInterval);
      timerInterval = null;
    }
  }

  // Setup native listeners if available
  if (SR) {
    SR.addListener('partialResults', function (d) {
      var t = d && d.matches && d.matches[0] ? d.matches[0] : '';
      if (t) {
        currentPartial = t;
        lastSpeechTime = Date.now();
        listeners.onPartial(currentPartial);
      }
    });

    SR.addListener('listeningState', function (d) {
      if (d && d.status === 'stopped') {
        if (currentPartial) {
          commitPartial(currentPartial);
        }
        if (listening) {
          setTimeout(startSession, 300);
        }
      }
    });
  }

  window.EchoscribeSpeech = Engine;
})(window);
