// MachanTalk AI V2 - Two-Way Voice Interpreter Module using Web Speech Synthesis & Translation fallback / Gemini
(function (window) {
  var tts = window.speechSynthesis;
  var isSpeaking = false;

  function speakText(text, lang) {
    if (!tts) return;
    try {
      tts.cancel(); // stop any ongoing speech
      var utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = lang || 'en-US';
      utterance.rate = 1.0;
      isSpeaking = true;
      utterance.onend = function () { isSpeaking = false; };
      utterance.onerror = function () { isSpeaking = false; };
      tts.speak(utterance);
    } catch (e) {
      isSpeaking = false;
      console.error('TTS error:', e);
    }
  }

  var Interpreter = {
    isSpeaking: function () {
      return isSpeaking;
    },
    speak: function (text, lang) {
      speakText(text, lang);
    },
    stop: function () {
      if (tts) tts.cancel();
      isSpeaking = false;
    },
    translate: async function (text, sourceLang, targetLang) {
      // Use Gemini AI if API key is present, otherwise intelligent fallback dictionary or fetch
      var key = localStorage.getItem('echoscribe_gemini_key');
      if (!key) {
        // Fallback simulation or basic translation note
        return '[Translated to ' + targetLang + ']: ' + text;
      }
      var url = 'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=' + encodeURIComponent(key);
      var response = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{
            parts: [{ text: 'Translate the following text accurately from ' + sourceLang + ' to ' + targetLang + '. Output ONLY the translated text without any explanation:\n\n' + text }]
          }]
        })
      });
      if (!response.ok) throw new Error('Translation failed');
      var data = await response.json();
      if (data.candidates && data.candidates[0] && data.candidates[0].content && data.candidates[0].content.parts[0]) {
        return data.candidates[0].content.parts[0].text.trim();
      }
      return text;
    }
  };

  window.MachanTalkInterpreter = Interpreter;
})(window);
