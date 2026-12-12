"""Importa sedes municipais públicas da Infra S.A. (IBGE) e calcula raio geodésico aproximado."""
import urllib.request, urllib.parse, json, math, pathlib, collections
BASE='https://geo.infrasa.gov.br/server/rest/services/Hosted/Sede_Municipal/FeatureServer/0/query'
def query(**params):
    params.update(f='json',outFields='geocodigo_,uf,sede_municipal',returnGeometry='true',outSR='4326')
    with urllib.request.urlopen(BASE+'?'+urllib.parse.urlencode(params),timeout=30) as r:
        data=json.load(r)
    if 'error' in data or data.get('exceededTransferLimit'):raise RuntimeError('Consulta incompleta')
    return data['features']
def distance(lat,lon,a,b):
    p,q=math.radians(lat),math.radians(a)
    h=math.sin((q-p)/2)**2+math.cos(p)*math.cos(q)*math.sin(math.radians(b-lon)/2)**2
    return 6371.0088*2*math.asin(min(1,math.sqrt(h)))
center,=query(where='geocodigo_ = 3525706')
lon,lat=center['geometry']['x'],center['geometry']['y']
features=query(where='1=1',geometry=f'{lon-2.1},{lat-1.9},{lon+2.1},{lat+1.9}',geometryType='esriGeometryEnvelope',inSR='4326',spatialRel='esriSpatialRelIntersects')
out={}
for f in features:
    a,g=f['attributes'],f['geometry']
    km=distance(lat,lon,g['y'],g['x'])
    if km<=200:
        id=str(a['geocodigo_'])
        out[id]={'id':id,'nome':a['sede_municipal'],'uf':a['uf'],'lat':round(g['y'],6),'lon':round(g['x'],6),'km':round(km,2)}
assert '3525706' in out and len(out)>100
data={'origem':BASE,'criterio':'Sede municipal a até 200 km em linha reta','centro':{'id':'3525706','lat':lat,'lon':lon},'raioKm':200,'municipios':sorted(out.values(),key=lambda m:(m['km'],m['id']))}
pathlib.Path('lib/dados/regiao-comercial-200km.json').write_text(json.dumps(data,ensure_ascii=False,separators=(',',':'))+'\n')
print(len(out),'municípios;',dict(collections.Counter(m['uf'] for m in out.values())))
print('Mais distantes:',data['municipios'][-3:])
