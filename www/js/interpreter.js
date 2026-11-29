(function (window) {
  function native() {
    var plugin = window.Capacitor && window.Capacitor.Plugins.VoiceInterpreter;
    if (!plugin) throw new Error('The interpreter requires the Android app.');
    return plugin;
  }

  function normalizeTamil(text) {
    return text
      .replace(/பண்ணிட்டு(?=\s)/gu,
        'செய்து கொண்டு')
      .replace(/(கொண்டு\s+)இருக்க(?:ே)?(?=$|[\s?!.,])/gu,
        '$1இருக்கிறாய்');
  }

  window.MachanTalkInterpreter = {
    copy: async function (text) { await native().copy({ text: text }); },
    prepare: async function () { await native().prepare(); },
    translate: async function (text, from, to) {
      var result = await native().translate({ text: from === 'ta-IN' ? normalizeTamil(text) : text, from: from, to: to });
      const normalize = value => value.toLowerCase().replace(/[\s\p{P}]+/gu, '');
      if (!normalize(result.text) || normalize(result.text) === normalize(text)) {
        throw new Error('ML Kit returned no distinct translation.');
      }
      return result.text;
    },
    speak: async function (text, language) { await native().speak({ text: text, language: language }); },
    stop: async function () { await native().stop(); }
  };
})(window);
