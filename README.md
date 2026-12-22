# ستيتش برو — StitchPro

استوديو تطريز عربي لماكينة Brother Innov-is V3 / V3SE. يعمل بالكامل داخل المتصفح على GitHub Pages، بلا خادم.

## المحتويات
- `index.html` + `fonts.js` + `engine.js` — الواجهة ومحرك الغرز (تعبئة، ساتان، خطوط) وكاتبا PES وDST والمحاكي.
- `editor/` — محرر SVG-Edit المبني.
- `server/` — خادم Python اختياري (pyembroidery + shapely) لتوليد PES كامل الصيغة.

## النشر على GitHub Pages
ارفع كل المحتويات إلى فرع `main`، ثم Settings → Pages → Source: GitHub Actions (ملف `.github/workflows/pages.yml` جاهز).
للتجربة محلياً شغّل `python3 -m http.server` داخل المجلد وافتح `http://localhost:8000`. لا تفتح `index.html` بالنقر المزدوج لأن المحرر يحتاج http.

## الخادم الاختياري
`cd server && pip install -r requirements.txt && python app.py` أو انشره على Render (`render.yaml` جاهز)، ثم الصق رابطه في خانة «رابط الخادم». إن تُركت فارغة يُستعمل محرك المتصفح.

## ملاحظات
- محرك المتصفح يكتب PES مبسّطاً (قسم PEC الذي تقرأه الماكينة) وDST، وتم فحصهما بقراءتهما في pyembroidery. جرّب أول ملف على قماش اختبار قبل الاعتماد عليه.
- الأوزان 500 فما فوق أنسب للتطريز. لكل خط ترخيصه في Fontsource. Ink/Stitch مرخّص GPL وSVG-Edit مرخّص MIT.
