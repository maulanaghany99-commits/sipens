import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { APP_NAME, APP_TAGLINE } from '../config/app';
import { calculateVStats, classifyPerformance, PERFORMANCE_META } from './wp';

const NAVY = [15, 45, 78];
const LIGHT_BORDER = [210, 216, 224];

function formatSavedAt(value) {
  return value ? new Date(value).toLocaleDateString('id-ID', {
    weekday: 'long', day: 'numeric', month: 'long', year: 'numeric',
  }) : '';
}

function ensureSpace(doc, y, needed) {
  if (y + needed > 275) {
    doc.addPage();
    return 24;
  }
  return y;
}

function sectionTitle(doc, title, y) {
  y = ensureSpace(doc, y, 16);
  doc.setFillColor(...NAVY);
  doc.rect(14, y - 4, 3, 8, 'F');
  doc.setTextColor(...NAVY);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text(title.toUpperCase(), 20, y + 2);
  return y + 10;
}

export function exportWPResultPDF({ period, periodLabel, results, bestSales, source = 'wp-result', savedAt, ahpMeta }) {
  const doc = new jsPDF({ format: 'a4', unit: 'mm' });
  const rows = [...(results ?? [])].sort((a, b) => a.rank - b.rank);
  const stats = calculateVStats(rows.map((row) => row.vValue));
  const best = bestSales ?? rows[0];
  const title = source === 'history' ? 'Laporan Riwayat Hasil Penilaian' : 'Laporan Hasil Penilaian (WP)';
  let y = 14;

  doc.setFillColor(...NAVY);
  doc.rect(0, 0, 210, 30, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.text(APP_NAME, 14, 10);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.text(APP_TAGLINE, 14, 16);
  doc.setDrawColor(255, 255, 255);
  doc.setLineWidth(0.2);
  doc.line(14, 19, 196, 19);
  doc.setFontSize(9);
  doc.text(title, 14, 26);
  doc.text(periodLabel ?? period, 196, 26, { align: 'right' });
  y = 40;

  y = sectionTitle(doc, 'Ringkasan', y);
  const summary = [
    ['Periode', `${periodLabel ?? period} (${period})`],
    ['Metode', 'Weighted Product (WP)'],
    ['Jumlah sales dinilai', String(rows.length)],
    ['Sales terbaik', best ? `${best.name} (${best.employeeId})` : '-'],
    ['Nilai V terbaik', best ? `${(best.vValue * 100).toFixed(2)}%` : '-'],
  ];
  if (source === 'history') summary.push(['Disimpan pada', formatSavedAt(savedAt)]);
  autoTable(doc, {
    startY: y, body: summary, theme: 'grid', margin: { left: 14, right: ahpMeta ? 106 : 14 },
    styles: { font: 'helvetica', fontSize: 8.5, cellPadding: 2.5, lineColor: LIGHT_BORDER, lineWidth: 0.2 },
    columnStyles: { 0: { fontStyle: 'bold', cellWidth: 38 }, 1: { cellWidth: 54 } },
  });
  y = doc.lastAutoTable.finalY;

  if (ahpMeta) {
    const x = 108;
    doc.setFillColor(...NAVY); doc.rect(x, y - 27, 3, 8, 'F');
    doc.setTextColor(...NAVY); doc.setFont('helvetica', 'bold'); doc.setFontSize(9);
    doc.text('KONSISTENSI AHP', x + 6, y - 21);
    autoTable(doc, {
      startY: y - 17, body: [
        ['lambda max', Number(ahpMeta.lambda_max).toFixed(4)],
        ['Consistency Index', Number(ahpMeta.ci).toFixed(4)],
        ['Consistency Ratio', Number(ahpMeta.cr).toFixed(4)],
        ['Status', ahpMeta.is_consistent ? 'Konsisten CR<=0.1' : 'Tidak konsisten'],
      ], theme: 'grid', margin: { left: x, right: 14 },
      styles: { fontSize: 8, cellPadding: 2.2, lineColor: LIGHT_BORDER, lineWidth: 0.2 },
      columnStyles: { 0: { fontStyle: 'bold', cellWidth: 34 }, 1: { cellWidth: 50 } },
    });
    y = Math.max(y, doc.lastAutoTable.finalY);
  }

  y = ensureSpace(doc, y + 12, 22);
  y = sectionTitle(doc, 'Tabel Ranking Lengkap', y);
  autoTable(doc, {
    startY: y,
    head: [['#', 'Nama', 'ID Karyawan', 'Total', 'Nilai (%)', 'Catatan']],
    body: rows.map((row) => {
      const meta = PERFORMANCE_META[classifyPerformance(row.vValue, stats)];
      return [row.rank, row.name, row.employeeId, Number(row.sValue).toFixed(4), `${(row.vValue * 100).toFixed(2)}%`, meta.label];
    }),
    margin: { left: 14, right: 14, top: 24, bottom: 16 },
    theme: 'grid',
    styles: { font: 'helvetica', fontSize: 8, cellPadding: 2.2, lineColor: LIGHT_BORDER, lineWidth: 0.2 },
    headStyles: { fillColor: NAVY, textColor: 255, fontStyle: 'bold' },
    columnStyles: { 0: { halign: 'center', fontStyle: 'bold', cellWidth: 10 }, 3: { halign: 'right' }, 4: { halign: 'right', fontStyle: 'bold' }, 5: { fontStyle: 'bold' } },
    alternateRowStyles: { fillColor: [248, 250, 252] },
    didParseCell: (data) => {
      if (data.section === 'body') {
        const row = rows[data.row.index];
        if (row?.rank === 1) data.cell.styles.fillColor = [255, 247, 204];
        if (data.column.index === 5) {
          const key = classifyPerformance(row.vValue, stats);
          data.cell.styles.textColor = key === 'kurang_baik' ? [185, 28, 28] : key === 'baik' ? [29, 78, 216] : [146, 64, 14];
        }
      }
    },
    didDrawPage: (data) => {
      if (data.pageNumber > 1) {
        doc.setTextColor(...NAVY); doc.setFont('helvetica', 'bold'); doc.setFontSize(8);
        doc.text(APP_NAME, 14, 10); doc.setDrawColor(...LIGHT_BORDER); doc.line(14, 13, 196, 13);
      }
      const pageHeight = doc.internal.pageSize.getHeight();
      doc.setDrawColor(...LIGHT_BORDER); doc.line(14, pageHeight - 12, 196, pageHeight - 12);
      doc.setTextColor(90, 98, 108); doc.setFont('helvetica', 'normal'); doc.setFontSize(8);
      doc.text(`Halaman ${data.pageNumber} dari ${doc.internal.getNumberOfPages()}`, 196, pageHeight - 6, { align: 'right' });
    },
  });

  const safeName = APP_NAME.replace(/\s+/g, '-');
  const kind = source === 'history' ? 'Riwayat' : 'Hasil';
  doc.save(`${safeName}-Laporan-${kind}-${period}.pdf`);
}
