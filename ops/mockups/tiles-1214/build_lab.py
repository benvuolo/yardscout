import json, pathlib
here = pathlib.Path(__file__).parent
# The page's own body drawings (the <svg> line holding #illo-sedan etc.).
index = (here / '../../../docs/index.html').resolve().read_text()
symbols = next(l for l in index.splitlines() if 'symbol id="illo-sedan"' in l)
CARS = [
  {"year": 2010, "make": "Cadillac", "model": "CTS", "color": "Black", "paint": "#23231F", "body": "sedan", "yard": "Nevada Pic-A-Part", "row": "315"},
  {"year": 2007, "make": "Cadillac", "model": "SRX", "color": "White", "paint": "#F2F1EC", "body": "suv", "yard": "Nevada Pic-A-Part", "row": "315"},
  {"year": 2004, "make": "Ford", "model": "F-150", "color": "Red", "paint": "#B3261E", "body": "pickup", "yard": "Pick-n-Pull", "row": "42"},
  {"year": 2009, "make": "Honda", "model": "Fit", "color": "", "paint": "", "body": "car", "yard": "LKQ Pick Your Part", "row": "7"},
]
CARS2 = [
  {"year": 2006, "make": "Toyota", "model": "Sienna", "color": "Silver", "paint": "#B9BCC0", "body": "van", "yard": "U-Pull-It", "row": "12"},
  {"year": 2002, "make": "Ford", "model": "Mustang", "color": "Blue", "paint": "#2F5D9E", "body": "convertible", "yard": "Pick-n-Pull", "row": "8"},
  {"year": 2001, "make": "Volvo", "model": "V70", "color": "Green", "paint": "#2F6A47", "body": "wagon", "yard": "Ace Pick-A-Part", "row": "3"},
  {"year": 2012, "make": "Chevrolet", "model": "Silverado 1500", "color": "Gray", "paint": "#7A7D80", "body": "pickup", "yard": "LKQ Pick Your Part", "row": "21"},
]
OPTS = [
  ("C", "Studio", "The body shape from its VIN, painted its listed color, lit like a studio shot. No color listed = a see-through car."),
  ("D", "Blueprint", "A white line drawing on blueprint paper. Body type and color in a title block."),
  ("E", "Trunk badge", "The model name in chrome on the car's own paint, like the badge on the trunk lid."),
  ("F", "Print", "An old parts-catalog print: the shape in halftone dots of its color, body and color as the caption."),
  ("G", "Golden hour", "The painted car on a sky that changes per car (dusk, dawn, night, day). No color listed = a silhouette."),
  ("A", "Windshield (sent earlier)", "Year and model in yellow marker, like yards write on windshields."),
  ("B", "Paint (sent earlier)", "The car's color as the tile, name in big type."),
]
html = f"""<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800;900&family=Saira+Stencil+One&display=swap" rel="stylesheet">
<style>
:root {{ --bg:#F6F5F1; --text:#1C1C1A; --dim:#5E5D58; }}
* {{ box-sizing: border-box; }}
body {{ margin:0; background:var(--bg); color:var(--text); font-family:Inter,system-ui,sans-serif; -webkit-font-smoothing:antialiased; }}
.board {{ width: 760px; padding: 18px 16px 8px; }}
.opt {{ margin: 0 0 18px; }}
.opt h2 {{ margin: 0 0 2px; font: 800 17px/1.25 Inter; letter-spacing:-.01em; }}
.opt h2 b {{ display:inline-flex; align-items:center; justify-content:center; width:24px; height:24px; margin-right:8px; border-radius:6px; background:#1C1C1A; color:#fff; font-size:14px; }}
.opt p {{ margin: 0 0 8px 32px; font: 500 13px/1.35 Inter; color: var(--dim); }}
.row {{ display:grid; grid-template-columns: repeat(4, 175px); gap: 8px; }}
.heads {{ display:grid; grid-template-columns: repeat(4, 175px); gap: 8px; margin: 0 0 14px; }}
.heads div {{ font: 700 12px/1.3 Inter; color:#1C1C1A; background:#E9E6DD; border-radius:8px; padding:6px 8px; }}
.heads small {{ display:block; font-weight:500; color:#5E5D58; }}
.tile {{ background:#fff; border:1px solid #E2DFD6; border-radius:12px; overflow:hidden; }}
.ph {{ position:relative; aspect-ratio: 3/2; border-radius: 12px 12px 0 0; overflow:hidden; isolation:isolate; }}
.btn {{ position:absolute; top:5px; width:34px; height:34px; border-radius:50%; background:rgba(20,18,14,.62); box-shadow:0 0 0 1px rgba(255,255,255,.18); z-index:5; display:flex; align-items:center; justify-content:center; }}
.btn.l {{ left:5px; }} .btn.r {{ right:5px; }}
.btn svg {{ width:17px; height:17px; }}
.txt {{ padding: 7px 10px 9px; }}
.nm {{ font: 800 15px/1.25 Inter; letter-spacing:-.01em; }}
.mt {{ font: 500 12.5px/1.35 Inter; color: var(--dim); white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }}
</style></head><body>
{symbols}
<div class="board" id="board"></div>
<script src="tiles.js"></script>
<script>
const CARS = {json.dumps(CARS)};
const CARS2 = {json.dumps(CARS2)};
const OPTS = {json.dumps(OPTS)};
const SHARE = '<svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v12M7 8l5-5 5 5M5 14v5a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-5"/></svg>';
const MARK = '<svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2" stroke-linejoin="round"><path d="M6 3h12v18l-6-4.5L6 21z"/></svg>';
const st = document.createElement('style'); st.textContent = MK.CSS; document.head.appendChild(st);
function tile(opt, c) {{
  return `<div class="tile"><div class="ph">${{MK.RENDER[opt](c)}}<span class="btn l">${{SHARE}}</span><span class="btn r">${{MARK}}</span></div>
    <div class="txt"><div class="nm">${{c.year}} ${{MK.esc(c.make)}} ${{MK.esc(c.model)}}</div><div class="mt">${{MK.esc(c.yard)}} · Row ${{c.row}}</div></div></div>`;
}}
const set = new URLSearchParams(location.search).get('set') === '2' ? CARS2 : CARS;
const only = new URLSearchParams(location.search).get('only');
const HEADS = set === CARS ? [['Black sedan',''],['White SUV',''],['Red pickup',''],['No body or color listed','like 24% of photo-less cars']] : set.map(c => [c.color + ' ' + (MK.BODY_NAME[c.body] || 'car').toLowerCase(), '']);
document.getElementById('board').innerHTML = `<div class="heads">${{HEADS.map(([a, b]) => `<div>${{a}}${{b ? `<small>${{b}}</small>` : ''}}</div>`).join('')}}</div>` + OPTS.filter(([k]) => !only || only.includes(k)).map(([k, name, desc]) =>
  `<section class="opt"><h2><b>${{k}}</b>${{name}}</h2><p>${{desc}}</p><div class="row">${{set.map(c => tile(k, c)).join('')}}</div></section>`).join('');
</script></body></html>"""
(here / 'lab.html').write_text(html)
print('ok', len(html))
