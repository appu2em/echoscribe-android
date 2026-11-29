(function (window) {
  function native() {
    var plugin = window.Capacitor && window.Capacitor.Plugins.VoiceInterpreter;
    if (!plugin) throw new Error('The interpreter requires the Android app.');
    return plugin;
  }

  window.MachanTalkInterpreter = {
    prepare: async function () { await native().prepare(); },
    translate: async function (text, from, to) {
      var result = await native().translate({ text: text, from: from, to: to });
      return result.text;
    },
    speak: async function (text, language) { await native().speak({ text: text, language: language }); },
    stop: async function () { await native().stop(); }
  };
})(window);
