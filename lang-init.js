(function () {
  try {
    var q = (new URLSearchParams(location.search).get('lang') || '').toLowerCase();
    var s = (localStorage.getItem('wordcloud.ui.lang') || '').toLowerCase();
    var l = (q === 'fr' || q === 'zh') ? q : ((s === 'fr' || s === 'zh') ? s : 'fr');
    if (l === 'zh') {
      document.documentElement.lang = 'zh-CN';
      document.documentElement.dataset.i18nPending = '1';
      setTimeout(function () { delete document.documentElement.dataset.i18nPending; }, 700);
    }
  } catch (_) {}
})();
