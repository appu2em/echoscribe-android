// Echoscribe PRO - Export Engine (TXT, SRT, PDF, Share)
(function (window) {
  var Share = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.Share;

  function formatTranscriptText(transcriptSegments) {
    if (!Array.isArray(transcriptSegments)) return String(transcriptSegments || '');
    return transcriptSegments.map(function (seg) {
      return (seg.speaker ? '[' + seg.speaker + '] ' : '') + seg.text;
    }).join('\n\n');
  }

  function formatSRT(transcriptSegments) {
    if (!Array.isArray(transcriptSegments)) return '';
    var srt = '';
    for (var i = 0; i < transcriptSegments.length; i++) {
      var seg = transcriptSegments[i];
      var start = formatTimeSrt(i * 4);
      var end = formatTimeSrt(i * 4 + 3);
      srt += (i + 1) + '\n' + start + ' --> ' + end + '\n' + (seg.speaker ? '[' + seg.speaker + '] ' : '') + seg.text + '\n\n';
    }
    return srt;
  }

  function formatTimeSrt(totalSecs) {
    var hours = Math.floor(totalSecs / 3600);
    var mins = Math.floor((totalSecs % 3600) / 60);
    var secs = totalSecs % 60;
    return pad(hours) + ':' + pad(mins) + ':' + pad(secs) + ',000';
  }

  function pad(num) {
    return (num < 10 ? '0' : '') + num;
  }

  var ExportEngine = {
    toPlainText: function (session) {
      return 'Echoscribe Transcript: ' + session.title + '\nDate: ' + new Date(session.created_at).toLocaleString() + '\nLanguage: ' + session.language + '\n\n' + formatTranscriptText(session.transcript);
    },

    toSRT: function (session) {
      return formatSRT(session.transcript);
    },

    toPDF: function (session) {
      var jsPDF = window.jspdf && window.jspdf.jsPDF;
      if (!jsPDF) {
        throw new Error('jsPDF library is not loaded');
      }

      var doc = new jsPDF();
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(18);
      doc.text('Echoscribe PRO Transcript', 14, 20);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(11);
      doc.text('Title: ' + session.title, 14, 30);
      doc.text('Date: ' + new Date(session.created_at).toLocaleString(), 14, 38);
      doc.text('Language: ' + session.language + ' | Duration: ' + Math.floor((session.duration || 0) / 60) + 'm', 14, 46);

      doc.setLineWidth(0.5);
      doc.line(14, 52, 196, 52);

      doc.setFontSize(10);
      var y = 62;
      var textContent = formatTranscriptText(session.transcript);
      var lines = doc.splitTextToSize(textContent, 180);

      for (var i = 0; i < lines.length; i++) {
        if (y > 280) {
          doc.addPage();
          y = 20;
        }
        doc.text(lines[i], 14, y);
        y += 7;
      }

      return doc.output('datauristring');
    },

    shareOrDownload: async function (title, text, format) {
      try {
        if (Share) {
          await Share.share({ title: title, text: text, dialogTitle: 'Share Transcript' });
          return;
        }
      } catch (e) {
        console.warn('Native share failed, falling back to download:', e);
      }

      // Fallback: browser download
      var blob = new Blob([text], { type: format === 'srt' ? 'text/plain' : 'text/plain;charset=utf-8' });
      var url = URL.createObjectURL(blob);
      var a = document.createElement('a');
      a.href = url;
      a.download = (title || 'transcript').replace(/[^a-z0-9]/gi, '_').toLowerCase() + '.' + (format || 'txt');
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    }
  };

  window.EchoscribeExport = ExportEngine;
})(window);
