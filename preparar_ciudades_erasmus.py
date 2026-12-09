#!/usr/bin/env python3
"""Descarga UNA VEZ el nomenclator GeoNames, no mapas ni peticiones de geocodificacion.
Ejecutar desde la raiz aaahoraque con Python 3 (solo biblioteca estandar).
GeoNames, CC BY 4.0: https://www.geonames.org/export/.
"""
import argparse, io, json, pathlib, urllib.request, zipfile

COUNTRIES=set('AL AD AM AT AZ BA BE BG BY CH CY CZ DE DK EE ES FI FR GB GE GR HR HU IE IS IT KZ LI LT LU LV MC MD ME MK MT NL NO PL PT RO RS SE SI SK SM TR UA VA XK'.split())

def convert(z):
    with zipfile.ZipFile(z) as archive:
        name=next(n for n in archive.namelist() if n.rsplit('/',1)[-1]=='cities5000.txt')
        rows=[]
        with archive.open(name) as f:
            for b in f:
                c=b.decode('utf-8').rstrip('\r\n').split('\t')
                if len(c)<19 or c[8] not in COUNTRIES: continue
                lat,lon=float(c[4]),float(c[5])
                if not (-85<lat<85 and -180<=lon<=180): continue
                aliases=sorted({x for x in [c[2],*c[3].split(',')] if x and x!=c[1] and len(x)<=100})
                rows.append([c[1],c[8],lat,lon,c[10],int(c[14] or 0),aliases])
        if not rows: raise ValueError('No hay ciudades europeas en el fichero.')
        return rows

def main():
    ap=argparse.ArgumentParser(description=__doc__);ap.add_argument('--input',help='ZIP cities5000.zip descargado manualmente');args=ap.parse_args()
    root=pathlib.Path.cwd();out=root/'apps/web/public/erasmus/ciudades_geonames.json'
    if not (root/'apps/web').is_dir():ap.error('Ejecuta desde la raiz aaahoraque.')
    if args.input: rows=convert(args.input)
    else:
        print('Descargando el catalogo publico de GeoNames (una vez)...',flush=True)
        req=urllib.request.Request('https://download.geonames.org/export/dump/cities5000.zip',headers={'User-Agent':'AAAhoraQue-Erasmus/5.0 (academic offline gazetteer)'})
        with urllib.request.urlopen(req,timeout=60) as res: rows=convert(io.BytesIO(res.read()))
    out.parent.mkdir(parents=True,exist_ok=True)
    temp=out.with_suffix('.tmp');temp.write_text(json.dumps(rows,ensure_ascii=False,separators=(',',':')),encoding='utf-8');temp.replace(out)
    print(f'{len(rows)} ciudades: {out.relative_to(root)}. GeoNames CC BY 4.0.')
if __name__=='__main__': main()
