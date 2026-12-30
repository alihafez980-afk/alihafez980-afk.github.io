// OneSignal web push: separate scope (/push/onesignal/), never replaces the PWA sw.js.
window.OneSignalDeferred = window.OneSignalDeferred || [];
window.OneSignalReady = new Promise(function (resolve) {
  window.__oneSignalResolve = resolve;
});
window.OneSignalDeferred.push(async function (OneSignal) {
  try {
    await OneSignal.init({
      appId: "aa845f81-779b-4810-a22d-ec0a79efaa5a",
      serviceWorkerPath: "push/onesignal/OneSignalSDKWorker.js",
      serviceWorkerParam: { scope: "/push/onesignal/" },
      autoResubscribe: true,
      notifyButton: { enable: false },
      promptOptions: { slidedown: { prompts: [{ type: "push", autoPrompt: false }] } },
    });
    window.__oneSignalResolve(OneSignal);
  } catch (e) {
    window.__oneSignalResolve(null);
  }
});
