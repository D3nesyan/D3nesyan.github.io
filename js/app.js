(function () {
  'use strict';

  var root = document.documentElement;
  var reduce = window.matchMedia &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // ── 深浅色 ────────────────────────────────────────────────────
  var THEME_KEY = 'theme';

  function syncToggles() {
    var dark = root.getAttribute('data-theme') === 'dark';
    Array.prototype.forEach.call(
      document.querySelectorAll('[data-theme-toggle]'),
      function (btn) {
        if (btn.getAttribute('role') === 'switch') {
          btn.setAttribute('aria-checked', dark ? 'true' : 'false');
        }
        btn.setAttribute('aria-label', dark ? '切换到浅色模式' : '切换到深色模式');
      }
    );
  }

  function applyTheme(next, persist) {
    root.setAttribute('data-theme', next);
    if (persist) {
      try { localStorage.setItem(THEME_KEY, next); } catch (e) {}
    }
    syncToggles();
  }

  syncToggles();

  Array.prototype.forEach.call(
    document.querySelectorAll('[data-theme-toggle]'),
    function (btn) {
      btn.addEventListener('click', function () {
        var dark = root.getAttribute('data-theme') === 'dark';
        applyTheme(dark ? 'light' : 'dark', true);
      });
    }
  );

  if (root.getAttribute('data-auto') === '1' && window.matchMedia) {
    var mq = window.matchMedia('(prefers-color-scheme: dark)');
    var onSystemChange = function (e) {
      var saved = null;
      try { saved = localStorage.getItem(THEME_KEY); } catch (err) {}
      if (saved) { return; }
      applyTheme(e.matches ? 'dark' : 'light', false);
    };
    if (mq.addEventListener) {
      mq.addEventListener('change', onSystemChange);
    } else if (mq.addListener) {
      mq.addListener(onSystemChange);
    }
  }

  // ── 滚动状态 / 阅读进度 ───────────────────────────────────────
  var head = document.querySelector('.site-head');
  var progress = document.querySelector('.progress');
  var toolbar = document.getElementById('toolbar');
  var scrolling = false;

  function updateScroll() {
    scrolling = false;
    var y = window.pageYOffset || root.scrollTop || 0;

    if (head) {
      head.classList.toggle('is-scrolled', y > 8);
    }
    if (toolbar) {
      toolbar.classList.toggle('is-on', y > 360);
    }
    if (progress) {
      var max = document.documentElement.scrollHeight - window.innerHeight;
      var p = max > 0 ? Math.min(1, y / max) : 0;
      progress.style.transform = 'scaleX(' + p.toFixed(4) + ')';
    }
  }

  function onScroll() {
    if (!scrolling) {
      scrolling = true;
      window.requestAnimationFrame(updateScroll);
    }
  }

  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', onScroll);
  updateScroll();

  // ── 导航镜片：跟着鼠标 / 焦点滑动 ─────────────────────────────
  var nav = document.querySelector('.nav');

  if (nav) {
    var lens = nav.querySelector('.nav__lens');
    var links = Array.prototype.slice.call(nav.querySelectorAll('.nav__link'));
    var activeLink = nav.querySelector('.nav__link[aria-current="page"]');

    var placeLens = function (el) {
      if (!lens) { return; }
      if (!el) {
        lens.style.opacity = '0';
        return;
      }
      lens.style.opacity = '1';
      lens.style.width = el.offsetWidth + 'px';
      lens.style.transform = 'translateX(' + el.offsetLeft + 'px)';
    };

    var resetLens = function () { placeLens(activeLink); };

    links.forEach(function (link) {
      link.addEventListener('mouseenter', function () { placeLens(link); });
      link.addEventListener('focus', function () { placeLens(link); });
    });

    nav.addEventListener('mouseleave', resetLens);
    nav.addEventListener('focusout', function (e) {
      if (!nav.contains(e.relatedTarget)) { resetLens(); }
    });
    window.addEventListener('resize', resetLens);

    window.requestAnimationFrame(function () {
      if (lens) { lens.style.transition = 'none'; }
      placeLens(activeLink);
      if (lens) {
        void lens.offsetWidth;
        lens.style.transition = '';
      }
      nav.classList.add('nav--ready');
    });
  }

  // ── 移动端菜单 ────────────────────────────────────────────────
  var menuBtn = document.querySelector('[data-menu-btn]');
  var menu = document.getElementById('mobile-menu');

  function setMenu(open) {
    if (!menu || !menuBtn) { return; }
    menu.hidden = !open;
    menuBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
    menuBtn.setAttribute('aria-label', open ? '关闭菜单' : '打开菜单');
  }

  if (menuBtn && menu) {
    menuBtn.addEventListener('click', function () {
      setMenu(menu.hidden);
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') { setMenu(false); }
    });
    document.addEventListener('click', function (e) {
      if (menu.hidden) { return; }
      if (!menu.contains(e.target) && !menuBtn.contains(e.target)) {
        setMenu(false);
      }
    });
    Array.prototype.forEach.call(menu.querySelectorAll('a'), function (a) {
      a.addEventListener('click', function () { setMenu(false); });
    });
    window.addEventListener('resize', function () {
      if (window.innerWidth > 980) { setMenu(false); }
    });
  }

  // ── 滚动入场 ──────────────────────────────────────────────────
  var items = Array.prototype.slice.call(document.querySelectorAll('[data-animate]'));

  if (reduce || !('IntersectionObserver' in window)) {
    items.forEach(function (el) { el.classList.add('is-visible'); });
  } else {
    var observer = new IntersectionObserver(function (entries, obs) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) { return; }
        entry.target.classList.add('is-visible');
        obs.unobserve(entry.target);
      });
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0.1 });

    items.forEach(function (el) { observer.observe(el); });
  }

  // ── 滑动探索 ──────────────────────────────────────────────────
  var slide = document.querySelector('[data-slide]');

  if (slide) {
    var track = slide.querySelector('.slide__track');
    var thumb = slide.querySelector('.slide__thumb');
    var targetSel = slide.getAttribute('data-target') || '#posts';
    var maxX = 0;
    var x = 0;
    var startX = 0;
    var startOffset = 0;
    var dragging = false;
    var done = false;
    var moved = 0;

    var setX = function (v) {
      x = Math.max(0, Math.min(maxX, v));
      thumb.style.setProperty('--slide-x', x + 'px');
    };

    var complete = function () {
      if (done) { return; }
      done = true;
      slide.classList.add('is-done');
      setX(maxX);

      window.setTimeout(function () {
        var target = document.querySelector(targetSel);
        var behavior = reduce ? 'auto' : 'smooth';
        if (target) {
          target.scrollIntoView({ behavior: behavior, block: 'start' });
        } else {
          window.scrollTo({ top: window.innerHeight * 0.9, behavior: behavior });
        }
      }, 420);

      window.setTimeout(function () {
        done = false;
        slide.classList.remove('is-done');
        setX(0);
      }, 1400);
    };

    var measure = function () {
      maxX = Math.max(0, track.clientWidth - thumb.offsetWidth - 8);
      if (!done) { setX(0); }
    };

    track.addEventListener('pointerdown', function (e) {
      if (done) { return; }
      if (e.button != null && e.button !== 0) { return; }
      dragging = true;
      moved = 0;
      startX = e.clientX;
      startOffset = x;
      slide.classList.add('is-dragging');
      if (track.setPointerCapture) {
        try { track.setPointerCapture(e.pointerId); } catch (err) {}
      }
    });

    track.addEventListener('pointermove', function (e) {
      if (!dragging) { return; }
      moved = Math.max(moved, Math.abs(e.clientX - startX));
      setX(startOffset + (e.clientX - startX));
    });

    var endDrag = function () {
      if (!dragging) { return; }
      dragging = false;
      slide.classList.remove('is-dragging');
      if (maxX > 0 && x / maxX > 0.55) {
        complete();
      } else {
        setX(0);
      }
    };

    track.addEventListener('pointerup', endDrag);
    track.addEventListener('pointercancel', endDrag);
    track.addEventListener('lostpointercapture', function () {
      if (dragging) {
        dragging = false;
        slide.classList.remove('is-dragging');
        setX(0);
      }
    });

    thumb.addEventListener('click', function (e) {
      e.preventDefault();
      if (moved > 5) { moved = 0; return; }
      complete();
    });

    thumb.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        complete();
      }
    });

    window.addEventListener('resize', measure);
    measure();
    window.requestAnimationFrame(measure);
  }

  // ── 卡片高光跟随指针 ──────────────────────────────────────────
  if (window.matchMedia && window.matchMedia('(hover: hover) and (pointer: fine)').matches) {
    Array.prototype.forEach.call(document.querySelectorAll('.card'), function (card) {
      card.addEventListener('pointermove', function (e) {
        var r = card.getBoundingClientRect();
        var mx = ((e.clientX - r.left) / r.width) * 100;
        var my = ((e.clientY - r.top) / r.height) * 100;
        card.style.setProperty('--mx', mx.toFixed(1) + '%');
        card.style.setProperty('--my', my.toFixed(1) + '%');
      });
    });
  }

  // ── 目录高亮 ──────────────────────────────────────────────────
  var tocLinks = Array.prototype.slice.call(
    document.querySelectorAll('.toc-list a[href^="#"]')
  );
  var headings = Array.prototype.slice.call(
    document.querySelectorAll('.prose h2[id], .prose h3[id]')
  );

  if (tocLinks.length && headings.length) {
    var currentId = '';

    var updateToc = function () {
      var id = '';
      for (var i = 0; i < headings.length; i++) {
        if (headings[i].getBoundingClientRect().top <= 120) {
          id = headings[i].id;
        } else {
          break;
        }
      }
      if (!id) { id = headings[0].id; }
      if (id === currentId) { return; }
      currentId = id;

      tocLinks.forEach(function (a) {
        var hash = a.getAttribute('href') || '';
        var target = hash.charAt(0) === '#' ? decodeURIComponent(hash.slice(1)) : '';
        a.classList.toggle('is-active', target === id);
      });
    };

    window.addEventListener('scroll', function () {
      window.requestAnimationFrame(updateToc);
    }, { passive: true });

    updateToc();
  }

  // ── 目录抽屉 ──────────────────────────────────────────────────
  var tocBtn = document.querySelector('[data-toc-toggle]');
  var drawer = document.getElementById('toc-drawer');

  if (tocBtn && drawer) {
    tocBtn.hidden = false;
    var lastFocus = null;

    var openDrawer = function () {
      lastFocus = document.activeElement;
      drawer.hidden = false;
      tocBtn.setAttribute('aria-expanded', 'true');
      document.body.style.overflow = 'hidden';
      var first = drawer.querySelector('a, button');
      if (first) { first.focus(); }
    };

    var closeDrawer = function () {
      drawer.hidden = true;
      tocBtn.setAttribute('aria-expanded', 'false');
      document.body.style.overflow = '';
      if (lastFocus && lastFocus.focus) { lastFocus.focus(); }
    };

    tocBtn.addEventListener('click', function () {
      if (drawer.hidden) { openDrawer(); } else { closeDrawer(); }
    });

    var closeBtn = drawer.querySelector('[data-toc-close]');
    if (closeBtn) { closeBtn.addEventListener('click', closeDrawer); }

    drawer.addEventListener('click', function (e) {
      if (e.target === drawer) { closeDrawer(); }
    });

    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && !drawer.hidden) { closeDrawer(); }
    });

    Array.prototype.forEach.call(drawer.querySelectorAll('a'), function (a) {
      a.addEventListener('click', closeDrawer);
    });
  }

  // ── 代码复制 ──────────────────────────────────────────────────
  var copyViaExec = function (text) {
    return new Promise(function (resolve, reject) {
      var ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      try {
        document.execCommand('copy');
        resolve();
      } catch (err) {
        reject(err);
      }
      document.body.removeChild(ta);
    });
  };

  var copyText = function (text) {
    if (navigator.clipboard && window.isSecureContext) {
      return navigator.clipboard.writeText(text).catch(function () {
        return copyViaExec(text);
      });
    }
    return copyViaExec(text);
  };

  var copyIcon = '<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="9" width="11" height="11" rx="2.4"/><path d="M15 5.6A1.6 1.6 0 0 0 13.4 4H6.6A2.6 2.6 0 0 0 4 6.6v6.8A1.6 1.6 0 0 0 5.6 15"/></svg>';

  Array.prototype.forEach.call(document.querySelectorAll('.highlight'), function (fig) {
    var code = fig.querySelector('.code pre code') || fig.querySelector('code');
    if (!code) { return; }

    var lang = (fig.className.match(/highlight\s+([\w+#.-]+)/) || [])[1] || 'CODE';

    var bar = document.createElement('div');
    bar.className = 'code-bar';

    var label = document.createElement('span');
    label.className = 'code-lang';
    label.textContent = lang;

    var btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'code-copy';
    btn.setAttribute('aria-label', '复制代码');
    btn.innerHTML = copyIcon + '<span>复制</span>';

    btn.addEventListener('click', function () {
      if (btn.classList.contains('is-done')) { return; }
      copyText(code.textContent).then(function () {
        btn.classList.add('is-done');
        btn.querySelector('span').textContent = '已复制';
        window.setTimeout(function () {
          btn.classList.remove('is-done');
          btn.querySelector('span').textContent = '复制';
        }, 1600);
      }).catch(function () {
        btn.querySelector('span').textContent = '复制失败';
        window.setTimeout(function () {
          btn.querySelector('span').textContent = '复制';
        }, 1600);
      });
    });

    bar.appendChild(label);
    bar.appendChild(btn);
    fig.insertBefore(bar, fig.firstChild);
  });

  // ── 回到顶部 ──────────────────────────────────────────────────
  Array.prototype.forEach.call(document.querySelectorAll('[data-top]'), function (btn) {
    btn.addEventListener('click', function () {
      window.scrollTo({ top: 0, behavior: reduce ? 'auto' : 'smooth' });
    });
  });

  // ── 液态玻璃透镜 ──────────────────────────────────────────────
  var built = '';

  function buildLens(filterId, el, opts) {
    var filter = document.getElementById(filterId);
    if (!filter || !el) { return; }
    if (window.GlassLens && window.GlassLens.build(filter, el.offsetWidth, el.offsetHeight, opts)) {
      el.classList.add('is-lensed');
    }
  }

  function buildLenses() {
    if (!window.GlassLens || !window.GlassLens.supported()) { return; }

    var headerBar = document.getElementById('site-bar');
    var barThumb = document.querySelector('.slide__thumb');

    var sig = [
      headerBar ? headerBar.offsetWidth : 0,
      headerBar ? headerBar.offsetHeight : 0,
      toolbar ? toolbar.offsetWidth : 0,
      toolbar ? toolbar.offsetHeight : 0,
      barThumb ? barThumb.offsetWidth : 0
    ].join('x');

    if (sig === built) { return; }
    built = sig;

    if (headerBar) {
      buildLens('head-lens', headerBar, { radius: 20, band: .42, strength: 8 });
    }
    if (toolbar) {
      buildLens('toolbar-lens', toolbar, { radius: 999, band: .55, strength: 5 });
    }
    if (barThumb) {
      buildLens('slide-lens', barThumb, { radius: 28, band: .7, strength: 2.5 });
    }
  }

  function scheduleLenses() {
    window.requestAnimationFrame(buildLenses);
  }

  if (document.readyState === 'complete') {
    scheduleLenses();
  } else {
    window.addEventListener('load', scheduleLenses);
  }

  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(scheduleLenses);
  }

  var resizeTimer = null;
  window.addEventListener('resize', function () {
    if (resizeTimer) { clearTimeout(resizeTimer); }
    resizeTimer = setTimeout(function () {
      resizeTimer = null;
      buildLenses();
    }, 200);
  });

  window.__liquid = true;
})();
