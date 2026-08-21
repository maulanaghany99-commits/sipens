import { useMemo } from 'react';
import { computeAHP } from '../utils/ahp';
import { calculateVStats, classifyPerformance, computeWP } from '../utils/wp';
import Badge from '../components/ui/Badge';
import Card from '../components/ui/Card';
import PageHeader from '../components/ui/PageHeader';

const MATRIX = [[1, 3, 5], [1 / 3, 1, 2], [1 / 5, 1 / 2, 1]];
const CRITERIA = [
  { id: 'c1', name: 'Penjualan', type: 'benefit' },
  { id: 'c2', name: 'Kehadiran', type: 'benefit' },
  { id: 'c3', name: 'Komplain', type: 'cost' },
];
const ALTERNATIVES = [
  { id: 's1', name: 'Andi', employeeId: 'S001', scores: [90, 95, 2] },
  { id: 's2', name: 'Budi', employeeId: 'S002', scores: [85, 90, 3] },
  { id: 's3', name: 'Citra', employeeId: 'S003', scores: [80, 88, 1] },
];
const TOLERANCE = 1e-6;

function refNormalize(matrix) {
  const sums = matrix[0].map((_, col) => matrix.reduce((sum, row) => sum + row[col], 0));
  return matrix.map((row) => row.map((value, col) => value / sums[col]));
}
function refWeights(normalized) {
  return normalized.map((row) => row.reduce((sum, value) => sum + value, 0) / row.length);
}
function refConsistency(matrix, weights) {
  const lambda = matrix.reduce((sum, row, i) => sum + row.reduce((rowSum, value, j) => rowSum + value * weights[j], 0) / weights[i], 0) / matrix.length;
  const ci = (lambda - matrix.length) / (matrix.length - 1);
  const cr = ci / 0.58;
  return { lambda, ci, cr, consistent: cr <= 0.1 };
}
function refS(scores, weights, types) {
  return scores.reduce((product, score, i) => product * (types[i] === 'cost' ? score ** -weights[i] : score ** weights[i]), 1);
}
function close(a, b) { return Math.abs(a - b) <= TOLERANCE; }
function equalArray(a, b) { return a.length === b.length && a.every((value, i) => close(value, b[i])); }

export default function Testing() {
  const report = useMemo(() => {
    const systemAHP = computeAHP(MATRIX);
    const normalized = refNormalize(MATRIX);
    const weights = refWeights(normalized);
    const consistency = refConsistency(MATRIX, weights);
    const systemWP = computeWP(ALTERNATIVES, CRITERIA, systemAHP.weights);
    const types = CRITERIA.map((criterion) => criterion.type);
    const manualS = ALTERNATIVES.map((alternative) => refS(alternative.scores, weights, types));
    const manualV = manualS.map((value) => value / manualS.reduce((sum, item) => sum + item, 0));
    const stats = calculateVStats(manualV);
    const systemClasses = systemWP.results.sort((a, b) => a.rank - b.rank).map((row) => classifyPerformance(row.vValue, calculateVStats(systemWP.results.map((item) => item.vValue))));
    const manualClasses = [...manualV].sort((a, b) => b - a).map((value) => value < stats.mean ? 'kurang_baik' : value < stats.mean + stats.stdDev ? 'baik' : 'sangat_baik');
    const cases = [
      ['Normalisasi matriks perbandingan AHP', 'Matriks 3 x 3', normalized, systemAHP.normalizedMatrix, equalMatrix(normalized, systemAHP.normalizedMatrix)],
      ['Bobot prioritas kriteria', 'Rata-rata baris', weights, systemAHP.weights, equalArray(weights, systemAHP.weights)],
      ['Uji konsistensi AHP', 'lambda max, CI, CR', consistency, { lambda: systemAHP.lambdaMax, ci: systemAHP.ci, cr: systemAHP.cr, consistent: systemAHP.isConsistent }, close(consistency.lambda, systemAHP.lambdaMax) && close(consistency.ci, systemAHP.ci) && close(consistency.cr, systemAHP.cr) && consistency.consistent === systemAHP.isConsistent],
      ['Perhitungan nilai S (WP)', '3 sales; benefit + cost', manualS, systemWP.results.sort((a, b) => a.id.localeCompare(b.id)).map((row) => row.sValue), equalArray(manualS, systemWP.results.sort((a, b) => a.id.localeCompare(b.id)).map((row) => row.sValue))],
      ['Perhitungan nilai V', 'Normalisasi S; total 100%', manualV, ALTERNATIVES.map((alternative) => systemWP.results.find((row) => row.id === alternative.id).vValue), equalArray(manualV, ALTERNATIVES.map((alternative) => systemWP.results.find((row) => row.id === alternative.id).vValue)) && close(manualV.reduce((sum, value) => sum + value, 0), 1)],
      ['Perankingan alternatif', 'Urut V terbesar ke terkecil', ALTERNATIVES.slice().sort((a, b) => manualV[ALTERNATIVES.indexOf(b)] - manualV[ALTERNATIVES.indexOf(a)]).map((item) => item.id), systemWP.results.sort((a, b) => a.rank - b.rank).map((item) => item.id), JSON.stringify(ALTERNATIVES.slice().sort((a, b) => manualV[ALTERNATIVES.indexOf(b)] - manualV[ALTERNATIVES.indexOf(a)]).map((item) => item.id)) === JSON.stringify(systemWP.results.sort((a, b) => a.rank - b.rank).map((item) => item.id))],
      ['Klasifikasi catatan performa', 'Mean + standar deviasi populasi', manualClasses, systemClasses, JSON.stringify(manualClasses) === JSON.stringify(systemClasses)],
    ];
    return cases;
  }, []);
  const valid = report.filter((item) => item[4]).length;

  return <div className="space-y-5 sm:space-y-6">
    <PageHeader title="Pengujian Sistem" description="Black-box testing perhitungan AHP dan WP dengan data uji tetap." />
    <Card><p className="text-lg font-bold text-slate-900">{valid} dari {report.length} test case valid</p><p className="text-sm text-slate-500 mt-1">Toleransi perbandingan numerik: {TOLERANCE}</p></Card>
    <Card className="overflow-hidden p-0">
      <div className="overflow-x-auto"><table className="w-full min-w-[900px] text-sm"><thead><tr className="bg-slate-900 text-white text-left"><th className="p-3">Logic Perhitungan</th><th className="p-3">Data Input</th><th className="p-3">Hasil Manual</th><th className="p-3">Hasil Sistem</th><th className="p-3">Status</th></tr></thead><tbody>
        {report.map(([logic, input, manual, system, isValid]) => <tr key={logic} className="border-b border-slate-100 align-top"><td className="p-3 font-semibold text-slate-800">{logic}</td><td className="p-3 text-slate-600">{input}</td><td className="p-3 font-mono text-xs whitespace-pre-wrap">{formatResult(manual)}</td><td className="p-3 font-mono text-xs whitespace-pre-wrap">{formatResult(system)}</td><td className="p-3"><Badge variant={isValid ? 'benefit' : 'poor'}>{isValid ? 'Valid' : 'Tidak Valid'}</Badge></td></tr>)}
      </tbody></table></div>
    </Card>
  </div>;
}

function equalMatrix(a, b) { return a.length === b.length && a.every((row, i) => equalArray(row, b[i])); }
function formatResult(value) { return typeof value === 'object' ? JSON.stringify(value, (_, item) => typeof item === 'number' ? Number(item.toFixed(8)) : item) : String(value); }
