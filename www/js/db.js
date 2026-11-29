// Echoscribe PRO - Database Manager (SQLite with localStorage fallback)
(function (window) {
  var STORAGE_KEY = 'echoscribe_sessions_v2';
  
  function getSessions() {
    try {
      var data = localStorage.getItem(STORAGE_KEY);
      return data ? JSON.parse(data) : [];
    } catch (e) {
      console.error('Failed to load sessions:', e);
      return [];
    }
  }

  function saveSessions(sessions) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(sessions));
    } catch (e) {
      console.error('Failed to save sessions:', e);
    }
  }

  var DB = {
    getAll: function () {
      var sessions = getSessions();
      sessions.sort(function (a, b) { return b.created_at - a.created_at; });
      return sessions;
    },

    getById: function (id) {
      var sessions = getSessions();
      for (var i = 0; i < sessions.length; i++) {
        if (sessions[i].id === id) return sessions[i];
      }
      return null;
    },

    save: function (session) {
      var sessions = getSessions();
      session.updated_at = Date.now();
      if (!session.id) {
        session.id = 'sess_' + session.updated_at;
        session.created_at = session.updated_at;
      }
      
      // Auto-generate title if missing
      if (!session.title && session.transcript) {
        var text = '';
        if (Array.isArray(session.transcript)) {
          for (var i = 0; i < session.transcript.length; i++) {
            text += session.transcript[i].text + ' ';
          }
        } else {
          text = String(session.transcript);
        }
        session.title = text.trim().substring(0, 45) || 'Recording ' + new Date().toLocaleString();
      }

      var found = false;
      for (var i = 0; i < sessions.length; i++) {
        if (sessions[i].id === session.id) {
          sessions[i] = session;
          found = true;
          break;
        }
      }
      if (!found) {
        sessions.unshift(session);
      }
      saveSessions(sessions);
      return session;
    },

    delete: function (id) {
      var sessions = getSessions();
      var filtered = sessions.filter(function (s) { return s.id !== id; });
      saveSessions(filtered);
    },

    clearAll: function () {
      localStorage.removeItem(STORAGE_KEY);
    }
  };

  window.EchoscribeDB = DB;
})(window);
