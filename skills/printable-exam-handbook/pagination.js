(function () {
  'use strict';

  function run() {
    if (document.body.classList.contains('paginated')) return;
    var root = document.querySelector('.page');
    if (!root) return;

    var source = document.createElement('div');
    source.id = 'source';
    source.className = 'source';
    var pages = document.createElement('div');
    pages.id = 'pages';
    pages.className = 'pages';

    while (root.firstChild) source.appendChild(root.firstChild);
    root.appendChild(source);
    root.appendChild(pages);

    var sheet = null;
    var body = null;

    function newSheet() {
      sheet = document.createElement('div');
      sheet.className = 'sheet';
      body = document.createElement('div');
      body.className = 'sheet-body';
      var footer = document.createElement('div');
      footer.className = 'sheet-footer';
      footer.innerHTML = '<span class="ft-left"></span><span class="ft-right"></span>';
      sheet.appendChild(body);
      sheet.appendChild(footer);
      pages.appendChild(sheet);
      sheet.dataset.page = String(pages.children.length);
    }

    function over() {
      var last = body.lastElementChild;
      if (!last) return false;
      var mb = parseFloat(getComputedStyle(last).marginBottom) || 0;
      return last.getBoundingClientRect().bottom + mb > body.getBoundingClientRect().bottom + 1;
    }

    function fits(el) {
      body.appendChild(el);
      if (over()) {
        body.removeChild(el);
        return false;
      }
      return true;
    }

    function popTrailingHeadings() {
      var hs = [];
      while (body.lastElementChild && body.lastElementChild.matches('h2.sec,h3.sub,h4.mini,.ch-head,.ch-key')) {
        hs.unshift(body.removeChild(body.lastElementChild));
      }
      return hs;
    }

    function startPage() {
      if (body && body.children.length === 0) return;
      newSheet();
    }

    function startPageKeepHeadings() {
      var hs = popTrailingHeadings();
      startPage();
      hs.forEach(function (h) { body.appendChild(h); });
    }

    function place(el) {
      if (fits(el)) return;
      var heads = popTrailingHeadings();
      newSheet();
      heads.forEach(function (h) { body.appendChild(h); });
      if (!fits(el)) {
        // 最后兜底：单个块高于整页时无法再拆，直接放入，交给校验环节发现。
        body.appendChild(el);
      }
    }

    function placeTable(table) {
      if (fits(table)) return;
      var thead = table.querySelector('thead');
      var tbody = table.querySelector('tbody');
      if (!tbody) {
        place(table);
        return;
      }
      var rows = Array.prototype.slice.call(tbody.rows);
      var i = 0;
      while (i < rows.length) {
        var t = document.createElement('table');
        t.className = table.className;
        if (thead) t.appendChild(thead.cloneNode(true));
        var tb = document.createElement('tbody');
        t.appendChild(tb);
        body.appendChild(t);
        var added = 0;
        while (i < rows.length) {
          var row = rows[i].cloneNode(true);
          tb.appendChild(row);
          if (over()) {
            tb.removeChild(row);
            break;
          }
          i++;
          added++;
        }
        if (added === 0) {
          // 这一页连第一行都放不下：换页重试；空页才强制放。
          t.remove();
          if (body.children.length > 0) {
            startPageKeepHeadings();
            continue;
          }
          tb.appendChild(rows[i].cloneNode(true));
          body.appendChild(t);
          i++;
        }
        if (i < rows.length) startPage();
      }
    }

    function placeList(list) {
      if (fits(list)) return;
      var items = Array.prototype.slice.call(list.children);
      var i = 0;
      while (i < items.length) {
        var l = list.cloneNode(false);
        body.appendChild(l);
        var added = 0;
        while (i < items.length) {
          var li = items[i].cloneNode(true);
          l.appendChild(li);
          if (over()) {
            l.removeChild(li);
            break;
          }
          i++;
          added++;
        }
        if (added === 0) {
          l.remove();
          if (body.children.length > 0) {
            startPageKeepHeadings();
            continue;
          }
          l.appendChild(items[i].cloneNode(true));
          body.appendChild(l);
          i++;
        }
        if (i < items.length) startPage();
      }
    }

    function processNode(node) {
      if (node.nodeType !== 1) return;
      var tag = node.tagName.toLowerCase();

      if (tag === 'section' && node.classList.contains('chapter')) {
        if (!node.classList.contains('first')) startPage();
        var kids = Array.prototype.slice.call(node.children);
        var head = node.querySelector('.ch-head');
        var key = node.querySelector('.ch-key');
        if (head && node.id) {
          head.id = node.id;
          node.removeAttribute('id');
        }
        if (head) place(head);
        if (key) place(key);
        kids.forEach(function (k) {
          if (k !== head && k !== key) processNode(k);
        });
        return;
      }

      if (node.matches('h2.sec')) {
        if (node.classList.contains('newpage')) startPage();
        place(node);
        return;
      }

      if (tag === 'table') {
        placeTable(node);
        return;
      }

      if (tag === 'ul' || tag === 'ol') {
        placeList(node);
        return;
      }

      place(node);
    }

    function fillFooters() {
      var sheets = pages.querySelectorAll('.sheet');
      var total = sheets.length;
      var title = (document.title.split(' · ')[0] || document.title).trim();
      sheets.forEach(function (s, idx) {
        var left = s.querySelector('.ft-left');
        var right = s.querySelector('.ft-right');
        if (left) left.textContent = title + ' · 开卷速查';
        if (right) right.textContent = '第 ' + (idx + 1) + ' 页 / 共 ' + total + ' 页';
      });
    }

    function fillToc() {
      document.querySelectorAll('.toc li').forEach(function (li) {
        var a = li.querySelector('a[href^="#"]');
        var pg = li.querySelector('.pg');
        if (!a || !pg) return;
        var target = document.getElementById(a.getAttribute('href').slice(1));
        if (!target) return;
        var s = target.closest('.sheet');
        if (s) pg.textContent = 'p.' + s.dataset.page;
      });
    }

    try {
      newSheet();
      Array.prototype.slice.call(source.children).forEach(processNode);
      fillFooters();
      fillToc();
      document.body.classList.add('paginated');
    } catch (err) {
      // 分页失败时保留原始连续排版，不隐藏内容。
      if (window.console) console.error('pagination failed', err);
    }
  }

  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(run);
  } else {
    window.addEventListener('load', run);
  }
})();
