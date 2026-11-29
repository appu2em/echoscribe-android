// Echoscribe PRO - Settings Manager
(function (window) {
  var SETTINGS_KEY = 'echoscribe_settings_v2';

  var DEFAULT_SETTINGS = {
    apiKey: '',
    defaultLang: 'en-IN',
    autoSave: true,
    diarization: true,
    exportFormat: 'pdf',
    theme: 'system'
  };

  function getSettings() {
    try {
      var data = localStorage.getItem(SETTINGS_KEY);
      return data ? Object.assign({}, DEFAULT_SETTINGS, JSON.parse(data)) : DEFAULT_SETTINGS;
    } catch (e) {
      return DEFAULT_SETTINGS;
    }
  }

  function saveSettings(settings) {
    try {
      localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
    } catch (e) {
      console.error('Failed to save settings:', e);
    }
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
