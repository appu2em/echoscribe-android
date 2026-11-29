// Echoscribe PRO - Gemini AI Integration
(function (window) {
  var API_KEY_STORAGE = 'echoscribe_gemini_key';

  function getKey() {
    return localStorage.getItem(API_KEY_STORAGE) || '';
  }

  function setKey(key) {
    localStorage.setItem(API_KEY_STORAGE, key.trim());
  }

  async function callGemini(promptText) {
    var key = getKey();
    if (!key) {
      throw new Error('Gemini API key is missing. Please set it in Settings.');
    }

    var url = 'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=' + encodeURIComponent(key);
    var response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{
          parts: [{ text: promptText }]
        }]
      })
    });

    if (!response.ok) {
      var errData = await response.json().catch(function () { return {}; });
      throw new Error((errData.error && errData.error.message) || 'Gemini API request failed with status ' + response.status);
    }

    var data = await response.json();
    if (data.candidates && data.candidates[0] && data.candidates[0].content && data.candidates[0].content.parts[0]) {
      return data.candidates[0].content.parts[0].text;
    }
    throw new Error('Unexpected response format from Gemini API');
  }

  var AI = {
    getKey: getKey,
    setKey: setKey,

    summarize: async function (transcriptText) {
      var prompt = 'Analyze the following transcript and provide a structured summary with 3-5 key bullet points. Keep the output in the same language as the transcript:\n\n' + transcriptText;
      return await callGemini(prompt);
    },

    extractActionItems: async function (transcriptText) {
      var prompt = 'Extract all actionable tasks, to-dos, or decisions made from the following transcript into a clean checklist. Keep the output in the same language:\n\n' + transcriptText;
      return await callGemini(prompt);
    },

    extractTopics: async function (transcriptText) {
      var prompt = 'Identify the core topics and keywords discussed in this transcript. List them clearly:\n\n' + transcriptText;
      return await callGemini(prompt);
    },

    translate: async function (transcriptText, targetLang) {
      var prompt = 'Translate the following transcript accurately into ' + targetLang + '. Preserve speaker labels if present:\n\n' + transcriptText;
      return await callGemini(prompt);
    },

    askQuestion: async function (transcriptText, question) {
      var prompt = 'Based strictly on the following transcript, answer the user\'s question concisely and accurately:\n\nTranscript:\n' + transcriptText + '\n\nQuestion: ' + question;
      return await callGemini(prompt);
    }
  };

  window.EchoscribeAI = AI;
})(window);
