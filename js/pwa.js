// Registers the offline service worker, only over https (not on file:// nor plain http).
if (location.protocol === "https:" && "serviceWorker" in navigator) {
  try { navigator.serviceWorker.register("sw.js").catch(function () {}); } catch (e) {}
}
