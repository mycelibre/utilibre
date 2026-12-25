// Saved-work services covered by the native selector. FreshRSS and temporary
// services have separate policies. See deployment/storagebox/RETENTION.md.
export const localExpiryNotice = {
  en: 'Automatic local backup deletion is paused while we verify recovery copies. Deleted data can remain in backups beyond the usual 31 days. We cannot give a firm deletion date during this pause.',
  es: 'Pausamos el borrado automático de respaldos locales mientras verificamos las copias de recuperación. Los datos que borrés pueden quedar en los respaldos más de los 31 días habituales. Durante la pausa no podemos darte una fecha de eliminación definitiva.',
};

export const savedWorkBackupNotice = {
  en: localExpiryNotice.en + ' Our usual limits are 14 days for local copies and 28 days for encrypted off-site copies.',
  es: localExpiryNotice.es + ' Los plazos habituales son de 14 días para las copias locales y de 28 días para las copias externas cifradas.',
};
