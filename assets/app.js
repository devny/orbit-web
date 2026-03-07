(function () {
  var App = {
    storageKey: "orbit_order_v1",
    reportKey: "orbit_report_v1",

    track: function (event, payload) {
      var item = {
        event: event,
        payload: payload || {},
        timestamp: new Date().toISOString(),
      };
      try {
        var history = JSON.parse(localStorage.getItem("orbit_events_v1") || "[]");
        history.push(item);
        localStorage.setItem("orbit_events_v1", JSON.stringify(history));
      } catch (e) {
        // ignore telemetry storage failures
      }
      console.log("[track]", item);
    },

    getParams: function () {
      return new URLSearchParams(window.location.search);
    },

    loadOrder: function () {
      try {
        return JSON.parse(localStorage.getItem(this.storageKey) || "null");
      } catch (e) {
        return null;
      }
    },

    saveOrder: function (data) {
      localStorage.setItem(this.storageKey, JSON.stringify(data));
    },

    clearOrder: function () {
      localStorage.removeItem(this.storageKey);
      localStorage.removeItem(this.reportKey);
    },

    initLanding: function () {
      this.track("view_landing", { page: "landing" });
      var params = this.getParams();
      if (params.get("reset") === "1") {
        this.clearOrder();
      }
    },
  };

  window.App = App;

  document.addEventListener("DOMContentLoaded", function () {
    if (window.location.pathname === "/" || window.location.pathname.endsWith("index.html")) {
      App.initLanding();
    }
  });
})();
