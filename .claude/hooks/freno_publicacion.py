#!/usr/bin/env python3
"""Hook PreToolUse «freno de publicación».

Antes de que Claude haga algo que publica o cambia lo que ven los centros,
pide confirmación a la persona responsable en lugar de ejecutarlo directamente:

- git push a main/master, push forzado, o push desde main sin rama explícita
- fusionar un pull request (gh pr merge, gh api .../merge)
- desplegar un Worker (wrangler deploy/publish, versions deploy, npm run deploy)
- llamadas a la API de Cloudflare (DNS, dominios, Workers)
- editar CNAME, wrangler.jsonc/.toml o los flujos de .github/workflows
- cualquier comando o edición que mencione orienteca.es en un contexto de
  configuración (DNS, rutas, dominios)

Regla: nada se publica en orienteca.es sin permiso expreso.
"""
import json
import os
import re
import subprocess
import sys

RAMAS_PROTEGIDAS = ('main', 'master')


def pedir_confirmacion(motivo):
    print(json.dumps({
        'hookSpecificOutput': {
            'hookEventName': 'PreToolUse',
            'permissionDecision': 'ask',
            'permissionDecisionReason': f'Freno de publicación: {motivo}. '
                                        'Hace falta confirmación antes de seguir.',
        }
    }, ensure_ascii=False))
    sys.exit(0)


def rama_actual():
    try:
        return subprocess.run(['git', 'rev-parse', '--abbrev-ref', 'HEAD'], capture_output=True,
                              text=True, timeout=5, cwd=os.environ.get('CLAUDE_PROJECT_DIR')).stdout.strip()
    except Exception:
        return ''


def revisar_push(segmento):
    tokens = segmento.split()
    i = tokens.index('push')
    args = tokens[i + 1:]
    if any(a in ('-f', '--force', '--force-with-lease') or a.startswith('--force') or a == '--mirror'
           for a in args):
        pedir_confirmacion('push forzado')
    posicionales = [a for a in args if not a.startswith('-')]
    refspecs = posicionales[1:]  # el primero es el remoto
    for ref in refspecs:
        destino = ref.split(':')[-1].lstrip('+')
        destino = destino.removeprefix('refs/heads/')
        if destino in RAMAS_PROTEGIDAS:
            pedir_confirmacion(f'push directo a {destino}')
    if not refspecs and rama_actual() in RAMAS_PROTEGIDAS:
        pedir_confirmacion(f'push desde la rama {rama_actual()}')


def revisar_bash(cmd):
    # Separar por ; && || | y saltos de línea para analizar cada orden.
    for segmento in re.split(r'&&|\|\||[;|\n]', cmd):
        s = segmento.strip()
        if re.search(r'\bgit\b.*\bpush\b', s):
            revisar_push(s[s.index('git'):] if 'git' in s else s)
        if re.search(r'\bgh\s+pr\s+merge\b', s) or re.search(r'\bgh\s+api\b.*pulls/\d+/merge\b', s):
            pedir_confirmacion('fusionar un pull request')
        if re.search(r'\bwrangler\b.*\b(deploy|publish|versions\s+deploy|rollback|delete)\b', s):
            pedir_confirmacion('despliegue o cambio de un Worker con wrangler')
        if re.search(r'\bwrangler\b.*\b(secret|route|domains?)\b', s):
            pedir_confirmacion('cambio de configuración del Worker con wrangler')
        if re.search(r'\bnpm\s+run\s+deploy\b', s):
            pedir_confirmacion('despliegue (npm run deploy)')
        if 'api.cloudflare.com' in s:
            pedir_confirmacion('llamada a la API de Cloudflare')
        if 'orienteca.es' in s and re.search(r'\b(curl|wget|http|dig|nsupdate|gh\s+api)\b', s) \
                and re.search(r'-X\s*(POST|PUT|PATCH|DELETE)|--method|--data|-d\s', s):
            pedir_confirmacion('petición que modifica algo relacionado con orienteca.es')


def revisar_edicion(entrada):
    ruta = entrada.get('file_path') or ''
    nombre = os.path.basename(ruta)
    if nombre == 'CNAME':
        pedir_confirmacion('cambio del dominio (CNAME)')
    if nombre in ('wrangler.jsonc', 'wrangler.json', 'wrangler.toml'):
        pedir_confirmacion('cambio de la configuración de despliegue del Worker')
    if f'{os.sep}.github{os.sep}workflows{os.sep}' in ruta or ruta.startswith('.github/workflows/'):
        pedir_confirmacion('cambio de un flujo de publicación de GitHub Actions')


def main():
    try:
        datos = json.load(sys.stdin)
    except Exception:
        return
    herramienta = datos.get('tool_name', '')
    entrada = datos.get('tool_input') or {}
    if herramienta == 'Bash':
        revisar_bash(entrada.get('command', ''))
    elif herramienta in ('Edit', 'Write', 'MultiEdit'):
        revisar_edicion(entrada)


if __name__ == '__main__':
    main()
