# Ejecutar desde la raiz del repositorio con el tunel SSH habitual abierto.
& {
    $ErrorActionPreference = 'Stop'
    if (-not (Test-Path .\apps\web) -or -not (Test-Path .\ERASMUS_PERFIL.sql)) {
        throw 'Abre PowerShell en la raiz del repositorio y copia ERASMUS_PERFIL.sql.'
    }
    $dbLine = ssh alumno@155.210.71.96 'grep ^DATABASE_URL= ~/Aaahoraque/repo/.env.vm.local'
    if ($LASTEXITCODE -ne 0 -or -not $dbLine) { throw 'No se pudo obtener la conexion de la MV.' }
    $anterior = $env:DATABASE_URL
    Push-Location .\apps\web
    try {
        $rewriteUrl = @'
const { parse } = require('dotenv');
const { readFileSync } = require('node:fs');
const { DATABASE_URL } = parse(readFileSync(0));
const url = new URL(DATABASE_URL);
url.hostname = '127.0.0.1';
url.port = '5543';
process.stdout.write(url.href);
'@
        $env:DATABASE_URL = $dbLine | node -e $rewriteUrl
        if ($LASTEXITCODE -ne 0 -or -not $env:DATABASE_URL) { throw 'No se pudo preparar la conexion.' }
        @'
const { Client } = require('pg');
const { readFileSync } = require('node:fs');
(async () => {
  const db = new Client({ connectionString: process.env.DATABASE_URL, connectionTimeoutMillis: 5000 });
  try {
    await db.connect();
    const { rows } = await db.query('SELECT current_database() AS base');
    if (rows[0]?.base !== 'aaahoraque') throw new Error('Base de datos inesperada');
    await db.query(readFileSync('../../ERASMUS_PERFIL.sql', 'utf8'));
    await db.query('SELECT usuario_id FROM public.erasmus_perfiles LIMIT 0');
    await db.query('SELECT usuario_id FROM public.erasmus_favoritos LIMIT 0');
    console.log('OK: tablas del perfil Erasmus preparadas.');
  } catch (e) {
    console.error('No se pudieron preparar las tablas:', e.code || 'error de conexion', e.message);
    process.exitCode = 1;
  } finally { await db.end(); }
})();
'@ | node -
        if ($LASTEXITCODE -ne 0) { throw 'No se completaron las tablas. Comprueba el tunel y los permisos de PostgreSQL.' }
    } finally {
        $env:DATABASE_URL = $anterior
        Pop-Location
    }
}
