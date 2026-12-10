/*
 * The LLM Field Guide - runtime glue.
 *
 * Mounts every [data-demo] container, runs the table-of-contents scrollspy,
 * builds prev/next chapter navigation from the TOC order, moves focus to
 * anchor targets, updates the reading progress bar and filters the glossary.
 */
(function () {
  "use strict";

  var LLM = window.LLMGuide || {};
  var demos = LLM.demos || {};

  function mountDemos() {
    var nodes = Array.prototype.slice.call(document.querySelectorAll("[data-demo]"));
    nodes.forEach(function (node) {
      var name = node.getAttribute("data-demo");
      var mount = demos[name];
      if (typeof mount !== "function") {
        console.warn('LLM Field Guide: no demo registered for "' + name + '"');
        if (!node.textContent.trim()) {
          node.innerHTML =
            '<div class="demo-head"><span class="demo-title">' +
            name +
            "</span></div>" +
            '<div class="demo-body"><p class="demo-note">This demo failed to load. ' +
            "Open the browser console for details.</p></div>";
        }
        return;
      }
      try {
        mount(node);
      } catch (err) {
        console.error('LLM Field Guide: demo "' + name + '" crashed', err);
        node.innerHTML =
          '<div class="demo-head"><span class="demo-title">' +
          name +
          "</span></div>" +
          '<div class="demo-body"><p class="demo-note">This demo hit an error. ' +
          "The rest of the guide still works.</p></div>";
      }
    });
  }

  /* --- Prev / next chapter navigation ------------------------------ */

  function initChapterNav() {
    var tocLinks = Array.prototype.slice.call(
      document.querySelectorAll('.toc a[href^="#"]')
    );
    var items = [];
    tocLinks.forEach(function (a) {
      var id = a.getAttribute("href").slice(1);
      var section = id ? document.getElementById(id) : null;
      if (section) {
        items.push({ id: id, title: a.textContent.trim(), section: section });
      }
    });
    if (!items.length) return;

    function makeLink(target, isPrev) {
      var a = document.createElement("a");
      a.href = "#" + target.id;
      a.className = isPrev ? "chapter-nav-prev" : "chapter-nav-next";
      a.setAttribute(
        "aria-label",
        (isPrev ? "Previous chapter: " : "Next chapter: ") + target.title
      );
      var label = document.createElement("span");
      label.className = "chapter-nav-label";
      label.textContent = isPrev
        ? "\u2190 Previous chapter"
        : "Next chapter \u2192";
      var title = document.createElement("span");
      title.className = "chapter-nav-title";
      title.textContent = target.title;
      a.appendChild(label);
      a.appendChild(title);
      return a;
    }

    function makeSpacer() {
      var span = document.createElement("span");
      span.className = "chapter-nav-spacer";
      span.setAttribute("aria-hidden", "true");
      return span;
    }

    items.forEach(function (item, index) {
      if (item.section.querySelector(".chapter-nav")) return;
      var nav = document.createElement("nav");
      nav.className = "chapter-nav";
      nav.setAttribute("aria-label", "Chapter navigation");
      nav.appendChild(
        index > 0 ? makeLink(items[index - 1], true) : makeSpacer()
      );
      nav.appendChild(
        index < items.length - 1
          ? makeLink(items[index + 1], false)
          : makeSpacer()
      );
      item.section.appendChild(nav);
    });
  }

  /* --- Table of contents scrollspy -------------------------------- */

  function initScrollspy() {
    if (!("IntersectionObserver" in window)) return;

    var reducedMotion =
      window.matchMedia &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    /* Keep the active link visible inside the TOC itself (vertically on
       desktop, horizontally in the mobile rail) without scrolling the
       page: adjust only the TOC scroll position. */
    function keepLinkVisible(link) {
      var toc = link.closest ? link.closest(".toc") : null;
      if (!toc) return;
      var tocRect = toc.getBoundingClientRect();
      var linkRect = link.getBoundingClientRect();
      var fullyVisible =
        linkRect.top >= tocRect.top &&
        linkRect.bottom <= tocRect.bottom &&
        linkRect.left >= tocRect.left &&
        linkRect.right <= tocRect.right;
      if (fullyVisible) return;
      var top =
        toc.scrollTop +
        (linkRect.top - tocRect.top) -
        (toc.clientHeight - linkRect.height) / 2;
      var left =
        toc.scrollLeft +
        (linkRect.left - tocRect.left) -
        (toc.clientWidth - linkRect.width) / 2;
      top = Math.max(0, top);
      left = Math.max(0, left);
      if (typeof toc.scrollTo === "function") {
        toc.scrollTo({
          top: top,
          left: left,
          behavior: reducedMotion ? "auto" : "smooth",
        });
      } else {
        toc.scrollTop = top;
        toc.scrollLeft = left;
      }
    }

    var links = Array.prototype.slice.call(
      document.querySelectorAll('.toc a[href^="#"]')
    );
    var byId = {};
    links.forEach(function (a) {
      byId[a.getAttribute("href").slice(1)] = a;
    });

    var sections = Array.prototype.slice.call(
      document.querySelectorAll("header[id], section[id]")
    );
    if (!sections.length) return;

    var observer = new IntersectionObserver(
      function (entries) {
        entries.forEach(function (entry) {
          if (!entry.isIntersecting) return;
          links.forEach(function (a) {
            a.classList.remove("active");
            a.removeAttribute("aria-current");
          });
          var link = byId[entry.target.id];
          if (link) {
            link.classList.add("active");
            link.setAttribute("aria-current", "location");
            keepLinkVisible(link);
          }
        });
      },
      { rootMargin: "-30% 0px -55% 0px", threshold: 0 }
    );

    sections.forEach(function (section) {
      observer.observe(section);
    });
  }

  /* --- Anchor focus transfer --------------------------------------- */
  /* Activating a TOC link, a prev/next chapter link, or the skip link
     scrolls to the target but would otherwise leave keyboard focus on
     the link, so the next Tab press re-enters the contents list. Move
     focus to the target section/main instead. The default anchor
     behaviour is deliberately not prevented: the browser still performs
     its normal (smooth) scroll to the fragment, and focus is moved
     with preventScroll so focus itself does not fight that scroll. */
  function initFocusTransfer() {
    document.addEventListener("click", function (event) {
      if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
        return;
      }
      var link =
        event.target && event.target.closest
          ? event.target.closest('a[href^="#"]')
          : null;
      if (!link) return;
      var href = link.getAttribute("href") || "";
      if (href.length < 2) return;
      var target = document.getElementById(href.slice(1));
      if (!target) return;
      if (!target.hasAttribute("tabindex")) {
        target.setAttribute("tabindex", "-1");
      }
      if (typeof target.focus === "function") {
        try {
          target.focus({ preventScroll: true });
        } catch (err) {
          target.focus();
        }
      }
    });
  }

  /* --- Reading progress ------------------------------------------ */

  function initProgress() {
    var fill = document.getElementById("progress-fill");
    if (!fill) return;

    function update() {
      var doc = document.documentElement;
      var max = doc.scrollHeight - window.innerHeight;
      var pct = max > 0 ? (window.scrollY / max) * 100 : 0;
      pct = Math.min(100, Math.max(0, pct));
      fill.style.width = pct.toFixed(1) + "%";
    }

    window.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    update();
  }

  /* --- Glossary filter ------------------------------------------- */

  function initGlossaryFilter() {
    var input = document.getElementById("glossary-filter");
    var list = document.getElementById("glossary-list");
    if (!input || !list) return;

    var terms = Array.prototype.slice.call(list.querySelectorAll(".term"));
    input.addEventListener("input", function () {
      var q = input.value.trim().toLowerCase();
      terms.forEach(function (term) {
        var match = !q || term.textContent.toLowerCase().indexOf(q) !== -1;
        term.hidden = !match;
      });
    });
  }

  function init() {
    mountDemos();
    initChapterNav();
    initFocusTransfer();
    initScrollspy();
    initProgress();
    initGlossaryFilter();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
