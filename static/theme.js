/* theme.js
   Light / Night toggle. Saves the choice in localStorage and
   falls back to the system setting when nothing is saved.

   Load it in <head> (no "defer") so the theme is applied
   before the page paints and there is no flash of the wrong colours.
*/
(function () {
  var KEY = "theme";
  var root = document.documentElement;

  function systemTheme() {
    return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  }

  function savedTheme() {
    try { return localStorage.getItem(KEY); } catch (e) { return null; }
  }

  function currentTheme() {
    return root.getAttribute("data-theme") || systemTheme();
  }

  function updateButton() {
    var btn = document.getElementById("themeToggle");
    if (!btn) return;
    var isDark = currentTheme() === "dark";
    btn.setAttribute("aria-pressed", String(isDark));
    btn.setAttribute("aria-label", isDark ? "Switch to light mode" : "Switch to night mode");
    var label = btn.querySelector(".theme-label");
    if (label) label.textContent = isDark ? "Light mode" : "Night mode";
  }

  function applyTheme(theme, persist) {
    root.setAttribute("data-theme", theme);
    if (persist) {
      try { localStorage.setItem(KEY, theme); } catch (e) {}
    }
    updateButton();
  }

  // 1) Apply saved choice immediately (runs in <head>)
  var saved = savedTheme();
  if (saved === "light" || saved === "dark") {
    root.setAttribute("data-theme", saved);
  }

  // 2) Wire up the button once the DOM exists
  document.addEventListener("DOMContentLoaded", function () {
    var btn = document.getElementById("themeToggle");
    if (btn) {
      btn.addEventListener("click", function () {
        applyTheme(currentTheme() === "dark" ? "light" : "dark", true);
      });
    }
    updateButton();
  });

  // 3) Follow system changes only if the user has not chosen manually
  window.matchMedia("(prefers-color-scheme: dark)").addEventListener("change", function () {
    if (!savedTheme()) {
      root.removeAttribute("data-theme");
      updateButton();
    }
  });
})();