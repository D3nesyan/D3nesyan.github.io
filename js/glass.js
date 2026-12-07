// 位移图生成器：逐像素算出一条「折射偏移图」，编码进画布的 R/G 通道，
// 再作为 feImage 喂给 feDisplacementMap。算法来自 Shuding 的 liquid-glass
// （MIT，2025）与 bilalgursen/liquid-glass 的透镜思路，这里按本主题重写：
// SDF 在 CSS 像素空间计算，宽高比任意时形状才不会走样，strength 也直接是像素。
(function () {
  'use strict';

  var NS = 'http://www.w3.org/2000/svg';
  var XLINK = 'http://www.w3.org/1999/xlink';

  function smoothStep(a, b, t) {
    t = Math.max(0, Math.min(1, (t - a) / (b - a)));
    return t * t * (3 - 2 * t);
  }

  // 圆角矩形的有符号距离场：0 在边界，内部为负。
  function roundedRectSDF(x, y, halfW, halfH, r) {
    var qx = Math.abs(x) - halfW + r;
    var qy = Math.abs(y) - halfH + r;
    return Math.min(Math.max(qx, qy), 0) +
      Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) - r;
  }

  function build(filterEl, width, height, opts) {
    if (!filterEl || !width || !height) { return false; }

    opts = opts || {};
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    var cw = Math.max(1, Math.round(width * dpr));
    var ch = Math.max(1, Math.round(height * dpr));

    var canvas = document.createElement('canvas');
    canvas.width = cw;
    canvas.height = ch;
    var ctx = canvas.getContext('2d');
    if (!ctx) { return false; }

    var halfW = width / 2;
    var halfH = height / 2;
    var radius = opts.radius == null
      ? Math.min(halfW, halfH)
      : Math.min(opts.radius, Math.min(halfW, halfH));
    var band = Math.max(1, (opts.band == null ? .5 : opts.band) * Math.min(width, height));
    var strength = opts.strength == null
      ? Math.min(width, height) * .08
      : opts.strength;

    var raw = new Float32Array(cw * ch * 2);
    var maxDisp = 0;
    var k = 0;
    var x, y, i;

    for (y = 0; y < ch; y++) {
      var py = (y + .5) / dpr;
      var ly = py - halfH;

      for (x = 0; x < cw; x++) {
        var px = (x + .5) / dpr;
        var lx = px - halfW;

        var d = roundedRectSDF(lx, ly, halfW, halfH, radius);
        var t = smoothStep(0, -band, d);

        var gx = roundedRectSDF(lx + 1, ly, halfW, halfH, radius) -
          roundedRectSDF(lx - 1, ly, halfW, halfH, radius);
        var gy = roundedRectSDF(lx, ly + 1, halfW, halfH, radius) -
          roundedRectSDF(lx, ly - 1, halfW, halfH, radius);
        var gl = Math.hypot(gx, gy) || 1;

        var dx = (gx / gl) * t * strength;
        var dy = (gy / gl) * t * strength;

        if (Math.abs(dx) > maxDisp) { maxDisp = Math.abs(dx); }
        if (Math.abs(dy) > maxDisp) { maxDisp = Math.abs(dy); }

        raw[k++] = dx;
        raw[k++] = dy;
      }
    }

    maxDisp = Math.max(maxDisp, 1);

    var data = new Uint8ClampedArray(cw * ch * 4);
    k = 0;

    for (i = 0; i < data.length; i += 4) {
      data[i] = (raw[k++] / maxDisp) * 127.5 + 127.5;
      data[i + 1] = (raw[k++] / maxDisp) * 127.5 + 127.5;
      data[i + 2] = 0;
      data[i + 3] = 255;
    }

    ctx.putImageData(new ImageData(data, cw, ch), 0, 0);

    while (filterEl.firstChild) { filterEl.removeChild(filterEl.firstChild); }

    var feImage = document.createElementNS(NS, 'feImage');
    feImage.setAttribute('width', String(width));
    feImage.setAttribute('height', String(height));
    feImage.setAttribute('preserveAspectRatio', 'none');
    feImage.setAttribute('result', filterEl.id + '_map');

    var url = canvas.toDataURL('image/png');
    feImage.setAttribute('href', url);
    feImage.setAttributeNS(XLINK, 'xlink:href', url);

    var feDisp = document.createElementNS(NS, 'feDisplacementMap');
    feDisp.setAttribute('in', 'SourceGraphic');
    feDisp.setAttribute('in2', filterEl.id + '_map');
    feDisp.setAttribute('xChannelSelector', 'R');
    feDisp.setAttribute('yChannelSelector', 'G');
    feDisp.setAttribute('scale', String(maxDisp));

    filterEl.appendChild(feImage);
    filterEl.appendChild(feDisp);
    return true;
  }

  window.GlassLens = {
    build: build,
    // 语法支持不代表能用：非 Chromium 会忽略 backdrop-filter 里的 url() 引用
    supported: function () {
      return typeof CSS !== 'undefined' && CSS.supports &&
        CSS.supports('backdrop-filter', 'url(#a)');
    }
  };
})();
