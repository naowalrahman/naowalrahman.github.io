// Inlined verbatim into every page's <head> (imported with `?raw`), so it must stay
// self-contained, plain-JavaScript syntax: no imports, exports or type annotations.
// It runs before first paint to apply the visitor's saved theme. Light is the
// default; storage that throws (blocked cookies, sandboxed frames) leaves it light.
(function () {
    var theme = "light";
    try {
        if (window.localStorage.getItem("theme") === "dark") {
            theme = "dark";
        }
    } catch {
        // Storage is unavailable; keep the default.
    }
    document.documentElement.setAttribute("data-theme", theme);
})();
