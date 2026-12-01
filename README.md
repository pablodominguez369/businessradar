# Business Radar

PWA instalable en español para descubrir negocios con necesidades digitales y gestionar prospectos comerciales.

Stack: Next.js 16 (App Router) + TypeScript, Tailwind CSS 4 + componentes estilo shadcn/ui, React Hook Form + Zod, TanStack Table, Recharts, Leaflet + OpenStreetMap, Supabase (Postgres, Auth, RLS), Ollama opcional.

## Estado

| Fase | Contenido | Estado |
| --- | --- | --- |
| 1 | Base: auth, activación de colaboradores, esquema + RLS, PWA, layout | ✅ |
| 2 | Búsqueda (OSM), análisis web, puntuación, resultados tabla/tarjetas/mapa | ✅ (fuentes OSM sin probar en vivo) |
| 3 | Ficha, propuestas, CRM, dashboard con gráficos | ✅ |
| 4 | Ajustes, usuarios, exportación CSV/Excel/PDF, copia de seguridad | ✅ |

## Puesta en marcha

### 1. Dependencias

```bash
npm install
```

### 2. Supabase

1. Crea un proyecto en Supabase (plan gratuito).
2. Aplica las migraciones de `supabase/migrations/` en orden:
   - Con la CLI: `npx supabase link --project-ref <ref>` y `npx supabase db push`
   - O pega el archivo en el SQL Editor del panel.
3. **Authentication → Sign In / Providers**: desactiva *Allow new users to sign up*. La app es solo por invitación.
4. **Authentication → URL Configuration**: `Site URL` = URL de la app (en local `http://localhost:3000`) y añade `<URL>/**` a *Redirect URLs*.
5. **Authentication → Emails → SMTP Settings**: configura un SMTP propio (p. ej. Resend o Brevo). Sin él, Supabase no deja editar las plantillas y solo envía correos a miembros de tu organización, así que no podrás invitar colaboradores. Después, en **Emails → Templates → Invite user**, cambia el enlace por:

   ```html
   <a href="{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=invite&next=/activar">Activar mi cuenta</a>
   ```

6. Crea tu usuario administrador: **Authentication → Users → Add user → Create new user** (email + contraseña, marca *Auto Confirm User*). **El primer usuario creado en el proyecto se convierte en admin** automáticamente; el resto serán colaboradores.

### 3. Variables de entorno

```bash
cp .env.example .env.local
```

| Variable | Dónde | Notas |
| --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Cliente y servidor | Project Settings → API |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Cliente y servidor | Clave `sb_publishable_...` (o la `anon` antigua) |
| `SUPABASE_SECRET_KEY` | **Solo servidor** | Clave `sb_secret_...` (o la `service_role` antigua). Nunca con prefijo `NEXT_PUBLIC_` |
| `NEXT_PUBLIC_SITE_URL` | Cliente y servidor | URL pública, usada en las invitaciones |
| `OSM_CONTACT_EMAIL` | Servidor | Contacto en el User-Agent hacia OpenStreetMap (lo exige su política) |
| `GEMINI_API_KEY` | **Solo servidor** | Clave gratuita de Google AI Studio (https://aistudio.google.com/apikey) para el análisis profundo y la simulación web. Márcala como *Secret* |
| `GEMINI_MODEL` | Servidor (opcional) | Modelo de Gemini. Por defecto `gemini-3.8-flash`. Si está saturado (503) o no existe, la app reintenta y luego prueba sola otros modelos Flash que tu clave tenga disponibles (los consulta a Google). Si Gemini sigue sin responder y Cloudflare está configurado, los textos se generan con Llama 3.3 en Cloudflare Workers AI |
| `GEMINI_DAILY_LIMIT` | Servidor (opcional) | Tope diario de peticiones a la IA que se permite la app (por defecto 200) |
| `CLOUDFLARE_ACCOUNT_ID` | **Solo servidor** | ID de tu cuenta gratuita de Cloudflare. Activa la generación de fotos con IA (Workers AI, modelo flux-1-schnell) |
| `CLOUDFLARE_AI_TOKEN` | **Solo servidor** | API token de Cloudflare con permiso *Workers AI*. Márcalo como *Secret* |
| `AI_IMAGES_DAILY_LIMIT` | Servidor (opcional) | Tope diario de fotos generadas (por defecto 120, dentro de los 10.000 neurons/día gratis) |
| `GOOGLE_PLACES_API_KEY` | **Solo servidor** | Clave de Google Cloud con *Places API (New)* activada. Saca las fotos de la ficha de Google Maps del negocio para la vista previa. Requiere cuenta de facturación; restringe la clave a Places API (New). Márcala como *Secret* |
| `GOOGLE_PLACES_DAILY_LIMIT` | Servidor (opcional) | Tope diario de llamadas a Google Places (por defecto 150). Google solo permite guardar el ID del lugar: las fotos se descargan al dibujar la vista previa y no se almacenan |

### 4. Desarrollo

```bash
npm run dev
```

El service worker solo se registra en producción (`npm run build && npm start`).

Comprobaciones:

```bash
npm run lint
npm run typecheck
npm test
```

### IA local (opcional, Ollama)

La app llama a Ollama **desde el navegador** de quien redacta la propuesta, nunca desde el servidor. En ese equipo:

```bash
ollama pull llama3.1:8b
OLLAMA_ORIGINS="https://tu-dominio.vercel.app,http://localhost:3000" ollama serve
```

Después, en **Ajustes → IA local**, activa la opción, indica la URL (`http://localhost:11434`) y el modelo, y pulsa *Probar conexión*. Algunos navegadores (Chrome) pueden bloquear peticiones de una web pública a `localhost` (Private Network Access); si ocurre, la propuesta se genera con plantillas y reglas.

### Exportación y copia de seguridad

- CSV (separador `;`, UTF-8 con BOM para Excel) y Excel: `/api/export?format=csv|xlsx&scope=all|saved|list:<id>|search:<id>`.
- PDF: se genera en el navegador con gráficos vectoriales, tabla resumen y una ficha por empresa.
- Copia de seguridad JSON: todas las tablas visibles para tu cuenta (el administrador incluye perfiles y consumo de fuentes). Todo pasa por RLS.
- `exceljs` arrastra un aviso moderado de `npm audit` sobre `uuid`; no afecta a este uso (no se generan UUID con buffers externos).

### 5. Vercel

Importa el repositorio en Vercel, añade las mismas variables de entorno (marca `SUPABASE_SECRET_KEY` como *Sensitive*) y actualiza `Site URL` / *Redirect URLs* en Supabase con el dominio de Vercel.

### 6. Base de negocios de OpenStreetMap (importación mensual)

La búsqueda lee los negocios de la tabla `osm_pois`, que rellena el workflow `.github/workflows/import-osm-pois.yml`:

1. Descarga el extracto `europe/spain/andalucia` de Geofabrik.
2. Con `osmium` se queda con los elementos `amenity`, `shop`, `tourism`, `office`, `healthcare`, `craft` y algunos `leisure`.
3. `scripts/import-osm-pois.mjs` los inserta con nombre en Supabase y borra los que ya no existen (solo si la importación trae al menos 5.000 filas).

Configuración (una vez): en GitHub, *Settings → Secrets and variables → Actions*, crea los secretos `SUPABASE_URL` y `SUPABASE_SECRET_KEY`. Se ejecuta el día 5 de cada mes y también a mano desde *Actions → Import OSM businesses → Run workflow* (una vez fusionado en `main`). Para otra región cambia `OSM_REGION` por la ruta de Geofabrik (por ejemplo `europe/spain`) y `COVERAGE_BBOX` en `src/lib/search/pipeline.ts`.

Las tablas `osm_pois` y `osm_import_runs` tienen RLS sin políticas: solo el servidor (clave secreta) las lee.

### 7. IA: análisis profundo y simulación web (Gemini, plan gratuito)

- **Análisis profundo**: en la ficha (botón *Analizar con IA*), en Resultados (botón *Análisis profundo con IA*, los 10 mejores) o marcando la casilla al buscar. La IA lee la portada de su web y los datos públicos y devuelve diagnóstico, problemas (hecho/indicio), servicios a ofrecer, argumentos y preguntas.
- **Simulación de web**: en *Propuesta comercial → Simular web con IA*. Se extraen logo, colores (la IA los lee del logo) y fotos de la web del negocio; si solo tiene redes sociales, se suben a mano (Facebook e Instagram prohíben la lectura automatizada). La IA solo escribe los textos: la maqueta es una plantilla de la app con los textos escapados, se previsualiza en un iframe sin scripts y se descarga como HTML.
- **Privacidad**: en el plan gratuito Google puede usar lo enviado para mejorar sus productos. Solo se envían datos públicos del negocio; nunca notas, etapas ni historial del CRM.
- Las imágenes subidas van a un bucket privado (`brand-assets`) y se sirven con URLs firmadas de 1 hora.

## Seguridad

- **RLS activado en todas las tablas.** Los permisos por lista y su caducidad se aplican en la base de datos (`can_view_company`, `can_edit_company`, `list_access`).
- **Puntuación no editable**: el rol `authenticated` solo puede actualizar columnas CRM de `companies` (permisos por columna). Las inserciones y la puntuación las hace el servidor.
- **Rol y activación**: los usuarios solo pueden editar su `full_name`; el cambio de rol lo hace el servidor tras comprobar que quien llama es admin.
- `SUPABASE_SECRET_KEY` solo se importa en `src/lib/supabase/admin.ts`, marcado con `server-only`: si algún componente de cliente lo importa, el build falla.
- Las invitaciones usan `auth.admin.inviteUserByEmail` desde `POST /api/admin/users` (solo admins).

## Modelo de permisos

- Cada prospecto pertenece a quien lo encontró.
- Los administradores ven y editan todo.
- Los colaboradores ven los prospectos de las listas compartidas con ellos (`view`) y pueden actualizar etapas y notas si tienen permiso `edit`.
- Si una lista tiene `expires_at` y ha caducado, sus miembros pierden el acceso; el propietario y los admins la siguen viendo para renovarla o borrarla.

## Límites de los planes gratuitos (revisar periódicamente: pueden cambiar)

| Servicio | Límite relevante | Dónde comprobarlo |
| --- | --- | --- |
| Supabase Free | 2 proyectos activos por organización; los proyectos se pausan tras un periodo de inactividad; cuotas de base de datos, almacenamiento y MAU limitadas | https://supabase.com/pricing |
| Supabase Auth (SMTP incluido) | Límite muy bajo de emails por hora, pensado para pruebas. Para invitar a varios colaboradores configura un SMTP propio | https://supabase.com/docs/guides/auth/auth-smtp |
| Vercel Hobby | Uso personal y **no comercial**; límites de duración de funciones y de ancho de banda | https://vercel.com/docs/limits |
| OSM Nominatim | Máximo 1 petición por segundo, User-Agent identificativo, sin uso masivo | https://operations.osmfoundation.org/policies/nominatim/ |
| Extractos de Geofabrik (OSM) | Descarga mensual del extracto regional; datos bajo licencia ODbL con atribución | https://download.geofabrik.de/ |
| GitHub Actions | Minutos gratuitos limitados en repositorios privados (la importación tarda unos minutos al mes) | https://docs.github.com/billing/managing-billing-for-github-actions/about-billing-for-github-actions |
| Teselas de mapa OSM | Atribución obligatoria; sin uso intensivo | https://operations.osmfoundation.org/policies/tiles/ |

## Riesgos conocidos

- Las fuentes gratuitas tienen cobertura irregular: **no se garantiza un mínimo de resultados por búsqueda**.
- La detección de necesidades digitales es una inferencia a partir de señales públicas; la app distingue *hechos* de *inferencias*.
- Las instancias públicas de Overpass rechazan las peticiones de la app (desde Vercel no responden y desde el navegador devuelven 406 sin CORS). Por eso los negocios se leen de una **copia local en Supabase** (`osm_pois`), que cubre Andalucía y se actualiza cada mes: los datos pueden tener hasta un mes de antigüedad.
- Google Maps/Places no se usa: requiere facturación y su extracción automatizada incumple sus condiciones.
- Ollama solo es accesible desde el navegador del equipo donde se ejecuta (no desde Vercel). Si no está disponible, se usan plantillas y reglas.
