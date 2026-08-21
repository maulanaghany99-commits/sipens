import { jsPDF } from 'jspdf';
import { APP_NAME, APP_TAGLINE } from '../config/app';

const PAGE_WIDTH = 210;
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

export function exportWPResultPDF({ period, periodLabel, results, bestSales, source = 'wp-result', savedAt }) {
  const doc = new jsPDF({ format: 'a4', unit: 'mm' });
  const rows = [...(results ?? [])].sort((a, b) => (a.rank ?? Infinity) - (b.rank ?? Infinity));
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
    ['Jumlah sales', fmtNum(rows.length, 0)],
    ['Terbaik', best ? `${safeText(best.name)} (${safeText(best.employeeId)})` : '—'],
    ['Nilai V terbaik', fmtPercent(best?.vValue)],
  ];
  if (source === 'history') summaryRows.push(['Disimpan pada', formatSavedAt(savedAt)]);
  while (summaryRows.length < 5) summaryRows.push(['—', '—']);

  const emptyPanelRows = Array.from({ length: 5 }, () => ['', '']);
  drawPanel(doc, MARGIN, PANEL_Y, 'RINGKASAN PERIODE', summaryRows);
  drawPanel(doc, MARGIN + PANEL_WIDTH + PANEL_GAP, PANEL_Y, '', emptyPanelRows);

  const safeName = APP_NAME.replace(/\s+/g, '-');
  const kind = source === 'history' ? 'Riwayat' : 'Hasil';
  doc.save(`${safeName}-Laporan-${kind}-${safeText(period, 'periode')}.pdf`);
}
