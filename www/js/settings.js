// Echoscribe PRO - Settings Manager
(function (window) {
  var SETTINGS_KEY = 'echoscribe_settings_v2';

  var DEFAULT_SETTINGS = {
    autoSpeak: true,
    defaultLang: 'en-IN',
    autoSave: true,
    diarization: true,
    exportFormat: 'pdf',
    theme: 'system'
  };

  function getSettings() {
    try {
      var data = localStorage.getItem(SETTINGS_KEY);
      return data ? Object.assign({}, DEFAULT_SETTINGS, JSON.parse(data)) : Object.assign({}, DEFAULT_SETTINGS);
    } catch (e) {
      return Object.assign({}, DEFAULT_SETTINGS);
    }
  }

  function saveSettings(settings) {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  }

  var Settings = {
    get: getSettings,
    save: saveSettings,
    getVal: function (key) {
      return getSettings()[key];
    },
    setVal: function (key, val) {
      var s = getSettings();
      s[key] = val;
      saveSettings(s);
    }
  };

  window.EchoscribeSettings = Settings;
})(window);
