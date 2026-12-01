export const SERVICES = {
  web_development: {
    label: "Desarrollo web y landing pages",
    short: "Web / landing",
  },
  app_development: {
    label: "Aplicaciones web y móviles",
    short: "App",
  },
  ui_ux_redesign: {
    label: "Diseño web, UI/UX y rediseño",
    short: "Rediseño UI/UX",
  },
  maintenance: {
    label: "Mantenimiento y mejora web",
    short: "Mantenimiento",
  },
} as const;

export type ServiceId = keyof typeof SERVICES;
export const SERVICE_IDS = Object.keys(SERVICES) as ServiceId[];
