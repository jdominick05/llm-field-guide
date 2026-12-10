/*
 * The LLM Field Guide - runtime glue.
 *
 * Mounts every [data-demo] container, runs the table-of-contents scrollspy,
 * updates the reading progress bar and filters the glossary.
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

  /* --- Table of contents scrollspy -------------------------------- */

  function initScrollspy() {
    if (!("IntersectionObserver" in window)) return;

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
            link.setAttribute("aria-current", "true");
          }
        });
      },
      { rootMargin: "-42% 0px -50% 0px", threshold: 0 }
    );

    sections.forEach(function (section) {
      observer.observe(section);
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
