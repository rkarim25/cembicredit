/** Run in <head> — enable natural browser Back/Forward scroll restoration. */
(function () {
  if ("scrollRestoration" in history) {
    history.scrollRestoration = "auto";
  }
})();
