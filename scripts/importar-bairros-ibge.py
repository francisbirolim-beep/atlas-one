"""Gera catálogo de nomes do DBF oficial IBGE Censo 2022; sem inferir bairros ausentes."""
import collections, json, pathlib, struct, sys, zipfile
origem, destino=sys.argv[1:3]
with zipfile.ZipFile(origem) as z:
    dbf,= [n for n in z.namelist() if n.lower().endswith('.dbf')]
    b=z.read(dbf)
n,h,r=struct.unpack_from('<IHH',b,4)
fields={};p=32;o=1
while b[p]!=13:
    nome=b[p:p+11].split(b'\0')[0].decode();l=b[p+16]
    fields[nome]=(o,l);o+=l;p+=32
out=collections.defaultdict(dict)
for i in range(n):
    rec=b[h+i*r:h+(i+1)*r]
    if rec[:1]==b'*':continue
    def val(k):
        o,l=fields[k];return rec[o:o+l].decode('utf-8').strip()
    municipio,codigo,nome=val('CD_MUN'),val('CD_BAIRRO'),val('NM_BAIRRO')
    if len(municipio)==7 and municipio.isdigit() and codigo and nome:
        out[municipio][codigo]=nome
data={k:[{'id':i,'nome':v} for i,v in sorted(d.items())] for k,d in sorted(out.items())}
pathlib.Path(destino).write_text(json.dumps({'referencia':'Censo 2022','municipios':data},ensure_ascii=False,separators=(',',':'))+'\n')
print(len(data),'municípios;',sum(len(d) for d in data.values()),'bairros')
