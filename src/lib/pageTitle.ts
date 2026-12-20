const SITE_NAME = 'Chess Profile';

export function pageTitle(section?: string, subject?: string) {
  const parts = [subject?.trim(), section?.trim()].filter(Boolean);

  return parts.length ? `${parts.join(' · ')} | ${SITE_NAME}` : SITE_NAME;
}
