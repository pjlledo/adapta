# Adapta

Generador de prompts para adaptar materiales con DUA. Vite + TypeScript, Node 24 o posterior.

- Órdenes: `npm run validate-data`, `npm test`, `npm run typecheck`, `npm run build` (genera `dist/`, que es lo que publica el Worker).
- El contenido pedagógico vive en `src/data/` y se valida contra `src/schemas/`; nunca lo pongas en el código. El hook de validación ejecuta el validador de datos al editar esos archivos.
- Sigue activo el flujo de GitHub Pages (`.github/workflows/deploy.yml`) hasta que Pedro decida quitarlo.

## Reglas de trabajo (para Claude)

Mantiene el repo Pedro J. Lledó, orientador educativo en un CEIP de la Comunitat Valenciana. Las apps las usan docentes y orientadores, a menudo desde la red de Conselleria.

### Publicación
- Trabaja siempre en una rama `claude/<tema>` y abre un pull request. Nunca hagas push ni merge a `main` salvo que Pedro lo pida expresamente: `main` se despliega solo en Cloudflare Workers.
- Nada se publica ni se configura en orienteca.es (DNS, dominios, CNAME, rutas del Worker) sin permiso expreso de Pedro.
- El enlace que se da a los centros es `https://<app>.pedro-lledo.workers.dev`: la red de Conselleria bloquea `*.orienteca.es`.
- El hook `.claude/hooks/freno_publicacion.py` pide confirmación antes de push a `main`, merges, despliegues con wrangler, llamadas a la API de Cloudflare y cambios en CNAME, `wrangler.jsonc` o `.github/workflows`. No intentes esquivarlo.
- El Worker publica los archivos de la raíz salvo los que lista `.assetsignore`. Si añades un archivo que no debe servirse, añádelo allí.

### Protección de datos
- Nunca pongas datos reales de alumnado en código, ejemplos, tests, capturas ni mensajes de commit. Usa «alumno/a A» o iniciales ficticias.
- Los datos se quedan en el dispositivo de quien usa la app: no añadas peticiones de red, analítica, cookies ni recursos externos (CDN, fuentes remotas).

### Contenido normativo
- Terminología oficial valenciana: NEAE, NEE, niveles de respuesta I-IV, medidas de respuesta educativa para la inclusión, PAP, informe sociopsicopedagógico, ITACA, EOE, AOZ.
- Marco: Decreto 104/2018, Orden 20/2019 (modificada por la Orden 10/2023), instrucciones de inicio de curso 2026-2027. Cita norma y artículo; no inventes referencias ni plazos. Si no encuentras la base normativa, dilo.
- Castellano y valenciano deben ir sincronizados cuando la app tiene los dos idiomas.

### Calidad
- Accesibilidad: contraste AA, uso con teclado y pantalla táctil, tipografía legible (Atkinson Hyperlegible donde ya se usa). Debe funcionar en el navegador integrado de la app de Claude (por ejemplo, `<datalist>` no se ve allí: usa `<select>`).
- El hook `.claude/hooks/validar.py` comprueba la sintaxis de JSON, JS, Python y de los `<script>` del HTML después de cada edición. Si falla, corrige antes de seguir.
