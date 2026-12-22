"""StitchPro API: SVG -> stitches (fill / satin / running) -> PES + DST + JSON for the simulator."""
import base64, io, math, os, tempfile
from flask import Flask, request, jsonify
from flask_cors import CORS
from svgelements import SVG, Shape, Path
from shapely.geometry import Polygon, LineString
from shapely import affinity
import pyembroidery as pe

app = Flask(__name__); CORS(app)

@app.after_request
def pna(r):
    r.headers['Access-Control-Allow-Private-Network'] = 'true'; return r
MM = 25.4 / 96  # svgelements gives px @96ppi

def rings(shape):
    out = []
    for sp in Path(shape).as_subpaths():
        p = Path(sp); n = max(12, int(p.length() * MM / 0.4))
        pts = [(q.x * MM, q.y * MM) for q in (p.point(i / n) for i in range(n + 1))]
        if len(pts) > 2: out.append(pts)
    return out

def evenodd(rs):
    g = None
    for r in rs:
        poly = Polygon(r).buffer(0)
        g = poly if g is None else g.symmetric_difference(poly)
    return g

def hatch(geom, angle, spacing, sl, stagger=True):
    """Row-by-row boustrophedon fill. Returns list of point lists (one per connected run)."""
    g = affinity.rotate(geom, -angle, origin=(0, 0)); x0, y0, x1, y1 = g.bounds
    rows, y, k = [], y0 + spacing / 2, 0
    while y < y1:
        inter = g.intersection(LineString([(x0 - 1, y), (x1 + 1, y)]))
        segs = [inter] if inter.geom_type == 'LineString' else [s for s in getattr(inter, 'geoms', []) if s.geom_type == 'LineString']
        segs = sorted(((min(a[0] for a in s.coords), max(a[0] for a in s.coords)) for s in segs if s.length > .2))
        if k % 2: segs = [(b, a) for a, b in reversed(segs)]
        for a, b in segs:
            d = 1 if b >= a else -1; L = abs(b - a); off = (k * .37 * sl) % sl if stagger else 0
            xs, t = [a], sl - off
            while t < L: xs.append(a + d * t); t += sl
            xs.append(b); rows.append([(x, y) for x in xs])
        y += spacing; k += 1
    return [[tuple(affinity.rotate(__import__('shapely.geometry', fromlist=['Point']).Point(p), angle, origin=(0, 0)).coords[0]) for p in r] for r in rows]

def along(line, step):
    L = line.length; n = max(1, int(L / step)); return [tuple(line.interpolate(L * i / n).coords[0]) for i in range(n + 1)]

def satin(pts, width, dens):
    ln = LineString(pts); n = max(2, int(ln.length / dens)); out = []
    for i in range(n + 1):
        a = ln.interpolate(ln.length * i / n); b = ln.interpolate(min(ln.length, ln.length * i / n + .1)); c = ln.interpolate(max(0, ln.length * i / n - .1))
        dx, dy = b.x - c.x, b.y - c.y; m = math.hypot(dx, dy) or 1; nx, ny = -dy / m, dx / m; s = 1 if i % 2 else -1
        out.append((a.x + nx * s * width / 2, a.y + ny * s * width / 2))
    return out

def objects(svg, P):
    for e in svg.elements():
        if not isinstance(e, Shape): continue
        rs = rings(e)
        if not rs: continue
        f, s = e.fill, e.stroke
        if f is not None and f.value is not None and f.alpha > 0:
            g = evenodd(rs)
            if g is not None and not g.is_empty:
                if P['pull']: g = g.buffer(P['pull'])
                col = (f.red, f.green, f.blue); mode = P['mode']
                if mode == 'auto': mode = 'fill'
                runs = []
                if P['underlay'] and mode != 'running': runs += hatch(g.buffer(-.3), P['angle'] + 90, 2.5, 3.0)
                if mode == 'running': runs += [along(LineString(list(g.exterior.coords)) if g.geom_type == 'Polygon' else g.boundary, P['len'])] if g.geom_type == 'Polygon' else []
                elif mode == 'satin': runs += hatch(g, P['angle'], P['dens'], 6.5, False)
                else: runs += hatch(g, P['angle'], P['dens'], P['len'])
                yield col, [r for r in runs if len(r) > 1]
        if s is not None and s.value is not None and s.alpha > 0:
            w = (e.implicit_stroke_width or 0) * MM; col = (s.red, s.green, s.blue); runs = []
            for r in rs:
                runs.append(satin(r, w + P['pull'] * 2, P['dens']) if (P['mode'] in ('auto', 'satin') and w >= 1.2) else along(LineString(r), P['len']))
            yield col, runs

def build(svg_text, P):
    svg = SVG.parse(io.StringIO(svg_text), ppi=96); groups = {}
    for col, runs in objects(svg, P):
        if runs: groups.setdefault(col, []).extend(runs)
    allp = [p for rs in groups.values() for r in rs for p in r]
    if not allp: raise ValueError('لا توجد أشكال قابلة للتطريز في الملف')
    cx = (min(p[0] for p in allp) + max(p[0] for p in allp)) / 2; cy = (min(p[1] for p in allp) + max(p[1] for p in allp)) / 2
    pat = pe.EmbPattern(); cur = (0.0, 0.0); first = True
    for col, runs in groups.items():
        if not first: pat.add_command(pe.COLOR_CHANGE)
        first = False
        t = pe.EmbThread(); t.set_color(*col); pat.add_thread(t)
        todo = [[(x - cx, y - cy) for x, y in r] for r in runs]
        while todo:  # nearest-neighbour order cuts long jumps
            i = min(range(len(todo)), key=lambda k: min(math.dist(cur, todo[k][0]), math.dist(cur, todo[k][-1])))
            r = todo.pop(i)
            if math.dist(cur, r[-1]) < math.dist(cur, r[0]): r.reverse()
            if math.dist(cur, r[0]) > 3: pat.add_stitch_absolute(pe.JUMP, r[0][0] * 10, r[0][1] * 10)
            for x, y in r: pat.add_stitch_absolute(pe.STITCH, x * 10, y * 10)
            cur = r[-1]
    pat.add_command(pe.END); return pat

def pack(pat, fmt):
    with tempfile.TemporaryDirectory() as d:
        f = os.path.join(d, 'o.' + fmt); pe.write(pat, f); return base64.b64encode(open(f, 'rb').read()).decode()

@app.post('/convert')
def convert():
    j = request.get_json(force=True); q = j.get('params', {})
    P = dict(mode=q.get('mode', 'auto'), dens=float(q.get('dens', .4)), angle=float(q.get('angle', 45)), len=float(q.get('len', 3)),
             underlay=bool(q.get('underlay', True)), pull=float(q.get('pull', .2)))
    try: pat = build(j['svg'], P)
    except Exception as ex: return jsonify(error=str(ex)), 400
    st, ci = [], 0
    for x, y, c in pat.stitches:
        c &= 0xFF
        if c in (0, 1, 5): st.append([round(x / 10, 2), round(y / 10, 2), c, ci]);
        if c == 5: ci += 1
    cols = ['#%02x%02x%02x' % (t.get_red(), t.get_green(), t.get_blue()) for t in pat.threadlist]
    n = sum(1 for s in st if s[2] == 0)
    return jsonify(stitches=st, colors=cols, count=n, jumps=sum(1 for s in st if s[2] == 1), stops=len(cols) - 1,
                   minutes=math.ceil(n / 1050), pes=pack(pat, 'pes'), dst=pack(pat, 'dst'))

@app.get('/')
def health(): return jsonify(ok=True, service='stitchpro-api')

if __name__ == '__main__': app.run(port=8000)
