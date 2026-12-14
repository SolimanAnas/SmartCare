// Apply the saved app theme before the reviewer styles load.
(() => {
  "use strict";
  const theme = window.SmartTheme;
  if (!theme) return;
  theme.init();
  addEventListener("storage", (event) => {
    if (event.key === "theme" || event.key === null) theme.init();
  });
  addEventListener("pageshow", (event) => {
    if (event.persisted) theme.init();
  });
})();
