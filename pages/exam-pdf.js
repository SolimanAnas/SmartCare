'use strict';
/*
 * "Download PDF" for the course exam pages (pages/<course>.html).
 * Builds an A4 PDF of the selected question bank in the browser (jsPDF, vendored):
 * SmartCare logo header, numbered questions, the correct option highlighted,
 * the explanation when the bank has one, and a footer on every page.
 * Needs exam-review.js (BANKS / bank) and vendor/jspdf-*.umd.min.js.
 */
(function () {
  const BRAND = [30, 41, 59], GREEN_BG = [220, 244, 228], GREEN = [22, 128, 61], GRAY = [100, 110, 125];
  const RED = [220, 38, 38];

  // jsPDF's built-in fonts are WinAnsi only; map common symbols and drop the rest.
  const MAP = { '‘': "'", '’': "'", '“': '"', '”': '"', '–': '-', '—': '-', '−': '-',
    '→': '->', '←': '<-', '↑': '(up)', '↓': '(down)', '≥': '>=', '≤': '<=', '≠': '!=',
    '≈': '~', ' ': ' ', ' ': ' ', ' ': ' ', '•': '-', '…': '...', 'μ': 'u', '₂': '2',
    '₁': '1', '₃': '3', '₀': '0', '↑': '^', '·': '-' };
  const clean = s => String(s == null ? '' : s)
    .replace(/[^\u0000-ÿ]/g, c => (c in MAP ? MAP[c] : ''))
    .replace(/[\u0000-\u0008\u000B-\u001F]/g, ' ').replace(/\s+/g, ' ').trim();

  function toDataURL(url) {
    return fetch(url).then(r => (r.ok ? r.blob() : Promise.reject())).then(b => new Promise((res, rej) => {
      const fr = new FileReader(); fr.onload = () => res(fr.result); fr.onerror = rej; fr.readAsDataURL(b);
    }));
  }

  function heart(doc, x, y, s) { // vector heart (the helvetica font has no emoji); x,y = top-left, s = width
    doc.setFillColor(...RED);
    const r = s / 4;
    doc.circle(x + r, y + r, r, 'F');
    doc.circle(x + 3 * r, y + r, r, 'F');
    doc.triangle(x, y + r * 1.25, x + s, y + r * 1.25, x + s / 2, y + s * 0.95, 'F');
  }

  async function buildPdf(title, questions, logo) {
    const { jsPDF } = window.jspdf;
    const doc = new jsPDF({ unit: 'pt', format: 'a4' });
    const W = doc.internal.pageSize.getWidth(), H = doc.internal.pageSize.getHeight();
    const M = 44, CW = W - 2 * M, TOP = 108, BOTTOM = H - 50;
    let y = TOP;

    const lines = (txt, w, size, style) => {
      doc.setFont('helvetica', style || 'normal'); doc.setFontSize(size);
      return doc.splitTextToSize(clean(txt), w);
    };
    const need = h => { if (y + h > BOTTOM) { doc.addPage(); y = TOP; } };

    const diff = { easy: 'Easy', medium: 'Medium', hard: 'Hard' };
    questions.forEach((q, i) => {
      const opts = (q.options || []).map(o => clean(o).replace(/^[A-F][.):]\s+/, ''));
      const qLines = lines(`${i + 1}.  ${q.text}`, CW, 11.5, 'bold');
      // keep the question and its first two options together
      need(qLines.length * 15 + 2 * 26);
      doc.setFont('helvetica', 'bold'); doc.setFontSize(11.5); doc.setTextColor(...BRAND);
      doc.text(qLines, M, y + 11); y += qLines.length * 15 + 4;

      opts.forEach((o, oi) => {
        const letter = 'ABCDEF'[oi], ok = letter === q.correct_answer;
        const ol = lines(o, CW - 54, 10.5, ok ? 'bold' : 'normal');
        const h = ol.length * 13.5 + 10;
        need(h + 4);
        if (ok) {
          doc.setFillColor(...GREEN_BG); doc.setDrawColor(...GREEN); doc.setLineWidth(1);
          doc.roundedRect(M + 8, y, CW - 8, h, 4, 4, 'FD');
        }
        doc.setFont('helvetica', 'bold'); doc.setFontSize(10.5);
        doc.setTextColor(...(ok ? GREEN : GRAY)); doc.text(letter + '.', M + 16, y + 14);
        doc.setFont('helvetica', ok ? 'bold' : 'normal'); doc.setTextColor(...(ok ? GREEN : BRAND));
        doc.text(ol, M + 34, y + 14);
        if (ok) { // check mark
          const cx = M + CW - 18; doc.setDrawColor(...GREEN); doc.setLineWidth(1.8);
          doc.line(cx - 5, y + h / 2, cx - 1.5, y + h / 2 + 3.5); doc.line(cx - 1.5, y + h / 2 + 3.5, cx + 5, y + h / 2 - 4);
        }
        y += h + 4;
      });

      const exp = clean(q.explanation);
      if (exp) {
        const el = lines(exp, CW - 28, 9.5, 'italic');
        const h = el.length * 12.5 + 18;
        need(h + 4);
        doc.setFillColor(243, 245, 248); doc.setDrawColor(210, 215, 222); doc.setLineWidth(.6);
        doc.roundedRect(M + 8, y, CW - 8, h, 4, 4, 'FD');
        doc.setFont('helvetica', 'bold'); doc.setFontSize(8.5); doc.setTextColor(...GRAY);
        doc.text('EXPLANATION', M + 18, y + 12);
        doc.setFont('helvetica', 'italic'); doc.setFontSize(9.5); doc.setTextColor(...BRAND);
        doc.text(el, M + 18, y + 25); y += h + 4;
      }
      y += 12;
      if (i < questions.length - 1) {
        need(2); doc.setDrawColor(228, 231, 236); doc.setLineWidth(.5); doc.line(M, y - 6, W - M, y - 6);
      }
    });

    // header + footer on every page
    const n = doc.internal.getNumberOfPages();
    const dateStr = new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
    for (let p = 1; p <= n; p++) {
      doc.setPage(p);
      doc.setFillColor(...BRAND); doc.rect(0, 0, W, 78, 'F');
      let tx = M;
      if (logo) { try { doc.addImage(logo, 'PNG', M, 14, 50, 50); tx = M + 62; } catch (e) { /* no logo */ } }
      doc.setTextColor(255, 255, 255); doc.setFont('helvetica', 'bold'); doc.setFontSize(20);
      doc.text('SmartCare', tx, 38);
      doc.setFont('helvetica', 'normal'); doc.setFontSize(11);
      doc.text(clean(title), tx, 56, { maxWidth: W - tx - M - 90 });
      doc.setFontSize(9); doc.text(`${questions.length} questions`, W - M, 36, { align: 'right' });
      doc.text(dateStr, W - M, 52, { align: 'right' });
      if (p === 1) { doc.setFontSize(8.5); doc.setTextColor(...GRAY); doc.setFont('helvetica', 'italic');
        doc.text('Correct answers are highlighted in green. Study aid only - not for direct patient care.', M, 96); }

      doc.setDrawColor(210, 215, 222); doc.setLineWidth(.6); doc.line(M, H - 38, W - M, H - 38);
      doc.setFont('helvetica', 'italic'); doc.setFontSize(10); doc.setTextColor(...BRAND);
      const label = 'From Soliman With love', lw = doc.getTextWidth(label);
      const sx = (W - (lw + 6 + 12)) / 2;
      doc.text(label, sx, H - 22); heart(doc, sx + lw + 6, H - 31, 12);
      doc.setFont('helvetica', 'normal'); doc.setFontSize(9); doc.setTextColor(...GRAY);
      doc.text(`Page ${p} of ${n}`, W - M, H - 22, { align: 'right' });
    }
    return doc;
  }

  async function downloadPdf(btn) {
    const cfg = BANKS[bank];
    const label = btn.querySelector('.pdf-label');
    const orig = label.textContent;
    btn.disabled = true; label.textContent = 'Preparing PDF…';
    try {
      const [res, logo] = await Promise.all([fetch(cfg.path), toDataURL('../icons/icon-192x192.png').catch(() => null)]);
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const json = await res.json();
      const qs = Array.isArray(json) ? json : json.questions;
      if (!Array.isArray(qs) || !qs.length) throw new Error('No questions');
      const doc = await buildPdf(cfg.name + (cfg.label ? ' - ' + cfg.label : ''), qs, logo);
      doc.save(cfg.name.replace(/[^\w]+/g, '-').replace(/^-|-$/g, '') + '-Questions.pdf');
      showToast('PDF downloaded', 'success', 1500);
    } catch (e) {
      console.error(e); showToast('Could not create PDF', 'warning', 2000);
    } finally { btn.disabled = false; label.textContent = orig; }
  }

  const btn = document.getElementById('pdfBtn');
  if (btn) btn.addEventListener('click', () => downloadPdf(btn));
})();
