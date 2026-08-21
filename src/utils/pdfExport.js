import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { APP_NAME, APP_TAGLINE } from '../config/app';
import { calculateVStats, classifyPerformance, PERFORMANCE_META } from './wp';

const PAGE_WIDTH = 210;
const PAGE_HEIGHT = 297;
const MARGIN = 14;
const CONTENT_WIDTH = PAGE_WIDTH - (MARGIN * 2);
const NAVY = [15, 45, 78];
const LIGHT_BORDER = [210, 216, 224];
const MUTED = [100, 109, 120];
const CARD_GAP = 4;
const CARD_WIDTH = (CONTENT_WIDTH - (CARD_GAP * 3)) / 4;
const PANEL_GAP = 6;
const PANEL_WIDTH = (CONTENT_WIDTH - PANEL_GAP) / 2;
const KPI_Y = 38;
const KPI_HEIGHT = 20;
const PANEL_Y = KPI_Y + KPI_HEIGHT + 8;
const PANEL_HEIGHT = 76;
const TABLE_TOP_MARGIN = 24;
const TABLE_BOTTOM_MARGIN = 16;

function fmtNum(value, decimals = 4) {
  const number = Number(value);
  return value === null || value === undefined || !Number.isFinite(number) ? '—' : number.toFixed(decimals);
}

function fmtPercent(value) {
  const number = Number(value);
  return value === null || value === undefined || !Number.isFinite(number) ? '—' : `${(number * 100).toFixed(2)}%`;
}

function safeText(value, fallback = '—') {
  return value === null || value === undefined || value === '' ? fallback : String(value);
}

function formatSavedAt(value) {
  if (!value || Number.isNaN(new Date(value).getTime())) return '—';
  return new Date(value).toLocaleDateString('id-ID', {
    weekday: 'long', day: 'numeric', month: 'long', year: 'numeric',
  });
}

function truncate(doc, value, maxWidth) {
  const lines = doc.splitTextToSize(safeText(value), maxWidth);
  return lines[0] ?? '—';
}

function drawKpiCard(doc, x, label, value) {
  doc.setDrawColor(...LIGHT_BORDER);
  doc.setLineWidth(0.25);
  doc.rect(x, KPI_Y, CARD_WIDTH, KPI_HEIGHT);
  doc.setTextColor(...MUTED);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.5);
  doc.text(label, x + 3, KPI_Y + 6);
  doc.setTextColor(...NAVY);
  doc.setFontSize(10);
  doc.text(truncate(doc, value, CARD_WIDTH - 6), x + 3, KPI_Y + 14);
}

function drawPanel(doc, x, y, title, rows) {
  const headerHeight = 10;
  const rowHeight = (PANEL_HEIGHT - headerHeight) / rows.length;
  doc.setDrawColor(...LIGHT_BORDER);
  doc.setLineWidth(0.25);
  doc.rect(x, y, PANEL_WIDTH, PANEL_HEIGHT);
  doc.setFillColor(...NAVY);
  doc.rect(x, y, PANEL_WIDTH, headerHeight, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.text(title, x + 4, y + 6.5);

  rows.forEach(([label, value], index) => {
    const rowY = y + headerHeight + (index * rowHeight);
    if (index > 0) doc.line(x, rowY, x + PANEL_WIDTH, rowY);
    doc.setTextColor(...MUTED);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.8);
    doc.text(label, x + 3, rowY + (rowHeight / 2) + 1.5);
    doc.setTextColor(35, 43, 52);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.2);
    doc.text(truncate(doc, value, PANEL_WIDTH - 49), x + 47, rowY + (rowHeight / 2) + 1.5);
  });
  return y + PANEL_HEIGHT;
}

function drawFooter(doc, pageNumber) {
  doc.setDrawColor(...LIGHT_BORDER);
  doc.setLineWidth(0.2);
  doc.line(MARGIN, PAGE_HEIGHT - 12, PAGE_WIDTH - MARGIN, PAGE_HEIGHT - 12);
  doc.setTextColor(...MUTED);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.text(`Halaman ${pageNumber} dari ${doc.internal.getNumberOfPages()}`, PAGE_WIDTH - MARGIN, PAGE_HEIGHT - 6, { align: 'right' });
}

function drawContinuationHeader(doc) {
  doc.setTextColor(...NAVY);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.text(APP_NAME, MARGIN, 10);
  doc.setDrawColor(...LIGHT_BORDER);
  doc.line(MARGIN, 13, PAGE_WIDTH - MARGIN, 13);
}

export function exportWPResultPDF({ period, periodLabel, results, bestSales, source = 'wp-result', savedAt, ahpMeta }) {
  const doc = new jsPDF({ format: 'a4', unit: 'mm' });
  const rows = [...(results ?? [])].sort((a, b) => (a.rank ?? Infinity) - (b.rank ?? Infinity));
  const stats = calculateVStats(rows.map((row) => row.vValue));
  const best = bestSales ?? rows[0] ?? null;
  const reportTitle = source === 'history' ? 'Laporan Riwayat Hasil Penilaian' : 'Laporan Hasil Penilaian (WP)';
  const periodText = safeText(periodLabel ?? period);

  doc.setFillColor(...NAVY);
  doc.rect(0, 0, PAGE_WIDTH, 30, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.text(APP_NAME, MARGIN, 10);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.text(APP_TAGLINE, MARGIN, 16);
  doc.setDrawColor(255, 255, 255);
  doc.setLineWidth(0.2);
  doc.line(MARGIN, 19, PAGE_WIDTH - MARGIN, 19);
  doc.setFontSize(8.5);
  doc.text(reportTitle, MARGIN, 26);
  doc.text(periodText, PAGE_WIDTH - MARGIN, 26, { align: 'right' });

  const kpis = [
    ['JUMLAH SALES', fmtNum(rows.length, 0)],
    ['SALES TERBAIK', best?.name ?? '—'],
    ['NILAI TERBAIK', fmtPercent(best?.vValue)],
    ['PERIODE', periodText],
  ];
  kpis.forEach(([label, value], index) => drawKpiCard(doc, MARGIN + (index * (CARD_WIDTH + CARD_GAP)), label, value));

  const summaryRows = [
    ['Periode', `${periodText} (${safeText(period)})`],
    ['Metode', 'Weighted Product (WP)'],
    ['Jumlah sales', fmtNum(rows.length, 0)],
    ['Terbaik', best ? `${safeText(best.name)} (${safeText(best.employeeId)})` : '—'],
    ['Nilai V terbaik', fmtPercent(best?.vValue)],
  ];
  if (source === 'history') summaryRows.push(['Disimpan pada', formatSavedAt(savedAt)]);
  while (summaryRows.length < 5) summaryRows.push(['—', '—']);

  const consistencyRows = [
    ['lambda max', ahpMeta ? fmtNum(ahpMeta.lambda_max) : 'Tidak tersedia untuk periode ini'],
    ['Consistency Index', ahpMeta ? fmtNum(ahpMeta.ci) : 'Tidak tersedia untuk periode ini'],
    ['Consistency Ratio', ahpMeta ? fmtNum(ahpMeta.cr) : 'Tidak tersedia untuk periode ini'],
    ['Status', ahpMeta ? (ahpMeta.is_consistent ? 'Konsisten CR<=0.1' : 'Tidak konsisten') : 'Tidak tersedia untuk periode ini'],
    ['Sumber', ahpMeta ? 'Metadata AHP tersimpan' : 'Tidak tersedia untuk periode ini'],
  ];
  const leftFinalY = drawPanel(doc, MARGIN, PANEL_Y, 'RINGKASAN PERIODE', summaryRows);
  const rightFinalY = drawPanel(doc, MARGIN + PANEL_WIDTH + PANEL_GAP, PANEL_Y, 'KONSISTENSI AHP', consistencyRows);
  const rankingTitleY = Math.max(leftFinalY, rightFinalY) + 8;

  doc.setTextColor(...NAVY);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text('TABEL RANKING LENGKAP', MARGIN, rankingTitleY);

  autoTable(doc, {
    startY: rankingTitleY + 6,
    head: [['#', 'Nama', 'ID Karyawan', 'Total', 'Nilai (%)', 'Catatan']],
    body: rows.map((row) => {
      const category = classifyPerformance(row.vValue, stats);
      return [safeText(row.rank), safeText(row.name), safeText(row.employeeId), fmtNum(row.sValue), fmtPercent(row.vValue), PERFORMANCE_META[category]?.label ?? '—'];
    }),
    margin: { left: MARGIN, right: MARGIN, top: TABLE_TOP_MARGIN, bottom: TABLE_BOTTOM_MARGIN },
    showHead: 'everyPage',
    pageBreak: 'auto',
    theme: 'grid',
    styles: { font: 'helvetica', fontSize: 8, cellPadding: 2.2, lineColor: LIGHT_BORDER, lineWidth: 0.2 },
    headStyles: { fillColor: NAVY, textColor: 255, fontStyle: 'bold' },
    columnStyles: { 0: { halign: 'center', fontStyle: 'bold', cellWidth: 10 }, 3: { halign: 'right' }, 4: { halign: 'right', fontStyle: 'bold' }, 5: { fontStyle: 'bold' } },
    alternateRowStyles: { fillColor: [248, 250, 252] },
    didParseCell: (data) => {
      if (data.section !== 'body') return;
      const row = rows[data.row.index];
      if (row?.rank === 1) data.cell.styles.fillColor = [255, 247, 204];
      if (data.column.index === 5) {
        const category = classifyPerformance(row?.vValue, stats);
        data.cell.styles.textColor = category === 'kurang_baik' ? [185, 28, 28] : category === 'baik' ? [29, 78, 216] : [146, 64, 14];
      }
    },
    didDrawPage: (data) => {
      if (data.pageNumber > 1) drawContinuationHeader(doc);
      drawFooter(doc, data.pageNumber);
    },
  });

  const safeName = APP_NAME.replace(/\s+/g, '-');
  const kind = source === 'history' ? 'Riwayat' : 'Hasil';
  doc.save(`${safeName}-Laporan-${kind}-${safeText(period, 'periode')}.pdf`);
}
