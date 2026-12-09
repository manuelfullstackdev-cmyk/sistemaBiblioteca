import { COURSE_STATUS, MODULES } from '../../domain/constants';
import type { CourseReserve } from '../../domain/types';
import { showToast } from '../components';
import { tpl } from '../templates';
import { on, type ModuleDefinition } from './shared';

export const reservasModule: ModuleDefinition = {
  id: 'reservas_academicas',
  async render(ctx) {
    const result = await ctx.api.courses();
    const courses = result.data.courses;
    const savings = courses.reduce((sum, course) => sum + course.unitCost * course.students, 0);

    return tpl('reservas_academicas', {
      index: MODULES.reservas_academicas.index,
      eyebrow: MODULES.reservas_academicas.eyebrow,
      title: MODULES.reservas_academicas.title,
      kpis: [
        { label: 'CURSOS VINCULADOS', value: courses.length, helper: 'LTI 1.3 activo' },
        { label: 'ESTUDIANTES ALCANZADOS', value: courses.reduce((sum, course) => sum + course.students, 0), helper: 'Matrícula cubierta' },
        { label: 'AHORRO ESTIMADO', value: new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 }).format(savings), helper: 'Frente a compra individual' },
        { label: 'CURSOS ACTIVOS', value: courses.filter((course) => course.status === COURSE_STATUS.Activo).length, helper: 'Con reserva vigente' },
      ],
      cursos: courses.map((course) => ({
        ...course,
        ahorro: course.unitCost * course.students,
        activo: course.status === COURSE_STATUS.Activo,
      })),
    });
  },
  mount(root, ctx) {
    on(root, '[data-action="new-course"]', 'click', () => {
      const modal = document.getElementById('course-modal');
      const bootstrap = (window as unknown as { bootstrap?: { Modal: { getOrCreateInstance(el: Element): { show(): void } } } }).bootstrap;
      if (modal && bootstrap) bootstrap.Modal.getOrCreateInstance(modal).show();
    });

    on(root, '[data-action="cycle-access"]', 'click', async (_event, element) => {
      try {
        const course = await ctx.api.cycleCourse(element.dataset.course ?? '');
        showToast(`Curso ${course.data.code}: ${course.data.accessMode}.`, 'success');
        await ctx.refresh();
      } catch (error) {
        showToast(error instanceof Error ? error.message : 'No se pudo cambiar el acceso.', 'error');
      }
    });

    const form = root.querySelector<HTMLFormElement>('#course-form');
    form?.addEventListener('submit', async (event) => {
      event.preventDefault();
      if (!form.checkValidity()) {
        form.classList.add('was-validated');
        form.querySelector<HTMLElement>(':invalid')?.focus();
        return;
      }
      const data = new FormData(form);
      try {
        const course = await ctx.api.addCourse({
          code: String(data.get('code')),
          course: String(data.get('course')),
          instructor: String(data.get('instructor')),
          students: Number(data.get('students')),
          lti: String(data.get('lti')),
          materialTitle: String(data.get('materialTitle')),
          accessMode: String(data.get('accessMode')) as CourseReserve['accessMode'],
          unitCost: Number(data.get('unitCost')),
        });
        showToast(`Curso ${course.data.code} vinculado a la bibliografía.`, 'success');
        const modal = document.getElementById('course-modal');
        const bootstrap = (window as unknown as { bootstrap?: { Modal: { getInstance(el: Element): { hide(): void } | null } } }).bootstrap;
        if (modal && bootstrap) bootstrap.Modal.getInstance(modal)?.hide();
        await ctx.refresh();
      } catch (error) {
        showToast(error instanceof Error ? error.message : 'No se pudo vincular el curso.', 'error');
      }
    });
  },
};

