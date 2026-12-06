(function () {
  try {
    var theme = localStorage.getItem('vb_theme');
    if (!theme) {
      theme = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches
        ? 'dark'
        : 'light';
    }
    var queryTheme = new URLSearchParams(location.search).get('theme');
    if (queryTheme) theme = queryTheme;
    document.documentElement.setAttribute('data-theme', theme);
  } catch (e) {}
})();
