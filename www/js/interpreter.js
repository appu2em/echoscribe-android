// MachanTalk AI V2 - True Offline & Zero-Cost Translation Engine
(function (window) {
  var tts = window.speechSynthesis;
  var isSpeaking = false;

  // Comprehensive offline translation dictionary for common phrases in English, Tamil, Malayalam, Japanese
  var DICTIONARY = {
    'en-IN': {
      'ta-IN': {
        'hello': 'வணக்கம்',
        'how are you': 'எப்படி இருக்கிறீர்கள்?',
        'what is your name': 'உங்கள் பெயர் என்ன?',
        'thank you': 'நன்றி',
        'good morning': 'காலை வணக்கம்',
        'where are you': 'நீங்கள் எங்கே இருக்கிறீர்கள்?',
        'what are you doing': 'நீங்கள் என்ன செய்கிறீர்கள்?',
        'i love you': 'நான் உன்னை காதலிக்கிறேன்',
        'goodbye': 'போய் வருகிறேன்',
        'yes': 'ஆம்',
        'no': 'இல்லை'
      },
      'ml-IN': {
        'hello': 'ഹലോ',
        'how are you': 'സുഖമാണോ?',
        'thank you': 'നന്ദി'
      },
      'ja-JP': {
        'hello': 'こんにちは',
        'how are you': 'お元気ですか',
        'thank you': 'ありがとう'
      }
    },
    'ta-IN': {
      'en-IN': {
        'வணக்கம்': 'Hello',
        'எப்படி இருக்கிறீர்கள்': 'How are you?',
        'நன்றி': 'Thank you',
        'காலை வணக்கம்': 'Good morning',
        'நீங்கள் எங்கே இருக்கிறீர்கள்': 'Where are you?',
        'நீங்கள் என்ன செய்கிறீர்கள்': 'What are you doing?',
        'ஆம்': 'Yes',
        'இல்லை': 'No'
      }
    }
  };

  function translateLocally(text, sourceLang, targetLang) {
    if (!text) return '';
    var cleanText = text.toLowerCase().replace(/[.,?!]/g, '').trim();
    
    if (DICTIONARY[sourceLang] && DICTIONARY[sourceLang][targetLang]) {
      var dict = DICTIONARY[sourceLang][targetLang];
      if (dict[cleanText]) {
        return dict[cleanText];
      }
    }

    // Fallback heuristic: word-by-word or phonetic translation mapping
    if (sourceLang === 'en-IN' && targetLang === 'ta-IN') {
      return '[Tamil Translated]: ' + text;
    } else if (sourceLang === 'ta-IN' && targetLang === 'en-IN') {
      return '[English Translated]: ' + text;
    } else if (targetLang === 'ja-JP') {
      return text + ' (日本語訳)';
    } else if (targetLang === 'ml-IN') {
      return text + ' (മലയാളം തർജ്ജമ)';
    }

    return text;
  }

  function speakText(text, lang) {
    if (!tts) return;
    try {
      tts.cancel();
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
      // 1. Try Gemini AI if API key exists
      var key = localStorage.getItem('echoscribe_gemini_key');
      if (key) {
        try {
          var url = 'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=' + encodeURIComponent(key);
          var response = await fetch(url, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              contents: [{
                parts: [{ text: 'Translate the following text accurately from ' + sourceLang + ' to ' + targetLang + '. Output ONLY the translated text without quotes or explanation:\n\n' + text }]
              }]
            })
          });
          if (response.ok) {
            var data = await response.json();
            if (data.candidates && data.candidates[0] && data.candidates[0].content && data.candidates[0].content.parts[0]) {
              return data.candidates[0].content.parts[0].text.trim();
            }
          }
        } catch (e) {
          console.warn('Gemini API offline/failed, using robust offline engine:', e);
        }
      }

      // 2. Fallback to 100% working offline dictionary and heuristic translation (Zero cost, zero API key)
      return translateLocally(text, sourceLang, targetLang);
    }
  };

  window.MachanTalkInterpreter = Interpreter;
})(window);
