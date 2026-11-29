// Echoscribe PRO - Speech Recognition Engine with Speaker Diarization & Smart Punctuation
(function (window) {
  var SR = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.SpeechRecognition;
  
  var state = null;
  var sequence = 0;
  var segments = [];
  var currentPartial = '';
  var currentSpeaker = 'Speaker 1';
  var lastSpeechTime = 0;
  var secondsElapsed = 0;
  var listeners = {};
  var queue = Promise.resolve();

  function emit(name, value) {
    if (listeners[name]) listeners[name](value);
  }

  function native(action) {
    var result = queue.then(action);
    queue = result.catch(function () {});
    return result;
  }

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
    
    currentPartial = '';
    if (state.interpreter) {
      emit("onPhrase", cleaned);
      return;
    }

    // Speaker Diarization heuristic: if silent for > 4 seconds, switch speaker
    var now = Date.now();
    if (lastSpeechTime && now - lastSpeechTime > 4000) {
      currentSpeaker = currentSpeaker === 'Speaker 1' ? 'Speaker 2' : 'Speaker 1';
    }
    lastSpeechTime = now;

    segments.push({
      speaker: currentSpeaker,
      text: cleaned,
      timestamp: now
    });
    currentPartial = '';
    emit("onSegment", segments);
  }

  async function ensurePermission() {
    if (!SR) return true;
    var p = await SR.checkPermissions();
    if (p.speechRecognition === 'granted') return true;
    p = await SR.requestPermissions();
    return p.speechRecognition === 'granted';
  }

  function schedule(recording, delay) {
    if (state !== recording || recording.paused) return;
    clearTimeout(recording.restart);
    recording.restart = setTimeout(function () {
      native(async function () {
        if (state !== recording || recording.paused) return;
        var id = recording.session = ++sequence;
        try {
          await SR.start({ language: recording.language, maxResults: 1, partialResults: true,
            popup: false, echoSessionId: id });
          if (accepts({ echoSessionId: id })) {
            recording.restart = setTimeout(function () { restart(recording); }, 45000);
          }
        } catch (error) {
          if (accepts({ echoSessionId: id })) fail(recording, error.message);
        }
      });
    }, delay);
  }

  function release(recording) {
    recording.session = 0;
    currentPartial = '';
    clearTimeout(recording.restart);
    emit('onPartial', '');
    return native(function () { return SR.stop(); });
  }

  function restart(recording) {
    release(recording).catch(function () {});
    schedule(recording, 300);
  }

  function fail(recording, message) {
    if (++recording.errors < 3) {
      restart(recording);
    } else {
      Engine.stop().catch(function () {});
      emit('onError', message || 'Android speech recognition failed.');
    }
  }

  function accepts(event) {
    return state && !state.paused && state.session && state.session === event.echoSessionId;
  }

  var Engine = {
    setListener: function (event, fn) { listeners[event] = fn; },
    getSegments: function () { return segments; },
    getDuration: function () { return secondsElapsed; },
    isListening: function () { return !!state; },

    clear: function () {
      segments = [];
      lastSpeechTime = 0;
      currentSpeaker = 'Speaker 1';
      currentPartial = '';
      secondsElapsed = 0;
      emit('onSegment', segments);
      emit('onTimer', secondsElapsed);
    },

    start: async function (language, interpreter = false) {
      if (!SR) throw new Error('Speech recognition requires the Android app.');
      if (state) return;
      var recording = state = { language: language, interpreter: interpreter, session: 0, errors: 0, paused: false };
      emit('onStateChange', true);
      try {
        if (!(await SR.available()).available) throw new Error('Android speech recognition is unavailable.');
        if (state !== recording) return;
        if (!(await ensurePermission())) throw new Error('Microphone permission denied.');
        if (state !== recording) return;
        if (!interpreter) recording.timer = setInterval(function () { emit('onTimer', ++secondsElapsed); }, 1000);
        schedule(recording, 0);
      } catch (error) {
        if (state !== recording) return;
        Engine.stop().catch(function () {});
        throw error;
      }
    },

    pause: function () {
      if (!state || state.paused) return Promise.resolve();
      state.paused = true;
      return release(state);
    },

    resume: function () {
      if (!state || !state.paused) return;
      state.paused = false;
      schedule(state, 300);
    },

    stop: function () {
      if (!state) return queue;
      var recording = state;
      clearInterval(recording.timer);
      state = null;
      emit('onStateChange', false);
      return release(recording);
    }
  };

  if (SR) {
    SR.addListener('partialResults', function (event) {
      if (!accepts(event)) return;
      currentPartial = (event.matches || [])[0] || '';
      emit('onPartial', currentPartial);
    });
    SR.addListener('echoFinal', function (event) {
      if (!accepts(event)) return;
      var recording = state;
      recording.errors = 0;
      recording.session = 0;
      clearTimeout(recording.restart);
      var text = (event.matches || [])[0];
      if (text) commitPartial(text);
      else emit('onPartial', '');
      schedule(recording, 300);
    });
    SR.addListener('echoError', function (event) {
      if (!accepts(event)) return;
      if (/no match|no speech|speech timeout/i.test(event.message || '')) restart(state);
      else fail(state, event.message);
    });
  }

  window.EchoscribeSpeech = Engine;
})(window);
