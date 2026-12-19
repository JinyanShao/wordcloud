(function () {
  try {
    var q = new URLSearchParams(location.search).get('lang');
    var l = (q || localStorage.getItem('wordcloud.ui.lang') || 'zh').toLowerCase();
    if (l === 'fr') {
      document.documentElement.lang = l;
      document.documentElement.dataset.i18nPending = '1';
      setTimeout(function () { delete document.documentElement.dataset.i18nPending; }, 700);
    }
  } catch (_) {}
})();
