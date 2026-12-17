#!/usr/bin/env python3
"""Hook PostToolUse: valida cada archivo justo después de que Claude lo edite.

- .json            -> que sea JSON válido
- .js/.mjs/.cjs    -> node --check (sintaxis)
- .py              -> py_compile (sintaxis)
- .html            -> node --check de cada <script> en línea
- fuente/*         -> (repos con fuente/build.py) recompila index.html y lo valida
- src/data, src/schemas -> (repos con scripts/validate-data.mjs) valida los datos
- .ts              -> tsc --noEmit, solo si las dependencias están instaladas

Si algo falla, sale con código 2 y el error llega a Claude para que lo corrija.
"""
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile

RAIZ = os.environ.get('CLAUDE_PROJECT_DIR') or os.getcwd()
NODE = shutil.which('node')
errores = []


def ejecutar(cmd, cwd=RAIZ, timeout=90):
    try:
        r = subprocess.run(cmd, cwd=cwd, capture_output=True, text=True, timeout=timeout)
    except subprocess.TimeoutExpired:
        return None  # no bloqueamos por lentitud
    return r if r.returncode != 0 else None


def node_check(codigo, sufijo, etiqueta):
    if not NODE:
        return
    with tempfile.NamedTemporaryFile('w', suffix=sufijo, delete=False, encoding='utf-8') as f:
        f.write(codigo)
        tmp = f.name
    try:
        r = ejecutar([NODE, '--check', tmp])
        if r:
            msg = (r.stderr or r.stdout).replace(tmp, etiqueta)
            msg = '\n'.join(l for l in msg.splitlines()
                            if l.strip() and not l.lstrip().startswith('at ') and not l.startswith('Node.js'))
            errores.append(f'{etiqueta}: error de sintaxis JavaScript\n{msg[:1500]}')
    finally:
        os.unlink(tmp)


SCRIPT = re.compile(r'<script\b([^>]*)>(.*?)</script>', re.S | re.I)


def validar_html(ruta):
    texto = open(ruta, encoding='utf-8').read()
    for m in SCRIPT.finditer(texto):
        attrs, codigo = m.group(1), m.group(2)
        if 'src=' in attrs or not codigo.strip():
            continue
        tipo = re.search(r'type\s*=\s*["\']?([^"\'\s>]+)', attrs)
        tipo = tipo.group(1).lower() if tipo else 'text/javascript'
        if tipo not in ('text/javascript', 'module', 'application/javascript'):
            continue  # JSON incrustado, plantillas, etc.
        linea = texto.count('\n', 0, m.start(2)) + 1
        etiqueta = f'{os.path.relpath(ruta, RAIZ)} (<script> que empieza en la línea {linea})'
        node_check(codigo, '.mjs' if tipo == 'module' else '.js', etiqueta)


def main():
    try:
        datos = json.load(sys.stdin)
    except Exception:
        return
    entrada = datos.get('tool_input') or {}
    ruta = entrada.get('file_path') or entrada.get('notebook_path')
    if not ruta or not os.path.isfile(ruta):
        return
    ruta = os.path.abspath(ruta)
    rel = os.path.relpath(ruta, RAIZ)
    if rel.startswith('..'):
        return  # fuera del repo
    ext = os.path.splitext(ruta)[1].lower()
    partes = rel.split(os.sep)

    build = os.path.join(RAIZ, 'fuente', 'build.py')
    if partes[0] == 'fuente' and os.path.isfile(build):
        # Fragmentos de la app: se validan compilando el index.html completo.
        if ext == '.json':
            try:
                json.load(open(ruta, encoding='utf-8'))
            except ValueError as e:
                errores.append(f'{rel}: JSON no válido: {e}')
        if not errores:
            r = ejecutar([sys.executable, build])
            if r:
                errores.append(f'Fallo al compilar index.html con fuente/build.py:\n{(r.stderr or r.stdout)[:1500]}')
            else:
                validar_html(os.path.join(RAIZ, 'index.html'))
    elif ext == '.json':
        try:
            json.load(open(ruta, encoding='utf-8'))
        except ValueError as e:
            errores.append(f'{rel}: JSON no válido: {e}')
    elif ext in ('.js', '.mjs', '.cjs'):
        node_check(open(ruta, encoding='utf-8').read(), ext, rel)
    elif ext == '.py':
        try:
            compile(open(ruta, encoding='utf-8').read(), rel, 'exec')
        except SyntaxError as e:
            errores.append(f'{rel}: error de sintaxis Python en la línea {e.lineno}: {e.msg}')
    elif ext in ('.html', '.htm'):
        validar_html(ruta)
    elif ext in ('.ts', '.tsx'):
        tsc = os.path.join(RAIZ, 'node_modules', '.bin', 'tsc')
        if os.path.exists(tsc):
            r = ejecutar([tsc, '--noEmit'], timeout=120)
            if r:
                errores.append(f'Errores de TypeScript (tsc --noEmit):\n{(r.stdout or r.stderr)[:2000]}')

    validador = os.path.join(RAIZ, 'scripts', 'validate-data.mjs')
    if (NODE and os.path.isfile(validador) and partes[0] == 'src'
            and len(partes) > 1 and partes[1] in ('data', 'schemas')):
        r = ejecutar([NODE, validador])
        if r:
            errores.append(f'Los datos no pasan la validación (npm run validate-data):\n{(r.stderr or r.stdout)[:2000]}')

    if errores:
        print('\n\n'.join(errores), file=sys.stderr)
        sys.exit(2)


if __name__ == '__main__':
    main()
