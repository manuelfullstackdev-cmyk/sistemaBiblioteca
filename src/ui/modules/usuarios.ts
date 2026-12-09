import { CAPABILITIES, MODULES, PATRON_STATUS, ROLE_OPTIONS, ROLES } from '../../domain/constants';
import { download, progress, showToast, statusTag, tag } from '../components';
import { tpl } from '../templates';
import { on, type ModuleDefinition } from './shared';

export const usuariosModule: ModuleDefinition = {
  id: 'usuarios',
  async render(ctx) {
    const result = await ctx.api.users();
    const patrons = result.data.patrons;
    const matrix = result.data.matrix;
    const tab = ctx.state.subTabs.usuarios ?? 'directory';
    const anonymized = patrons.filter((patron) => patron.gdprAnonymized).length;
    const active = patrons.filter((patron) => patron.status === PATRON_STATUS.Activo).length;
    const blocked = patrons.filter((patron) => patron.status === PATRON_STATUS.Bloqueado).length;

    const matriz = CAPABILITIES.map((capability) => ({
      label: capability.label,
      description: capability.description,
      celdas: ROLE_OPTIONS.map((role) => ({
        role: role.value,
        roleLabel: role.label,
        capability: capability.key,
        checked: matrix[role.value]?.[capability.key] ?? false,
      })),
    }));

    return tpl('usuarios', {
      index: MODULES.usuarios.index,
      eyebrow: MODULES.usuarios.eyebrow,
      title: MODULES.usuarios.title,
      kpis: [
        { label: 'USUARIOS REGISTRADOS', value: patrons.length, helper: 'Directorio consorcial' },
        { label: 'CUENTAS ACTIVAS', value: active, helper: 'Con préstamo habilitado' },
        { label: 'CUENTAS BLOQUEADAS', value: blocked, helper: 'Sanciones o deuda' },
        { label: 'PERFILES ANONIMIZADOS', value: anonymized, helper: 'GDPR / minimización' },
      ],
      tabs: [
        { id: 'directory', label: 'Directorio', active: tab === 'directory' },
        { id: 'rbac', label: 'Matriz RBAC', active: tab === 'rbac' },
        { id: 'gdpr', label: 'GDPR / Privacidad', active: tab === 'gdpr' },
        { id: 'audit', label: 'Auditoría', active: tab === 'audit' },
      ],
      tabDirectory: tab === 'directory',
      tabRbac: tab === 'rbac',
      tabGdpr: tab === 'gdpr',
      tabAudit: tab === 'audit',
      usuarios: patrons.map((patron) => ({
        id: patron.id,
        nombre: `${patron.firstName} ${patron.lastName}`,
        email: patron.email,
        grupo: patron.group,
        sedeTag: tag(patron.branch, 'gray'),
        estadoTag: statusTag(patron.status),
        multa: patron.fines,
        gdprTag: patron.gdprAnonymized ? tag('Anonimizado', 'green') : tag('Datos completos', 'warn'),
        puedeAnonimizar: !patron.gdprAnonymized,
        busqueda: `${patron.firstName} ${patron.lastName} ${patron.id} ${patron.group} ${patron.branch}`.toLowerCase(),
      })),
      roles: ROLE_OPTIONS.map((role) => ({ label: role.label })),
      matriz,
      anonimizados: anonymized,
      totalUsuarios: patrons.length,
      barraGdpr: progress((anonymized / Math.max(1, patrons.length)) * 100, 'ok'),
      logs: result.data.audit.map((entry) => ({
        ...entry,
        levelTag:
          entry.level === 'error'
            ? tag('Error', 'red')
            : entry.level === 'warn'
              ? tag('Aviso', 'warn')
              : tag('Info', 'gray'),
      })),
    });
  },
  mount(root, ctx) {
    root.querySelectorAll<HTMLInputElement>('input[data-role][data-capability]').forEach((input) => {
      input.addEventListener('change', async () => {
        try {
          const enabled = await ctx.api.toggleRbac(
            input.dataset.role as keyof typeof ROLES,
            input.dataset.capability as (typeof CAPABILITIES)[number]['key'],
          );
          showToast(
            `Permiso ${input.dataset.capability} ${enabled.data.enabled ? 'concedido' : 'revocado'}.`,
            'success',
          );
          await ctx.refresh();
        } catch (error) {
          input.checked = !input.checked;
          showToast(error instanceof Error ? error.message : 'No se pudo actualizar el permiso.', 'error');
        }
      });
    });

    const filter = root.querySelector<HTMLInputElement>('#user-filter');
    filter?.addEventListener('input', () => {
      const query = filter.value.trim().toLowerCase();
      root.querySelectorAll<HTMLTableRowElement>('#users-table tbody tr').forEach((row) => {
        row.style.display = (row.dataset.search ?? '').includes(query) ? '' : 'none';
      });
    });

    on(root, '[data-action="anonymize"]', 'click', async (_event, element) => {
      const patronId = element.dataset.patron ?? '';
      try {
        await ctx.api.anonymizePatron(patronId);
        showToast(`Datos personales anonimizados para ${patronId}.`, 'success');
        await ctx.refresh();
      } catch (error) {
        showToast(error instanceof Error ? error.message : 'No se pudo anonimizar el perfil.', 'error');
      }
    });

    on(root, '[data-action="export-sar"]', 'click', (_event, element) => {
      const patronId = element.dataset.patron ?? '';
      const patron = ctx.state.patrons.find((entry) => entry.id === patronId);
      if (!patron) return;
      const payload = {
        generatedAt: new Date().toISOString(),
        subject: patron,
        loans: ctx.state.loans.filter((loan) => loan.patronId === patronId),
        holds: ctx.state.holds.filter((hold) => hold.patronId === patronId),
        audit: ctx.state.auditLogs.filter((log) => log.detail.includes(patronId) || log.actor.includes(patron.firstName)),
      };
      download(`sar_${patronId}.json`, JSON.stringify(payload, null, 2), 'application/json;charset=utf-8');
      showToast(`Solicitud de acceso (SAR) exportada para ${patronId}.`, 'success');
    });

    on(root, '[data-action="gdpr-sweep"]', 'click', async () => {
      try {
        const result = await ctx.api.gdprSweep();
        showToast(
          `Barrido GDPR: ${result.data.patchedLoans} préstamos cerrados y ${result.data.anonymizedPatrons} perfiles.`,
          'success',
        );
        await ctx.refresh();
      } catch (error) {
        showToast(error instanceof Error ? error.message : 'No se pudo ejecutar el barrido.', 'error');
      }
    });
  },
};
