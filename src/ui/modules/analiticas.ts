import Chart from 'chart.js/auto';
import type { AnalyticsPayload } from '../../api/client';
import { MODULES } from '../../domain/constants';
import { download, showToast } from '../components';
import { tpl } from '../templates';
import { type ModuleDefinition } from './shared';

let charts: Chart[] = [];
let payload: AnalyticsPayload | null = null;

const PALETTE = ['#0f62fe', '#6929c4', '#005d5d', '#9f1853', '#8d8d8d'];

export const analiticasModule: ModuleDefinition = {
  id: 'analiticas',
  async render(ctx) {
    const result = await ctx.api.analytics();
    payload = result.data;
    const totalLoans = result.data.branches.reduce((sum, branch) => sum + branch.loans, 0);

    return tpl('analiticas', {
      index: MODULES.analiticas.index,
      eyebrow: MODULES.analiticas.eyebrow,
      title: MODULES.analiticas.title,
      kpis: [
        { label: 'CIRCULACIÓN TOTAL', value: totalLoans, helper: 'Histórico de préstamos' },
        { label: 'PRÉSTAMOS VENCIDOS', value: result.data.kpis.overdueLoans, helper: 'Requieren aviso' },
        { label: 'MULTAS PENDIENTES', value: `${result.data.kpis.finesOutstanding.toFixed(2)} €`, helper: 'Cartera de sanciones' },
        { label: 'OBJETOS DIGITALES', value: result.data.kpis.digitalObjects, helper: 'Repositorio OAIS' },
      ],
      benchmark: result.data.benchmark,
      sedes: result.data.branches.map((branch) => ({
        ...branch,
        share: totalLoans === 0 ? 0 : Math.round((branch.loans / totalLoans) * 100),
        loans: branch.loans,
        items: branch.items,
        patrons: branch.patrons,
      })),
    });
  },
  mount(root, ctx) {
    charts.forEach((chart) => chart.destroy());
    charts = [];
    if (!payload) return;

    const trendCanvas = root.querySelector<HTMLCanvasElement>('#chart-trend');
    if (trendCanvas) {
      charts.push(
        new Chart(trendCanvas, {
          type: 'line',
          data: {
            labels: payload.trend.map((point) => point.month.slice(5)),
            datasets: [
              {
                label: 'Físico',
                data: payload.trend.map((point) => point.physical),
                borderColor: PALETTE[0],
                backgroundColor: 'rgba(15,98,254,0.12)',
                tension: 0.35,
                fill: true,
                pointRadius: 3,
              },
              {
                label: 'Electrónico',
                data: payload.trend.map((point) => point.electronic),
                borderColor: PALETTE[1],
                backgroundColor: 'rgba(105,41,196,0.10)',
                tension: 0.35,
                fill: true,
                pointRadius: 3,
              },
            ],
          },
          options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: { legend: { position: 'bottom', labels: { boxWidth: 12, font: { family: 'IBM Plex Sans' } } } },
            scales: {
              x: { grid: { color: '#e0e0e0' }, ticks: { font: { family: 'IBM Plex Mono', size: 10 } } },
              y: { grid: { color: '#e0e0e0' }, ticks: { font: { family: 'IBM Plex Mono', size: 10 } } },
            },
          },
        }),
      );
    }

    const materialsCanvas = root.querySelector<HTMLCanvasElement>('#chart-materials');
    if (materialsCanvas) {
      charts.push(
        new Chart(materialsCanvas, {
          type: 'doughnut',
          data: {
            labels: payload.materials.map((entry) => entry.material),
            datasets: [{ data: payload.materials.map((entry) => entry.count), backgroundColor: PALETTE, borderWidth: 0 }],
          },
          options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: { legend: { position: 'bottom', labels: { boxWidth: 12, font: { family: 'IBM Plex Sans' } } } },
          },
        }),
      );
    }

    const branchesCanvas = root.querySelector<HTMLCanvasElement>('#chart-branches');
    if (branchesCanvas) {
      charts.push(
        new Chart(branchesCanvas, {
          type: 'bar',
          data: {
            labels: payload.branches.map((branch) => branch.branch),
            datasets: [
              {
                label: 'Préstamos',
                data: payload.branches.map((branch) => branch.loans),
                backgroundColor: PALETTE[0],
              },
            ],
          },
          options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: { legend: { display: false } },
            scales: {
              x: { grid: { display: false }, ticks: { font: { family: 'IBM Plex Mono', size: 10 } } },
              y: { grid: { color: '#e0e0e0' }, ticks: { font: { family: 'IBM Plex Mono', size: 10 } } },
            },
          },
        }),
      );
    }

    const exportButton = root.querySelector<HTMLButtonElement>('[data-action="export-csv"]');
    exportButton?.addEventListener('click', async () => {
      try {
        const csv = await ctx.api.analyticsCsv();
        download('bibliocore_circulacion.csv', csv.data.csv, 'text/csv;charset=utf-8');
        showToast('CSV de circulación descargado.', 'success');
      } catch (error) {
        showToast(error instanceof Error ? error.message : 'No se pudo exportar el CSV.', 'error');
      }
    });
  },
};
