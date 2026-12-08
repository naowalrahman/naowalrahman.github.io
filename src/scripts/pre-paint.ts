// Inlined verbatim into every page's <head> (imported with `?raw`), so it must stay
// self-contained, plain-JavaScript syntax: no imports, exports or type annotations.
// It runs before first paint and sets the attributes CSS needs for that first frame:
// - data-theme: the visitor's saved theme. Light is the default; storage that throws
//   (blocked cookies, sandboxed frames) leaves it light.
// - data-js: scripts run, so menus and tabs are laid out in their enhanced form
//   from the start instead of shifting once the page's scripts attach.
// - data-entry: the visitor arrived from outside the site, so the navbar fades in;
//   moving between the site's own pages it stays put.
(function () {
    var root = document.documentElement;
    var theme = "light";
    try {
        if (window.localStorage.getItem("theme") === "dark") {
            theme = "dark";
        }
    } catch {
        // Storage is unavailable; keep the default.
    }
    root.setAttribute("data-theme", theme);
    root.setAttribute("data-js", "");
    if (!document.referrer || new URL(document.referrer).origin !== window.location.origin) {
        root.setAttribute("data-entry", "");
    }
})();
