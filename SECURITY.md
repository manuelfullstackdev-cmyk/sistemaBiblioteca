# Seguridad

## Alcance

Bibliocore LSP es una consola de demostración sin backend ni autenticación real. El cambio de perfil SSO es una simulación de producto y no debe usarse como control de acceso en producción.

## Reporte

Para vulnerabilidades, abre un aviso privado o escribe a `security@bibliocore.example` con: versión, ruta, escenario (`?state=…`), navegador, pasos y evidencia. No publiques datos de usuarios reales.

## Controles presentes

- Validación nativa de formularios (`required`, `pattern`, `minlength`, `type`).
- Guardas runtime del sobre del API (`assertApiEnvelope`) en modo live.
- Estado de error con reintento y mensajes sin trazas internas.
- Datos demo ficticios; no se almacenan credenciales ni secretos.
- `localStorage` solo guarda el estado de la demo; el botón «Restaurar demo» lo restablece.

## Riesgos conocidos

- No hay autenticación ni autorización de servidor; el RBAC es de interfaz.
- El modo live está limitado a la sesión hasta migrar cada método.
- Las exportaciones SAR contienen datos ficticios de la demo.

## Dependencias

Las versiones están fijadas en `package-lock.json`; ejecuta `npm audit` antes de publicar. Los avisos de licencia están en `THIRD_PARTY_NOTICES.md`.
