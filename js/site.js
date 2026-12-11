/*
 * The LLM Field Guide - scene shell.
 *
 * Classic script, no modules, no dependencies. Works from file://.
 *
 * Owns: theme (system default + saved choice, all [data-theme-toggle]
 * buttons in sync), the numbered scene nav (sidebar + mobile index
 * dialog, both rendered from ROUTES below), the hash router (one
 * scene visible, pager + document title + focus updates, back/forward
 * and direct links), and the lazy scene loader.
 *
 * Scene contract: js/scenes/<id>.js registers
 * window.LLMGuide.scenes.<id> = function (root) {} and builds all of
 * its DOM inside root, including exactly one <h1> and its short lede
 * (the shell renders no page-level heading or hero). css/scenes/<id>.css
 * is loaded with it and scoped under [data-scene="<id>"]. Scenes must
 * not touch the shell. If either file fails to load, or the module is
 * absent or throws, the shell renders a fallback card (with its own
 * <h1>) linking to guide.html#<id> instead of raising an error.
 *
 * Availability manifest: AVAILABLE_SCENES below lists the routes that
 * have shipped scene modules. A route not listed renders the fallback
 * card immediately without requesting its CSS/JS at all (no 404s, no
 * loading flash). When a new scene slice lands its js/scenes/<id>.js
 * and css/scenes/<id>.css, that same PR adds the route id here — the
 * one small shared edit a scene PR makes. The gate enforces that the
 * manifest and the files on disk cannot drift apart.
 *
 * Dialog helper: window.LLMGuide.ui.openDialog(dialog, trigger) and
 * LLMGuide.ui.closeDialog(dialog) - showModal with backdrop-click and
 * [data-close] handling, body scroll lock, and focus return. Scenes
 * use it for their fine-print drawers; the shell uses it for the
 * scene index.
 */
(function () {
  "use strict";

  window.LLMGuide = window.LLMGuide || {};
  window.LLMGuide.scenes = window.LLMGuide.scenes || {};

  /* ------------------------------------------------------------------ *
   * Routes - the single source for the sidebar, index dialog, pager
   * ------------------------------------------------------------------ */

  var ROUTES = [
    { id: "big-picture", no: "01", name: "The big picture" },
    { id: "tokens", no: "02", name: "Tokens" },
    { id: "embeddings", no: "03", name: "Embeddings" },
    { id: "attention", no: "04", name: "Attention" },
    { id: "transformer", no: "05", name: "The transformer block" },
    { id: "training", no: "06", name: "How models learn" },
    { id: "posttraining", no: "07", name: "Base to assistant" },
    { id: "inference", no: "08", name: "Inference and sampling" },
    { id: "context", no: "09", name: "Context and memory" },
    { id: "using", no: "10", name: "Using LLMs well" },
    { id: "limits", no: "11", name: "Where they fail" },
    { id: "efficiency", no: "12", name: "Speed and efficiency" },
    { id: "safety", no: "13", name: "Safety and alignment" }
  ];

  var byId = {};
  ROUTES.forEach(function (route) { byId[route.id] = route; });

  /* Availability manifest: routes with shipped scene modules. A scene
     slice adds its route id here in the same PR that lands its files;
     the gate fails if this list and js/scenes/ + css/scenes/ drift. */
  var AVAILABLE_SCENES = [
    "big-picture",
    "tokens",
    "embeddings",
    "attention",
    "transformer",
    "training",
    "posttraining",
    "inference",
    "context",
    "using",
    "limits",
    "efficiency",
    "safety"
  ];
  var availableScenes = {};
  AVAILABLE_SCENES.forEach(function (id) { availableScenes[id] = true; });

  var SITE_TITLE = "The LLM Field Guide";

  /* ------------------------------------------------------------------ *
   * Theme
   *
   * The page follows the system by default. The inline script in <head>
   * applies a saved choice before first paint; this keeps the toggle
   * labels and the saved preference in sync (all toggles, by delegation).
   * ------------------------------------------------------------------ */

  var darkQuery = window.matchMedia
    ? window.matchMedia("(prefers-color-scheme: dark)")
    : null;

  function resolvedTheme() {
    var set = document.documentElement.getAttribute("data-theme");
    if (set === "light" || set === "dark") return set;
    return darkQuery && darkQuery.matches ? "dark" : "light";
  }

  function syncThemeButtons() {
    var next = resolvedTheme() === "dark" ? "light" : "dark";
    Array.prototype.forEach.call(
      document.querySelectorAll("[data-theme-toggle]"),
      function (button) {
        button.textContent = next === "dark" ? "Dark" : "Light";
        button.setAttribute("aria-label", "Switch to " + next + " theme");
        button.setAttribute("title", "Switch to " + next + " theme");
      }
    );
  }

  function toggleTheme() {
    var next = resolvedTheme() === "dark" ? "light" : "dark";
    document.documentElement.setAttribute("data-theme", next);
    try {
      localStorage.setItem("llm-guide-theme", next);
    } catch (err) {}
    syncThemeButtons();
  }

  if (darkQuery) {
    if (typeof darkQuery.addEventListener === "function") {
      darkQuery.addEventListener("change", syncThemeButtons);
    } else if (typeof darkQuery.addListener === "function") {
      darkQuery.addListener(syncThemeButtons);
    }
  }

  /* ------------------------------------------------------------------ *
   * Dialogs (shell index + scene fine-print drawers)
   * ------------------------------------------------------------------ */

  function syncLock() {
    document.body.classList.toggle(
      "is-locked",
      Boolean(document.querySelector("dialog[open]"))
    );
  }

  function restoreFocus(dialog) {
    var target = dialog._returnFocus;
    dialog._returnFocus = null;
    if (target && target.isConnected && typeof target.focus === "function") {
      target.focus();
    }
  }

  var ui = {
    openDialog: function (dialog, trigger) {
      if (!dialog) return;
      dialog._returnFocus = trigger || document.activeElement;
      if (typeof dialog.showModal === "function") {
        if (!dialog.open) dialog.showModal();
      } else {
        dialog.setAttribute("open", "");
        var first = dialog.querySelector(
          "[data-close], button, a[href], input, textarea, select, [tabindex]"
        );
        if (first && typeof first.focus === "function") first.focus();
      }
      syncLock();
    },
    closeDialog: function (dialog, returnFocus) {
      if (!dialog) return;
      /* returnFocus === false: the caller is about to move focus itself
         (e.g. the router focusing the new scene title). */
      if (returnFocus === false) dialog._returnFocus = null;
      if (typeof dialog.close === "function" && dialog.open) {
        dialog.close();
      } else {
        dialog.removeAttribute("open");
      }
      syncLock();
      if (returnFocus !== false) restoreFocus(dialog);
    }
  };
  window.LLMGuide.ui = ui;

  /* 'close' does not bubble, so listen in the capture phase. Escape on a
     modal dialog closes it natively; keep the scroll lock and the focus
     return in sync for that path too. */
  document.addEventListener(
    "close",
    function (event) {
      syncLock();
      if (event.target && event.target._returnFocus) {
        restoreFocus(event.target);
      }
    },
    true
  );

  /* Scenes may call dialog.showModal() directly, bypassing
     ui.openDialog, so the scroll lock cannot rely on the helpers
     alone: keep body.is-locked in sync with ANY dialog's open
     attribute (including dialogs added to the DOM later). */
  ui.syncLock = syncLock;
  if (window.MutationObserver) {
    var dialogObserver = new window.MutationObserver(function () {
      syncLock();
    });
    dialogObserver.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["open"],
      childList: true,
      subtree: true
    });
  }

  /* ------------------------------------------------------------------ *
   * Nav rendering (sidebar + index dialog from the one ROUTES array)
   * ------------------------------------------------------------------ */

  var sceneListMount = document.querySelector("[data-scene-list]");
  var indexListMount = document.querySelector("[data-index-list]");
  var navLinks = {}; // route id -> [anchors]

  function buildNavList(mount) {
    if (!mount) return;
    mount.replaceChildren();
    ROUTES.forEach(function (route) {
      var li = document.createElement("li");
      var link = document.createElement("a");
      link.className = "scene-link";
      link.href = "#" + route.id;
      link.setAttribute("data-route", route.id);

      var no = document.createElement("span");
      no.className = "scene-no";
      no.textContent = "[" + route.no + "]";

      var name = document.createElement("span");
      name.className = "scene-name";
      name.textContent = route.name;

      link.appendChild(no);
      link.appendChild(name);
      li.appendChild(link);
      mount.appendChild(li);

      if (!navLinks[route.id]) navLinks[route.id] = [];
      navLinks[route.id].push(link);
    });
  }

  buildNavList(sceneListMount);
  /* The mobile index is a second render of the same data, never a copy
     of sidebar markup, so the two lists cannot drift apart. */
  buildNavList(indexListMount);

  function syncNav(route) {
    ROUTES.forEach(function (r) {
      (navLinks[r.id] || []).forEach(function (link) {
        var current = r.id === route.id;
        if (link.parentNode) link.parentNode.classList.toggle("is-current", current);
        if (current) link.setAttribute("aria-current", "page");
        else link.removeAttribute("aria-current");
      });
    });
    /* Keep the current route visible in the (scrollable) sidebar. */
    var links = navLinks[route.id] || [];
    for (var i = 0; i < links.length; i++) {
      var nav = links[i].closest ? links[i].closest(".sidebar-nav") : null;
      if (!nav) continue;
      var linkRect = links[i].getBoundingClientRect();
      var navRect = nav.getBoundingClientRect();
      nav.scrollTop +=
        linkRect.top - navRect.top - nav.clientHeight / 2 + linkRect.height / 2;
      break;
    }
  }

  /* ------------------------------------------------------------------ *
   * Pager
   * ------------------------------------------------------------------ */

  var pagerPrev = document.querySelector("[data-pager-prev]");
  var pagerNext = document.querySelector("[data-pager-next]");
  var pagerCurrent = document.querySelector("[data-pager-current]");

  function setPagerLink(link, route) {
    if (!link) return;
    if (!route) {
      link.hidden = true;
      return;
    }
    link.hidden = false;
    link.href = "#" + route.id;
    var no = link.querySelector(".pager-no");
    var name = link.querySelector(".pager-name");
    if (no) no.textContent = "[" + route.no + "]";
    if (name) name.textContent = route.name;
    /* No aria-label: the accessible name is the visible "[no] Name"
       text (the arrows are aria-hidden), so the name can never drift
       from what sighted users see. The <nav> carries the context. */
    link.removeAttribute("aria-label");
  }

  function syncPager(route, index) {
    setPagerLink(pagerPrev, ROUTES[index - 1] || null);
    setPagerLink(pagerNext, ROUTES[index + 1] || null);
    if (pagerCurrent) {
      pagerCurrent.textContent = route.no + " / " + ROUTES.length;
    }
  }

  /* ------------------------------------------------------------------ *
   * Lazy scene loader
   * ------------------------------------------------------------------ */

  var sceneMount = document.querySelector("[data-scene-root]");
  var sections = {};   // route id -> <section data-scene="id">
  var cssState = {};   // route id -> Promise<boolean>
  var jsState = {};    // route id -> Promise<boolean>
  var settled = {};    // route id -> true once mounted or fallback shown

  function ensureSection(route) {
    if (sections[route.id]) return sections[route.id];
    var section = document.createElement("section");
    section.className = "scene-section";
    section.setAttribute("data-scene", route.id);
    section.id = "scene-" + route.id;
    section.setAttribute("aria-label", route.name);
    section.tabIndex = -1;
    section.hidden = true;
    sceneMount.appendChild(section);
    sections[route.id] = section;
    return section;
  }

  function loadStylesheet(id) {
    if (cssState[id]) return cssState[id];
    cssState[id] = new Promise(function (resolve) {
      var link = document.createElement("link");
      link.rel = "stylesheet";
      link.href = "css/scenes/" + id + ".css";
      link.onload = function () { resolve(true); };
      link.onerror = function () { resolve(false); };
      document.head.appendChild(link);
    });
    return cssState[id];
  }

  function loadScript(id) {
    if (jsState[id]) return jsState[id];
    jsState[id] = new Promise(function (resolve) {
      var done = false;
      var timer = window.setTimeout(function () {
        if (!done) { done = true; resolve(false); }
      }, 5000);
      var script = document.createElement("script");
      script.src = "js/scenes/" + id + ".js";
      script.onload = function () {
        if (!done) { done = true; window.clearTimeout(timer); resolve(true); }
      };
      script.onerror = function () {
        if (!done) { done = true; window.clearTimeout(timer); resolve(false); }
      };
      document.body.appendChild(script);
    });
    return jsState[id];
  }

  function renderLoading(section) {
    section.setAttribute("aria-busy", "true");
    section.replaceChildren();
    var p = document.createElement("p");
    p.className = "scene-loading";
    p.setAttribute("role", "status");
    p.textContent = "Loading scene…";
    section.appendChild(p);
  }

  function renderFallback(section, route) {
    section.removeAttribute("aria-busy");
    section.replaceChildren();

    var card = document.createElement("div");
    card.className = "fallback-card";

    var kicker = document.createElement("p");
    kicker.className = "fallback-kicker";
    kicker.textContent = "[" + route.no + "] " + route.name;

    /* The fallback card carries the page's only <h1> when no scene
       module is there to provide one. */
    var title = document.createElement("h1");
    title.className = "fallback-title";
    title.textContent = "Read it in the guide";

    var text = document.createElement("p");
    text.className = "fallback-text";
    text.textContent =
      "This interactive scene has not landed yet. " +
      "The complete chapter is in the current guide.";

    var link = document.createElement("a");
    link.className = "btn fallback-link";
    link.href = "guide.html#" + route.id;
    link.textContent = "Read " + route.name + " in the guide ";
    var mark = document.createElement("span");
    mark.className = "btn-mark";
    mark.setAttribute("aria-hidden", "true");
    mark.textContent = "→";
    link.appendChild(mark);

    card.appendChild(kicker);
    card.appendChild(title);
    card.appendChild(text);
    card.appendChild(link);
    section.appendChild(card);
  }

  /* Focus lands on the scene-owned <h1> once the scene (or its
     fallback card) has settled; until then the request is remembered
     and dropped if the user has already moved on to another route. */
  var pendingFocusId = null;

  function focusSceneHeading(section) {
    var heading = section.querySelector("h1");
    /* A scene-built heading is not focusable by default; lend it a
       programmatic tabindex (only if the scene did not set one). */
    if (heading && !heading.hasAttribute("tabindex")) heading.tabIndex = -1;
    var target = heading || section;
    try {
      target.focus({ preventScroll: true });
    } catch (err) {
      target.focus();
    }
  }

  function settleFocus(route, section) {
    if (pendingFocusId === route.id && currentRoute === route) {
      pendingFocusId = null;
      focusSceneHeading(section);
    }
  }

  function loadScene(route, section) {
    if (settled[route.id]) return;
    if (!availableScenes[route.id]) {
      /* Not in the manifest: show the fallback immediately. No <link>
         or <script> is injected, so unbuilt routes make no requests
         (no 404s) and there is no loading flash. */
      settled[route.id] = true;
      renderFallback(section, route);
      settleFocus(route, section);
      return;
    }
    renderLoading(section);

    Promise.all([loadStylesheet(route.id), loadScript(route.id)]).then(
      function (results) {
        if (settled[route.id]) return;
        var cssOk = results[0];
        var jsOk = results[1];
        var mount = window.LLMGuide.scenes
          ? window.LLMGuide.scenes[route.id]
          : null;

        if (cssOk && jsOk && typeof mount === "function") {
          try {
            section.replaceChildren();
            mount(section);
          } catch (err) {
            settled[route.id] = true;
            renderFallback(section, route);
            settleFocus(route, section);
            return;
          }
          if (section.children.length === 0) {
            settled[route.id] = true;
            renderFallback(section, route);
            settleFocus(route, section);
            return;
          }
          settled[route.id] = true;
          section.removeAttribute("aria-busy");
          settleFocus(route, section);
          return;
        }

        settled[route.id] = true;
        renderFallback(section, route);
        settleFocus(route, section);
      }
    );
  }

  /* ------------------------------------------------------------------ *
   * Router
   * ------------------------------------------------------------------ */

  var indexDialog = document.getElementById("index-dialog");
  var currentRoute = null;

  function activate(route, opts) {
    var options = opts || {};
    currentRoute = route;
    var index = ROUTES.indexOf(route);

    /* Close every open dialog (the index and any scene-owned
       fine-print drawer) BEFORE hiding sections: a modal left open
       would sit in the top layer over the new scene and leave the
       document inert with focus trapped. Focus return is suppressed
       so focus cannot land on a trigger inside the section about to
       be hidden (a scene's own close listener focusing its hidden
       opener is likewise a no-op); the router moves focus to the new
       scene's heading below. */
    Array.prototype.forEach.call(
      document.querySelectorAll("dialog[open]"),
      function (dialog) {
        ui.closeDialog(dialog, false);
      }
    );
    syncLock();

    /* The shell owns the document title only; the visible <h1> belongs
       to the scene (or to the fallback card when there is no scene). */
    document.title = route.name + " - " + SITE_TITLE;

    syncNav(route);
    syncPager(route, index);

    ROUTES.forEach(function (r) {
      var section = sections[r.id];
      if (section) section.hidden = r.id !== route.id;
    });
    var section = ensureSection(route);
    section.hidden = false;
    loadScene(route, section);

    if (options.scroll !== false) {
      window.scrollTo(0, 0);
    }
    if (options.focus) {
      if (settled[route.id]) {
        pendingFocusId = null;
        focusSceneHeading(section);
      } else {
        pendingFocusId = route.id;
      }
    } else if (pendingFocusId === route.id) {
      pendingFocusId = null;
    }
  }

  function routeFromHash(hash, isBoot) {
    var id = (hash || "").replace(/^#/, "");
    /* The skip link targets #scene (the <main> landmark); after boot
       that is not a route change and must not reset the current scene.
       But a page loaded directly at #scene has no current scene yet,
       so boot activates the default route (with boot's no-focus
       semantics: handleHash(false, true) never moves focus). */
    if (id === "scene") return isBoot ? ROUTES[0] : null;
    return byId[id] || ROUTES[0];
  }

  function handleHash(focus, isBoot) {
    var route = routeFromHash(window.location.hash, isBoot);
    if (!route) return;
    if (window.location.hash !== "#" + route.id) {
      try {
        window.history.replaceState(null, "", "#" + route.id);
      } catch (err) {
        window.location.hash = route.id;
      }
    }
    activate(route, { focus: Boolean(focus) });
  }

  window.addEventListener("hashchange", function () {
    if (window.location.hash === "#scene") return;
    handleHash(true);
  });

  /* ------------------------------------------------------------------ *
   * Global click delegation: theme toggles, dialog open/close, and
   * closing the index when its current-route link is clicked (that
   * click changes no hash, so no hashchange will fire).
   * ------------------------------------------------------------------ */

  document.addEventListener("click", function (event) {
    var target = event.target;
    if (!target || !target.closest) return;

    var themeButton = target.closest("[data-theme-toggle]");
    if (themeButton) {
      toggleTheme();
      return;
    }

    var openIndex = target.closest("[data-open-index]");
    if (openIndex) {
      ui.openDialog(indexDialog, openIndex);
      return;
    }

    var closeButton = target.closest("[data-close]");
    if (closeButton) {
      var dialog = closeButton.closest("dialog");
      if (dialog) ui.closeDialog(dialog);
      return;
    }

    if (target.tagName === "DIALOG" && target.open) {
      /* Backdrop click: the dialog element itself was the target. */
      ui.closeDialog(target);
      return;
    }

    var navLink = target.closest("a.scene-link");
    if (
      navLink &&
      indexDialog &&
      indexDialog.open &&
      currentRoute &&
      navLink.getAttribute("href") === "#" + currentRoute.id
    ) {
      ui.closeDialog(indexDialog, false);
      if (settled[currentRoute.id]) {
        pendingFocusId = null;
        focusSceneHeading(sections[currentRoute.id]);
      } else {
        pendingFocusId = currentRoute.id;
      }
    }
  });

  /* ------------------------------------------------------------------ *
   * Boot
   * ------------------------------------------------------------------ */

  syncThemeButtons();
  handleHash(false, true);
})();
