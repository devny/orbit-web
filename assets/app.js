(function () {
  var App = {
    storageKey: "orbit_order_v1",
    reportKey: "orbit_report_v1",
    ordersKey: "orbit_orders_v1",
    reportsKey: "orbit_reports_v1",
    authKey: "orbit_auth_v1",
    eventKey: "orbit_events_v1",

    products: {
      "today-990": { id: "today-990", name: "오늘의 사주 리포트", price: 990 },
      "match-990": { id: "match-990", name: "궁합 리포트", price: 990 },
      "month-1900": { id: "month-1900", name: "2026 신년운세 리포트", price: 1900 },
    },

    authProfiles: {
      naver: { provider: "naver", name: "네이버 사용자", email: "naver.user@example.com" },
      kakao: { provider: "kakao", name: "카카오 사용자", email: "kakao.user@example.com" },
      google: { provider: "google", name: "구글 사용자", email: "google.user@example.com" },
    },

    oauthProviders: {
      naver: {
        label: "네이버",
        authUrl: "https://nid.naver.com/oauth2.0/authorize",
        scope: "",
      },
      kakao: {
        label: "카카오",
        authUrl: "https://kauth.kakao.com/oauth/authorize",
        scope: "profile_nickname account_email",
      },
      google: {
        label: "구글",
        authUrl: "https://accounts.google.com/o/oauth2/v2/auth",
        scope: "openid email profile",
      },
    },

    track: function (event, payload) {
      var item = {
        event: event,
        payload: payload || {},
        timestamp: new Date().toISOString(),
      };
      try {
        var history = JSON.parse(localStorage.getItem(this.eventKey) || "[]");
        history.push(item);
        localStorage.setItem(this.eventKey, JSON.stringify(history));
      } catch (e) {
        // ignore telemetry storage failures
      }
      console.log("[track]", item);
    },

    getParams: function () {
      return new URLSearchParams(window.location.search);
    },

    getOAuthConfig: function () {
      if (window.ORBIT_OAUTH_CONFIG && typeof window.ORBIT_OAUTH_CONFIG === "object") {
        return window.ORBIT_OAUTH_CONFIG;
      }
      return {};
    },

    getProviderConfig: function (provider) {
      var config = this.getOAuthConfig();
      return config[provider] || null;
    },

    isRealOAuthEnabled: function (provider) {
      var providerConfig = this.getProviderConfig(provider);
      return !!(
        providerConfig &&
        providerConfig.enabled &&
        providerConfig.clientId &&
        providerConfig.redirectUri
      );
    },

    createStateToken: function (payload) {
      return btoa(unescape(encodeURIComponent(JSON.stringify(payload))));
    },

    parseStateToken: function (value) {
      if (!value) {
        return null;
      }
      try {
        return JSON.parse(decodeURIComponent(escape(atob(value))));
      } catch (e) {
        return null;
      }
    },

    buildOAuthUrl: function (provider, redirect) {
      var base = this.oauthProviders[provider];
      var providerConfig = this.getProviderConfig(provider);
      if (!base || !providerConfig) {
        return null;
      }

      var state = this.createStateToken({
        provider: provider,
        redirect: redirect || "index.html",
        issuedAt: new Date().toISOString(),
      });

      var params = {
        response_type: "code",
        client_id: providerConfig.clientId,
        redirect_uri: providerConfig.redirectUri,
        state: state,
      };

      if (provider === "google") {
        params.scope = base.scope;
        params.access_type = "offline";
        params.prompt = "consent";
      }

      if (provider === "kakao") {
        params.scope = base.scope;
      }

      var query = new URLSearchParams(params);
      return base.authUrl + "?" + query.toString();
    },

    callApi: function (url, options) {
      return fetch(url, options || {}).then(function (response) {
        return response.text().then(function (text) {
          var json;
          try {
            json = text ? JSON.parse(text) : {};
          } catch (error) {
            json = { raw: text };
          }
          return {
            ok: response.ok,
            status: response.status,
            json: json,
          };
        });
      });
    },

    apiPath: function (pathname) {
      var base = window.ORBIT_API_BASE_URL || "";
      return base + pathname;
    },

    createOrderWithApi: function (payload) {
      return this.callApi(this.apiPath("/api/orders"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      }).then(function (response) {
        if (response.ok && response.json && response.json.order) {
          return response.json.order;
        }
        throw new Error("order api unavailable");
      });
    },

    payOrderWithApi: function (orderId, payload) {
      return this.callApi(this.apiPath("/api/orders/" + encodeURIComponent(orderId) + "/pay"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      }).then(function (response) {
        if (response.ok && response.json && response.json.order && response.json.report) {
          return response.json;
        }
        throw new Error("pay api unavailable");
      });
    },

    fetchOrderWithApi: function (orderId) {
      return this.callApi(this.apiPath("/api/orders/" + encodeURIComponent(orderId)), {
        method: "GET",
      }).then(function (response) {
        if (response.ok && response.json && response.json.order) {
          return response.json.order;
        }
        throw new Error("order fetch unavailable");
      });
    },

    fetchReportWithApi: function (orderId) {
      return this.callApi(this.apiPath("/api/reports/" + encodeURIComponent(orderId)), {
        method: "GET",
      }).then(function (response) {
        if (response.ok && response.json && response.json.report) {
          return response.json.report;
        }
        throw new Error("report fetch unavailable");
      });
    },

    loadAuth: function () {
      try {
        return JSON.parse(localStorage.getItem(this.authKey) || "null");
      } catch (e) {
        return null;
      }
    },

    saveAuth: function (auth) {
      localStorage.setItem(this.authKey, JSON.stringify(auth));
    },

    clearAuth: function () {
      localStorage.removeItem(this.authKey);
    },

    loginWithProvider: function (provider) {
      var profile = this.authProfiles[provider];
      if (!profile) {
        return null;
      }
      var auth = {
        provider: profile.provider,
        name: profile.name,
        email: profile.email,
        loggedInAt: new Date().toISOString(),
      };
      this.saveAuth(auth);
      this.track("login_success", { provider: provider });
      return auth;
    },

    startProviderLogin: function (provider, redirect) {
      if (this.isRealOAuthEnabled(provider)) {
        var oauthUrl = this.buildOAuthUrl(provider, redirect);
        if (oauthUrl) {
          this.track("login_start", { provider: provider, mode: "oauth" });
          window.location.href = oauthUrl;
          return;
        }
      }

      this.track("login_start", { provider: provider, mode: "mock" });
      var auth = this.loginWithProvider(provider);
      if (!auth) {
        return;
      }
      this.showToast(auth.provider.toUpperCase() + " 로그인 완료");
      setTimeout(function () {
        window.location.href = redirect || "index.html";
      }, 220);
    },

    logout: function () {
      var auth = this.loadAuth();
      this.clearAuth();
      this.track("logout", { provider: auth ? auth.provider : "unknown" });
    },

    requireAuth: function () {
      var auth = this.loadAuth();
      if (auth) {
        return auth;
      }
      var redirectTarget = window.location.pathname.split("/").pop() || "index.html";
      var query = window.location.search || "";
      window.location.href = "login.html?redirect=" + encodeURIComponent(redirectTarget + query);
      return null;
    },

    renderAuthUI: function () {
      var slot = document.getElementById("authActions");
      if (!slot) {
        return;
      }

      var auth = this.loadAuth();
      if (!auth) {
        slot.innerHTML =
          '<a class="auth-link" href="login.html">로그인</a>' +
          '<a class="auth-link auth-link-primary" href="login.html">회원가입</a>';
        return;
      }

      slot.innerHTML =
        '<div class="auth-user">' +
        '<span class="auth-avatar">' +
        auth.provider.charAt(0).toUpperCase() +
        "</span>" +
        '<div class="auth-meta">' +
        "<strong>" +
        auth.name +
        "</strong>" +
        "<span>" +
        auth.provider.toUpperCase() +
        "</span>" +
        "</div>" +
        '<button id="logoutButton" class="auth-link" type="button">로그아웃</button>' +
        "</div>";

      var logoutButton = document.getElementById("logoutButton");
      if (logoutButton) {
        logoutButton.addEventListener("click", function () {
          App.logout();
          App.showToast("로그아웃되었습니다.");
          App.renderAuthUI();
        });
      }
    },

    productById: function (productId) {
      return this.products[productId] || this.products["today-990"];
    },

    syncProductTabs: function (productId) {
      var tabs = document.querySelectorAll(".product-tab");
      if (!tabs || !tabs.length) {
        return;
      }
      tabs.forEach(function (tab) {
        var active = (tab.dataset.productId || "") === (productId || "today-990");
        tab.classList.toggle("product-tab-active", active);
      });
    },

    formatPrice: function (value) {
      return Number(value || 0).toLocaleString("ko-KR") + "원";
    },

    createOrderId: function () {
      return "ORD-" + Date.now();
    },

    loadOrders: function () {
      try {
        var orders = JSON.parse(localStorage.getItem(this.ordersKey) || "[]");
        if (Array.isArray(orders) && orders.length) {
          return orders;
        }
      } catch (e) {
        // fallback to legacy key
      }
      var legacy = localStorage.getItem(this.storageKey);
      if (!legacy) {
        return [];
      }
      try {
        var order = JSON.parse(legacy);
        return order ? [order] : [];
      } catch (e) {
        return [];
      }
    },

    loadOrder: function (orderId) {
      var orders = this.loadOrders();
      if (!orders.length) {
        return null;
      }
      if (!orderId) {
        return orders[orders.length - 1];
      }
      return (
        orders.find(function (order) {
          return order.id === orderId;
        }) || null
      );
    },

    saveOrders: function (orders) {
      localStorage.setItem(this.ordersKey, JSON.stringify(orders));
      if (orders.length) {
        localStorage.setItem(this.storageKey, JSON.stringify(orders[orders.length - 1]));
      }
    },

    saveOrder: function (data) {
      var orders = this.loadOrders();
      var found = false;
      var next = orders.map(function (order) {
        if (order.id === data.id) {
          found = true;
          return data;
        }
        return order;
      });
      if (!found) {
        next.push(data);
      }
      this.saveOrders(next);
    },

    loadReports: function () {
      try {
        var reports = JSON.parse(localStorage.getItem(this.reportsKey) || "[]");
        if (Array.isArray(reports) && reports.length) {
          return reports;
        }
      } catch (e) {
        // fallback to legacy key
      }
      var legacy = localStorage.getItem(this.reportKey);
      if (!legacy) {
        return [];
      }
      try {
        var report = JSON.parse(legacy);
        return report ? [report] : [];
      } catch (e) {
        return [];
      }
    },

    loadReport: function (orderId) {
      var reports = this.loadReports();
      if (!reports.length) {
        return null;
      }
      if (!orderId) {
        return reports[reports.length - 1];
      }
      return (
        reports.find(function (report) {
          return report.orderId === orderId;
        }) || null
      );
    },

    saveReports: function (reports) {
      localStorage.setItem(this.reportsKey, JSON.stringify(reports));
      if (reports.length) {
        localStorage.setItem(this.reportKey, JSON.stringify(reports[reports.length - 1]));
      }
    },

    saveReport: function (report) {
      var reports = this.loadReports();
      var found = false;
      var next = reports.map(function (item) {
        if (item.orderId === report.orderId) {
          found = true;
          return report;
        }
        return item;
      });
      if (!found) {
        next.push(report);
      }
      this.saveReports(next);
    },

    loadEvents: function () {
      try {
        return JSON.parse(localStorage.getItem(this.eventKey) || "[]");
      } catch (e) {
        return [];
      }
    },

    clearOrder: function () {
      localStorage.removeItem(this.storageKey);
      localStorage.removeItem(this.reportKey);
      localStorage.removeItem(this.ordersKey);
      localStorage.removeItem(this.reportsKey);
    },

    clearAllData: function () {
      localStorage.removeItem(this.storageKey);
      localStorage.removeItem(this.reportKey);
      localStorage.removeItem(this.ordersKey);
      localStorage.removeItem(this.reportsKey);
      localStorage.removeItem(this.authKey);
      localStorage.removeItem(this.eventKey);
    },

    showToast: function (message) {
      var toast = document.getElementById("appToast");
      if (!toast) {
        return;
      }
      toast.textContent = message;
      toast.classList.add("visible");
      clearTimeout(this._toastTimer);
      this._toastTimer = setTimeout(function () {
        toast.classList.remove("visible");
      }, 1800);
    },

    checksum: function (seed) {
      var s = (seed || "").replace(/\D/g, "");
      var sum = 0;
      for (var i = 0; i < s.length; i += 1) {
        sum += Number(s[i]) * (i + 3);
      }
      return sum;
    },

    generateReport: function (order) {
      var base = this.checksum(order.input.birthDate + (order.input.birthTime || ""));
      var cycle = (base % 7) + 1;
      var scores = {
        "연애": 52 + ((base + 11) % 43),
        "금전": 48 + ((base + 17) % 45),
        "직장": 50 + ((base + 23) % 44),
        "관계": 46 + ((base + 29) % 47),
      };

      var templates = {
        "today-990": {
          summaries: [
            "오늘은 속도보다 정확성이 성과를 만듭니다.",
            "작은 정리가 큰 효율을 만드는 흐름입니다.",
            "감정 반응보다 사실 확인이 좋은 결과를 만듭니다.",
          ],
          energyKeywords: ["정리 우세", "사실 우세", "속도 조절"],
          energyDescriptions: [
            "오늘의 운은 감각보다 정리 능력에서 올라갑니다.",
            "감정 해석보다 데이터와 맥락 확인이 더 잘 맞는 날입니다.",
            "서두르기보다 호흡을 나누면 오히려 결과가 빨라집니다.",
          ],
          timingWindows: ["오전 9:00~11:00", "오후 1:00~3:00", "저녁 7:00 전"],
          timingDescriptions: [
            "중요한 결정은 오전 집중 시간대에 내리는 편이 유리합니다.",
            "연락과 제안은 점심 이후가 반응이 부드럽습니다.",
            "늦은 밤 결정보다는 오늘 안에 정리만 해두는 편이 낫습니다.",
          ],
          pushActions: [
            "밀어도 되는 것: 미뤄둔 정리, 가격 비교, 확인 전화",
            "밀어도 되는 것: 짧은 제안, 일정 확정, 할 일 구조화",
            "밀어도 되는 것: 기준 정리, 문서화, 우선순위 재배치",
          ],
          holdActions: [
            "미루는 게 나은 것: 감정적인 즉답, 충동 결제, 관계 단정",
            "미루는 게 나은 것: 증거 없는 확신, 밤 시간대 큰 결정",
            "미루는 게 나은 것: 한 번에 여러 약속 잡기, 무리한 낙관",
          ],
          guides: [
            "오전에는 정리, 오후에는 실행 순서로 움직이면 좋습니다.",
            "메시지는 짧고 명확하게 전달하면 오해를 줄일 수 있습니다.",
            "결정 전 체크리스트를 한번 더 확인하면 실수를 줄일 수 있습니다.",
          ],
          cautions: [
            "확인되지 않은 정보로 판단을 서두르지 않는 것이 좋습니다.",
            "일정 과밀 상태에서는 우선순위를 3개 이내로 줄이세요.",
            "감정이 흔들릴 때는 즉답보다 보류가 유리합니다.",
          ],
          details:
            "오늘의 흐름은 기본기에 집중할수록 안정적입니다. 중요한 대화에서는 결론을 먼저 전달하고, 이유를 덧붙이면 이해도가 높아집니다. 금전 판단은 즉흥 결정보다 기록 기반 검토가 유리합니다.",
        },
        "match-990": {
          summaries: [
            "관계에서는 표현의 타이밍이 분위기를 좌우합니다.",
            "말의 양보다 핵심의 명확성이 관계 안정에 유리합니다.",
            "상대의 관점을 먼저 확인하면 갈등을 줄일 수 있습니다.",
          ],
          energyKeywords: ["대화 조율", "리듬 확인", "온도 조절"],
          energyDescriptions: [
            "궁합의 핵심은 감정의 크기보다 말의 순서를 맞추는 데 있습니다.",
            "잘 맞는 관계도 오늘은 반응 속도보다 리듬이 중요합니다.",
            "관계 운은 표현 강도보다 상대가 받아들이는 온도에서 갈립니다.",
          ],
          timingWindows: ["오후 12:00~2:00", "오후 6:00 전", "잠들기 전 대화는 보류"],
          timingDescriptions: [
            "먼저 가볍게 분위기를 풀고 본론으로 들어가면 흐름이 좋습니다.",
            "관계 확인 대화는 피곤하기 전 타이밍이 안정적입니다.",
            "늦은 밤의 대화는 감정 왜곡이 커질 수 있어 피하는 편이 좋습니다.",
          ],
          pushActions: [
            "밀어도 되는 것: 안부 연락, 오해 정리, 짧은 약속 제안",
            "밀어도 되는 것: 공감 표현, 관계의 기준 확인, 솔직한 요청",
            "밀어도 되는 것: 먼저 듣기, 한 문장 요약, 다음 행동 제안",
          ],
          holdActions: [
            "미루는 게 나은 것: 답을 재촉하는 말, 감정 검사, 단정적 표현",
            "미루는 게 나은 것: 상대 의도를 추측해 결론내리는 행동",
            "미루는 게 나은 것: 과거 이야기 재소환, 서운함 몰아붙이기",
          ],
          guides: [
            "먼저 공감 한 문장, 다음에 제안 한 문장 순서로 대화해 보세요.",
            "문제를 바로 해결하려 하기보다 감정 상태를 먼저 확인하세요.",
            "약속은 짧게 정리해 메시지로 남기면 신뢰가 높아집니다.",
          ],
          cautions: [
            "추측성 표현은 관계 피로를 키울 수 있으니 피하는 것이 좋습니다.",
            "답장을 재촉하기보다 여유 시간을 두는 편이 안정적입니다.",
            "감정이 큰 상태에서는 결론보다 사실 정리가 먼저입니다.",
          ],
          details:
            "궁합 흐름은 상호 리듬을 맞추는 방식에서 차이가 납니다. 오늘은 상대의 반응을 먼저 확인한 뒤 요청을 전달하면 소통 효율이 높아집니다. 오해 가능성이 있는 표현은 구체적 상황과 함께 설명하세요.",
        },
        "month-1900": {
          summaries: [
            "이번 달은 초반 정리, 중반 실행, 후반 점검 흐름이 유리합니다.",
            "목표를 3개 이내로 압축하면 성과가 분산되지 않습니다.",
            "중요 과제는 일정 선점이 핵심인 한 달입니다.",
          ],
          energyKeywords: ["선점 운영", "분산 방지", "주간 리듬"],
          energyDescriptions: [
            "이번 달 운은 한 번에 많이 하기보다 먼저 잡아두는 힘에서 나옵니다.",
            "월간 흐름은 선택이 많을수록 흐려지고, 기준이 적을수록 선명해집니다.",
            "좋은 달도 관리 포인트를 놓치면 체감 효율이 떨어질 수 있습니다.",
          ],
          timingWindows: ["1주차 설계", "2~3주차 실행", "4주차 점검"],
          timingDescriptions: [
            "초반에 기준을 잡고 중반에 밀어붙일수록 성과가 납니다.",
            "중요 관계와 일정을 월 중반 전에 배치하는 편이 유리합니다.",
            "후반부는 확장보다 점검과 보완에 초점을 두는 게 맞습니다.",
          ],
          pushActions: [
            "밀어도 되는 것: 선약 잡기, 목표 3개 선정, 고정비 점검",
            "밀어도 되는 것: 주간 루틴 설정, 관계 조율, 일정 선점",
            "밀어도 되는 것: 작은 실행 반복, 기록 습관, 우선순위 재배치",
          ],
          holdActions: [
            "미루는 게 나은 것: 무리한 확장, 즉흥 소비, 목표 과다 설정",
            "미루는 게 나은 것: 체계 없이 동시에 시작하는 새 계획",
            "미루는 게 나은 것: 후반부의 큰 결단, 일정 과잉 수락",
          ],
          guides: [
            "주간 단위로 우선순위를 재정렬하면 체감 효율이 높아집니다.",
            "수입/지출 기록을 매주 동일한 시간에 점검해 보세요.",
            "관계 이슈는 월 중반 이전에 먼저 조율하는 편이 좋습니다.",
          ],
          cautions: [
            "한 번에 많은 변화를 시도하면 유지율이 떨어질 수 있습니다.",
            "즉흥 지출은 월 후반 부담으로 이어지기 쉬우니 주의하세요.",
            "중요 의사결정은 근거를 문서화해 검토하는 습관이 필요합니다.",
          ],
          details:
            "월간 흐름은 단계별 속도 조절이 중요합니다. 시작 구간에서는 정리와 기준 수립, 중반은 실행 밀도 강화, 후반은 점검과 조정이 유리합니다. 특히 비용과 일정은 주 단위로 검토하세요.",
        },
      };

      var template = templates[order.productId] || templates["today-990"];

      return {
        orderId: order.id,
        createdAt: new Date().toISOString(),
        summary: template.summaries[base % template.summaries.length],
        cycle: cycle,
        scores: scores,
        energyKeyword: template.energyKeywords[base % template.energyKeywords.length],
        energyDescription: template.energyDescriptions[base % template.energyDescriptions.length],
        timingWindow: template.timingWindows[base % template.timingWindows.length],
        timingDescription: template.timingDescriptions[base % template.timingDescriptions.length],
        pushAction: template.pushActions[base % template.pushActions.length],
        holdAction: template.holdActions[base % template.holdActions.length],
        guide: template.guides[base % template.guides.length],
        caution: template.cautions[base % template.cautions.length],
        details: template.details,
      };
    },

    renderScores: function (container, scores) {
      var html = Object.keys(scores)
        .map(function (label) {
          var value = scores[label];
          return [
            '<div class="score-row">',
            '<strong>' + label + "</strong>",
            '<div class="score-bar"><span style="width:' + value + '%"></span></div>',
            '<span>' + value + "</span>",
            "</div>",
          ].join("");
        })
        .join("");
      container.innerHTML = html;
    },

    renderSummaryCards: function (container, scores) {
      var labels = Object.keys(scores || {});
      container.innerHTML = labels
        .slice(0, 3)
        .map(function (label) {
          var value = scores[label];
          return [
            '<article class="metric-card metric-card-accent">',
            "<span>" + label + "</span>",
            "<strong>" + value + "%</strong>",
            "</article>",
          ].join("");
        })
        .join("");
    },

    initLanding: function () {
      var params = this.getParams();
      if (params.get("reset") === "1") {
        this.clearOrder();
      }
      this.track("view_landing", { page: "landing" });
      this.syncProductTabs("today-990");

      var recentOrder = this.loadOrder();
      var resumeCard = document.getElementById("resumeCard");
      var resumeText = document.getElementById("resumeText");
      var resumeAction = document.getElementById("resumeAction");
      var landingHeadline = document.getElementById("landingHeadline");
      var landingCopy = document.getElementById("landingCopy");
      var landingScore = document.getElementById("landingScore");
      var auth = this.loadAuth();
      var latestPaidReport = this.loadReports().slice(-1)[0];
      if (landingHeadline) {
        landingHeadline.innerHTML = auth
          ? auth.name + "님,<br />오늘은 침착함이 운을 만듭니다"
          : "오늘은 침착함이<br />운을 만듭니다";
      }
      if (landingCopy && latestPaidReport) {
        landingCopy.textContent =
          "최근 리포트 기준 핵심 흐름은 '" +
          (latestPaidReport.energyKeyword || "판단 정리") +
          "' 입니다. 오늘 무엇을 밀고 무엇을 미룰지까지 번역해 줍니다.";
      }
      if (landingScore) {
        if (latestPaidReport && latestPaidReport.scores) {
          var scoreValues = Object.keys(latestPaidReport.scores).map(function (key) {
            return latestPaidReport.scores[key];
          });
          var avg = Math.round(
            scoreValues.reduce(function (sum, value) {
              return sum + value;
            }, 0) / scoreValues.length
          );
          landingScore.textContent = String(avg);
        } else {
          landingScore.textContent = "87";
        }
      }
      if (recentOrder && resumeCard && resumeText && resumeAction) {
        resumeCard.style.display = "grid";
        if (recentOrder.paymentStatus === "paid") {
          resumeText.textContent =
            recentOrder.productName +
            " 결제가 완료되었습니다. 결과를 다시 확인할 수 있습니다. (" +
            recentOrder.id +
            ")";
          resumeAction.textContent = "결과 다시 보기";
          resumeAction.href = "report.html?orderId=" + encodeURIComponent(recentOrder.id);
        } else {
          resumeText.textContent =
            recentOrder.productName +
            " 주문이 결제 대기 중입니다. 이어서 결제를 완료하세요. (" +
            recentOrder.id +
            ")";
          resumeAction.textContent = "결제 이어서 하기";
          resumeAction.href = "checkout.html";
        }
      }

      var productLinks = document.querySelectorAll("[data-product-id]");
      if (productLinks && productLinks.length) {
        productLinks.forEach(function (link) {
          link.addEventListener("click", function () {
            App.track("click_primary_cta", { productId: link.dataset.productId || "today-990" });
          });
        });
      }

      var sampleButton = document.getElementById("sampleReport");
      if (sampleButton) {
        sampleButton.addEventListener("click", function () {
          App.track("view_sample_report", {});
        });
      }
    },

    initOrder: function () {
      var auth = this.requireAuth();
      if (!auth) {
        return;
      }
      var params = this.getParams();
      var product = this.productById(params.get("product") || "today-990");
      var productName = document.getElementById("productName");
      var productPrice = document.getElementById("productPrice");
      var form = document.getElementById("orderForm");
      var errorEl = document.getElementById("birthDateError");

      if (!form) {
        return;
      }

      this.track("start_input", { productId: product.id });
      this.syncProductTabs(product.id);

      var compatibilityFields = document.querySelectorAll("[data-compatibility-only]");
      var relationType = document.getElementById("relationType");
      var relationButtons = document.querySelectorAll("[data-relation-value]");

      if (compatibilityFields && compatibilityFields.length) {
        compatibilityFields.forEach(function (section) {
          section.hidden = product.id !== "match-990";
        });
      }

      if (relationButtons && relationButtons.length && relationType) {
        relationButtons.forEach(function (button) {
          button.addEventListener("click", function () {
            relationType.value = button.dataset.relationValue || "lover";
            relationButtons.forEach(function (item) {
              item.classList.toggle("active", item === button);
            });
          });
        });
      }

      if (productName) {
        productName.textContent = product.name;
      }
      if (productPrice) {
        productPrice.textContent = this.formatPrice(product.price);
      }

      var recentOrder = this.loadOrder();
      if (recentOrder && recentOrder.input) {
        var birthDateEl = document.getElementById("birthDate");
        var birthTimeEl = document.getElementById("birthTime");
        var genderEl = document.getElementById("gender");
        var nameEl = document.getElementById("name");
        var relationTypeEl = document.getElementById("relationType");
        var partnerNameEl = document.getElementById("partnerName");
        var partnerBirthDateEl = document.getElementById("partnerBirthDate");
        var partnerBirthTimeEl = document.getElementById("partnerBirthTime");
        if (birthDateEl && recentOrder.input.birthDate) {
          birthDateEl.value = recentOrder.input.birthDate;
        }
        if (birthTimeEl && recentOrder.input.birthTime) {
          birthTimeEl.value = recentOrder.input.birthTime;
        }
        if (genderEl && recentOrder.input.gender) {
          genderEl.value = recentOrder.input.gender;
        }
        if (nameEl && recentOrder.input.name) {
          nameEl.value = recentOrder.input.name;
        }
        if (relationTypeEl && recentOrder.input.relationType) {
          relationTypeEl.value = recentOrder.input.relationType;
          relationButtons.forEach(function (button) {
            button.classList.toggle(
              "active",
              (button.dataset.relationValue || "") === recentOrder.input.relationType
            );
          });
        }
        if (partnerNameEl && recentOrder.input.partnerName) {
          partnerNameEl.value = recentOrder.input.partnerName;
        }
        if (partnerBirthDateEl && recentOrder.input.partnerBirthDate) {
          partnerBirthDateEl.value = recentOrder.input.partnerBirthDate;
        }
        if (partnerBirthTimeEl && recentOrder.input.partnerBirthTime) {
          partnerBirthTimeEl.value = recentOrder.input.partnerBirthTime;
        }
        this.track("prefill_input", { fromOrderId: recentOrder.id });
      }

      form.addEventListener("submit", function (event) {
        event.preventDefault();
        var birthDate = (document.getElementById("birthDate").value || "").trim();
        var birthTime = (document.getElementById("birthTime").value || "").trim();
        var gender = (document.getElementById("gender").value || "").trim();
        var name = (document.getElementById("name").value || "").trim();
        var relationTypeValue = (document.getElementById("relationType").value || "").trim();
        var partnerName = ((document.getElementById("partnerName") || {}).value || "").trim();
        var partnerBirthDate = ((document.getElementById("partnerBirthDate") || {}).value || "").trim();
        var partnerBirthTime = ((document.getElementById("partnerBirthTime") || {}).value || "").trim();

        if (!birthDate) {
          if (errorEl) {
            errorEl.classList.add("visible");
          }
          App.track("input_validation_error", { field: "birthDate" });
          return;
        }

        if (product.id === "match-990" && (!partnerName || !partnerBirthDate)) {
          if (errorEl) {
            errorEl.textContent = "궁합 리포트는 상대 이름과 생년월일이 필요합니다.";
            errorEl.classList.add("visible");
          }
          App.track("input_validation_error", { field: "partner" });
          return;
        }

        if (errorEl) {
          errorEl.textContent = "생년월일을 입력해 주세요.";
          errorEl.classList.remove("visible");
        }

        var order = {
          id: App.createOrderId(),
          productId: product.id,
          productName: product.name,
          amount: product.price,
          user: {
            provider: auth.provider,
            name: auth.name,
            email: auth.email,
          },
          paymentStatus: "pending",
          createdAt: new Date().toISOString(),
          input: {
            birthDate: birthDate,
            birthTime: birthTime,
            gender: gender,
            name: name,
            relationType: relationTypeValue,
            partnerName: partnerName,
            partnerBirthDate: partnerBirthDate,
            partnerBirthTime: partnerBirthTime,
          },
        };

        App.track("submit_input", { productId: product.id, hasBirthTime: !!birthTime });
        App.createOrderWithApi({
          productId: order.productId,
          productName: order.productName,
          amount: order.amount,
          input: order.input,
        })
          .then(function (serverOrder) {
            serverOrder.user = order.user;
            App.saveOrder(serverOrder);
            window.location.href = "checkout.html";
          })
          .catch(function () {
            App.saveOrder(order);
            window.location.href = "checkout.html";
          });
      });
    },

    initCheckout: function () {
      var auth = this.requireAuth();
      if (!auth) {
        return;
      }
      var order = this.loadOrder();
      if (!order) {
        window.location.href = "order.html";
        return;
      }

      this.track("view_checkout", { orderId: order.id, productId: order.productId });
      this.syncProductTabs(order.productId);

      var orderIdEl = document.getElementById("checkoutOrderId");
      var productEl = document.getElementById("checkoutProduct");
      var amountEl = document.getElementById("checkoutAmount");
      var payButton = document.getElementById("payButton");
      var payFail = document.getElementById("simulateFail");
      var failBox = document.getElementById("failBox");
      var consentError = document.getElementById("consentError");
      var agreePurchase = document.getElementById("agreePurchase");
      var agreePolicy = document.getElementById("agreePolicy");
      var paying = false;

      if (orderIdEl) {
        orderIdEl.textContent = order.id;
      }
      if (productEl) {
        productEl.textContent = order.productName;
      }
      if (amountEl) {
        amountEl.textContent = this.formatPrice(order.amount);
      }
      if (payButton) {
        payButton.textContent = this.formatPrice(order.amount) + " 결제하기";
      }

      if (!payButton) {
        return;
      }

      payButton.addEventListener("click", function () {
        if (paying) {
          return;
        }

        var consentAccepted = agreePurchase && agreePurchase.checked && agreePolicy && agreePolicy.checked;
        if (!consentAccepted) {
          if (consentError) {
            consentError.classList.add("visible");
          }
          App.track("purchase_blocked", { orderId: order.id, reason: "missing_consent" });
          return;
        }
        if (consentError) {
          consentError.classList.remove("visible");
        }

        var method = document.querySelector('input[name="method"]:checked');
        var methodValue = method ? method.value : "card";

        App.track("click_pay", { orderId: order.id, method: methodValue });

        if (payFail && payFail.checked) {
          if (failBox) {
            failBox.classList.add("visible");
          }
          App.track("purchase_fail", { orderId: order.id, reason: "simulated" });
          return;
        }

        if (failBox) {
          failBox.classList.remove("visible");
        }

        paying = true;
        payButton.disabled = true;
        payButton.textContent = "결제 처리 중...";

        setTimeout(function () {
          App.payOrderWithApi(order.id, { method: methodValue, simulateFail: false })
            .then(function (result) {
              App.saveOrder(result.order);
              App.saveReport(result.report);
              App.track("purchase_success", { orderId: result.order.id, amount: result.order.amount });
              window.location.href = "report.html?orderId=" + encodeURIComponent(result.order.id);
            })
            .catch(function () {
              order.paymentStatus = "paid";
              order.paymentMethod = methodValue;
              order.paidAt = new Date().toISOString();
              App.saveOrder(order);

              var report = App.generateReport(order);
              App.saveReport(report);

              App.track("purchase_success", { orderId: order.id, amount: order.amount });
              window.location.href = "report.html?orderId=" + encodeURIComponent(order.id);
            });
        }, 1000);
      });
    },

    initReport: function () {
      var params = this.getParams();
      var sample = params.get("sample") === "1";
      var requestedOrderId = params.get("orderId");

      if (!sample) {
        var auth = this.requireAuth();
        if (!auth) {
          return;
        }
      }

      var summary = document.getElementById("summaryText");
      var summaryCards = document.getElementById("reportSummaryCards");
      var scoreContainer = document.getElementById("scoreRows");
      var guide = document.getElementById("guideText");
      var caution = document.getElementById("cautionText");
      var details = document.getElementById("detailText");
      var orderMeta = document.getElementById("orderMeta");
      var reportTitle = document.getElementById("reportTitle");
      var reportErrorState = document.getElementById("reportErrorState");
      var reportErrorMessage = document.getElementById("reportErrorMessage");
      var energyKeyword = document.getElementById("energyKeyword");
      var energyDescription = document.getElementById("energyDescription");
      var timingWindow = document.getElementById("timingWindow");
      var timingDescription = document.getElementById("timingDescription");
      var pushAction = document.getElementById("pushAction");
      var holdAction = document.getElementById("holdAction");

      if (sample) {
        this.track("view_report", { mode: "sample" });
        this.track("view_disclaimer", { mode: "sample" });
        this.syncProductTabs("today-990");
        if (orderMeta) {
          orderMeta.textContent = "샘플 리포트";
        }
        if (reportTitle) {
          reportTitle.textContent = "샘플 리포트";
        }
        var sampleReport = {
          summary: "오늘은 균형 잡힌 리듬이 중요한 날입니다.",
          scores: { "연애": 74, "금전": 67, "직장": 82, "관계": 71 },
          energyKeyword: "판단 정리",
          energyDescription: "좋고 나쁨보다 기준을 정리하는 데 운이 실리는 날입니다.",
          timingWindow: "오전 10:00~12:00",
          timingDescription: "중요한 선택은 오전 시간대가 가장 안정적입니다.",
          pushAction: "밀어도 되는 것: 기준 정리, 핵심 연락, 짧은 제안",
          holdAction: "미루는 게 나은 것: 늦은 밤의 즉흥 결정, 관계 단정",
          guide: "중요한 대화는 핵심부터 전달하면 효율이 좋습니다.",
          caution: "확정되지 않은 약속은 문서로 한번 더 확인하세요.",
          details: "샘플 리포트입니다. 실제 결제 후에는 입력 정보 기반 분석 리포트가 표시됩니다.",
        };
        summary.textContent = sampleReport.summary;
        this.renderScores(scoreContainer, sampleReport.scores);
        if (summaryCards) {
          this.renderSummaryCards(summaryCards, sampleReport.scores);
        }
        if (energyKeyword) energyKeyword.textContent = sampleReport.energyKeyword;
        if (energyDescription) energyDescription.textContent = sampleReport.energyDescription;
        if (timingWindow) timingWindow.textContent = sampleReport.timingWindow;
        if (timingDescription) timingDescription.textContent = sampleReport.timingDescription;
        if (pushAction) pushAction.textContent = sampleReport.pushAction;
        if (holdAction) holdAction.textContent = sampleReport.holdAction;
        guide.textContent = sampleReport.guide;
        caution.textContent = sampleReport.caution;
        details.textContent = sampleReport.details;
        return;
      }

      var order = this.loadOrder(requestedOrderId || undefined);
      var report = this.loadReport((order && order.id) || requestedOrderId || undefined);
      var hydrateReport = function (resolvedOrder, resolvedReport) {
        if (!resolvedOrder || !resolvedReport || resolvedOrder.paymentStatus !== "paid") {
          window.location.href = "index.html";
          return;
        }

        App.track("view_report", {
          mode: "paid",
          orderId: resolvedOrder.id,
          productId: resolvedOrder.productId,
        });
        App.track("view_disclaimer", { mode: "paid", orderId: resolvedOrder.id });
        App.syncProductTabs(resolvedOrder.productId);

        if (orderMeta) {
          orderMeta.textContent = resolvedOrder.id + " · " + resolvedOrder.productName;
        }
        if (reportTitle) {
          reportTitle.textContent = resolvedOrder.productName;
        }

        summary.textContent = resolvedReport.summary;
        App.renderScores(scoreContainer, resolvedReport.scores);
        if (summaryCards) {
          App.renderSummaryCards(summaryCards, resolvedReport.scores);
        }
        if (energyKeyword) {
          energyKeyword.textContent = resolvedReport.energyKeyword || "해석 기준";
        }
        if (energyDescription) {
          energyDescription.textContent =
            resolvedReport.energyDescription || "오늘 흐름을 읽는 기준입니다.";
        }
        if (timingWindow) {
          timingWindow.textContent = resolvedReport.timingWindow || "오늘 중";
        }
        if (timingDescription) {
          timingDescription.textContent =
            resolvedReport.timingDescription || "조금 더 안정적인 시간대를 참고하세요.";
        }
        if (pushAction) {
          pushAction.textContent = resolvedReport.pushAction || "밀어도 되는 포인트를 정리합니다.";
        }
        if (holdAction) {
          holdAction.textContent = resolvedReport.holdAction || "지금은 미루는 편이 나은 포인트를 정리합니다.";
        }
        guide.textContent = resolvedReport.guide;
        caution.textContent = resolvedReport.caution;
        details.textContent = resolvedReport.details;

        var upsellMatch = document.getElementById("upsellMatch");
        var upsellMonth = document.getElementById("upsellMonth");
        var shareReport = document.getElementById("shareReport");
        var downloadReport = document.getElementById("downloadReport");
        var copySummary = document.getElementById("copySummary");
        var recentReports = document.getElementById("recentReports");
        var reportText = [
          "사주 990",
          "",
          "총평",
          resolvedReport.summary,
          "",
          "행동 가이드",
          resolvedReport.guide,
          "",
          "주의 포인트",
          resolvedReport.caution,
          "",
          "상세 해설",
          resolvedReport.details,
        ].join("\n");
        if (upsellMatch) {
          upsellMatch.addEventListener("click", function () {
            App.track("click_upsell", { type: "match-990", source: "report" });
          });
        }
        if (upsellMonth) {
          upsellMonth.addEventListener("click", function () {
            App.track("click_upsell", { type: "month-1900", source: "report" });
          });
        }
        if (shareReport) {
          shareReport.addEventListener("click", function () {
            App.track("click_share", { source: "report", orderId: resolvedOrder.id });
            var text = "사주 990에서 오늘의 운세 리포트를 확인했어요.";
            var url = window.location.origin + window.location.pathname + "?sample=1";
            if (navigator.share) {
              navigator.share({ title: "사주 990", text: text, url: url }).catch(function () {
                // user canceled share
              });
              return;
            }
            window.prompt("아래 링크를 복사해 공유해 주세요.", url);
            App.showToast("공유 링크를 표시했습니다.");
          });
        }
        if (downloadReport) {
          downloadReport.addEventListener("click", function () {
            App.track("click_download_report", { orderId: resolvedOrder.id });
            var blob = new Blob([reportText], { type: "text/plain;charset=utf-8" });
            var url = URL.createObjectURL(blob);
            var anchor = document.createElement("a");
            anchor.href = url;
            anchor.download = "report-" + resolvedOrder.id + ".txt";
            anchor.click();
            URL.revokeObjectURL(url);
            App.showToast("리포트를 다운로드했습니다.");
          });
        }
        if (copySummary) {
          copySummary.addEventListener("click", function () {
            var summaryText = "총평: " + resolvedReport.summary;
            App.track("click_copy_report", { orderId: resolvedOrder.id });
            if (navigator.clipboard && navigator.clipboard.writeText) {
              navigator.clipboard.writeText(summaryText);
              App.showToast("핵심요약을 복사했습니다.");
              return;
            }
            window.prompt("아래 텍스트를 복사해 주세요.", summaryText);
            App.showToast("복사할 텍스트를 표시했습니다.");
          });
        }

        if (recentReports) {
          var paidOrders = App.loadOrders().filter(function (item) {
            return item.paymentStatus === "paid";
          });
          if (!paidOrders.length) {
            recentReports.innerHTML = "<li class=\"hint\">열람 가능한 리포트가 없습니다.</li>";
          } else {
            recentReports.innerHTML = paidOrders
              .slice(-5)
              .reverse()
              .map(function (item) {
                return (
                  "<li><span class=\"dot\"></span><a href=\"report.html?orderId=" +
                  encodeURIComponent(item.id) +
                  "\"><strong>" +
                  item.productName +
                  "</strong> · " +
                  item.id +
                  "</a></li>"
                );
              })
              .join("");
          }
        }

        var reported = false;
        window.addEventListener("scroll", function () {
          if (reported) {
            return;
          }
          var scrollTop = window.scrollY || document.documentElement.scrollTop;
          var docHeight = document.documentElement.scrollHeight - window.innerHeight;
          var ratio = docHeight > 0 ? scrollTop / docHeight : 0;
          if (ratio >= 0.75) {
            reported = true;
            App.track("scroll_depth_report", { depth: 75, orderId: resolvedOrder.id });
          }
        });
      };

      if (order && report) {
        hydrateReport(order, report);
        return;
      }

      if (!requestedOrderId) {
        if (reportErrorState) {
          reportErrorState.style.display = "grid";
        }
        if (reportErrorMessage) {
          reportErrorMessage.textContent = "주문번호가 없어 결과를 불러올 수 없습니다.";
        }
        return;
      }

      Promise.all([
        this.fetchOrderWithApi(requestedOrderId),
        this.fetchReportWithApi(requestedOrderId),
      ])
        .then(function (results) {
          var remoteOrder = results[0];
          var remoteReport = results[1];
          App.saveOrder(remoteOrder);
          App.saveReport(remoteReport);
          hydrateReport(remoteOrder, remoteReport);
        })
        .catch(function () {
          if (reportErrorState) {
            reportErrorState.style.display = "grid";
          }
          if (reportErrorMessage) {
            reportErrorMessage.textContent =
              "결과를 불러오지 못했습니다. 주문번호를 다시 확인하거나 고객문의로 연결해 주세요.";
          }
        });
    },

    initAdmin: function () {
      var auth = this.requireAuth();
      if (!auth) {
        return;
      }
      this.track("view_admin", {});

      var orders = this.loadOrders();
      var reports = this.loadReports();
      var order = orders.length ? orders[orders.length - 1] : null;
      var report = reports.length ? reports[reports.length - 1] : null;
      var events = this.loadEvents();

      var orderBox = document.getElementById("adminOrder");
      var orderCountEl = document.getElementById("adminOrderCount");
      var reportCountEl = document.getElementById("adminReportCount");
      var recentOrdersEl = document.getElementById("adminRecentOrders");
      var eventCount = document.getElementById("adminEventCount");
      var eventList = document.getElementById("adminEventList");
      var funnelList = document.getElementById("adminFunnel");
      var reportMeta = document.getElementById("adminReportMeta");
      var exportButton = document.getElementById("adminExport");
      var resetButton = document.getElementById("adminReset");

      if (orderBox) {
        if (!order) {
          orderBox.innerHTML = "<p class=\"p\">저장된 주문이 없습니다.</p>";
        } else {
          orderBox.innerHTML = [
            "<p><strong>주문번호:</strong> " + order.id + "</p>",
            "<p><strong>상품:</strong> " + order.productName + "</p>",
            "<p><strong>결제상태:</strong> " + order.paymentStatus + "</p>",
            "<p><strong>결제수단:</strong> " + (order.paymentMethod || "-") + "</p>",
            "<p><strong>금액:</strong> " + this.formatPrice(order.amount) + "</p>",
            "<p><strong>생성일:</strong> " + order.createdAt + "</p>",
          ].join("");
        }
      }

      if (reportMeta) {
        reportMeta.textContent = report ? report.createdAt + " 생성" : "리포트 없음";
      }

      if (orderCountEl) {
        orderCountEl.textContent = String(orders.length);
      }
      if (reportCountEl) {
        reportCountEl.textContent = String(reports.length);
      }
      if (recentOrdersEl) {
        if (!orders.length) {
          recentOrdersEl.innerHTML = "<li class=\"hint\">최근 주문이 없습니다.</li>";
        } else {
          recentOrdersEl.innerHTML = orders
            .slice(-5)
            .reverse()
            .map(function (item) {
              return (
                "<li><span class=\"dot\"></span><span><strong>" +
                item.id +
                "</strong> · " +
                item.productName +
                " · " +
                item.paymentStatus +
                "</span></li>"
              );
            })
            .join("");
        }
      }

      if (eventCount) {
        eventCount.textContent = String(events.length);
      }

      if (eventList) {
        if (!events.length) {
          eventList.innerHTML = "<li class=\"hint\">이벤트 로그가 없습니다.</li>";
        } else {
          eventList.innerHTML = events
            .slice(-30)
            .reverse()
            .map(function (event) {
              return (
                "<li><strong>" +
                event.event +
                "</strong> <span class=\"hint\">" +
                event.timestamp +
                "</span></li>"
              );
            })
            .join("");
        }
      }

      if (funnelList) {
        var counts = {};
        events.forEach(function (event) {
          counts[event.event] = (counts[event.event] || 0) + 1;
        });

        var viewLanding = counts.view_landing || 0;
        var startInput = counts.start_input || 0;
        var purchaseSuccess = counts.purchase_success || 0;
        var viewReport = counts.view_report || 0;

        var ratio = function (num, den) {
          if (!den) {
            return "0.0%";
          }
          return ((num / den) * 100).toFixed(1) + "%";
        };

        funnelList.innerHTML = [
          "<li><span class=\"dot\"></span><span>랜딩 진입: <strong>" + viewLanding + "</strong></span></li>",
          "<li><span class=\"dot\"></span><span>입력 시작: <strong>" + startInput + "</strong> (진입 대비 " + ratio(startInput, viewLanding) + ")</span></li>",
          "<li><span class=\"dot\"></span><span>결제 성공: <strong>" + purchaseSuccess + "</strong> (입력 대비 " + ratio(purchaseSuccess, startInput) + ")</span></li>",
          "<li><span class=\"dot\"></span><span>리포트 열람: <strong>" + viewReport + "</strong> (결제 대비 " + ratio(viewReport, purchaseSuccess) + ")</span></li>",
        ].join("");
      }

      if (exportButton) {
        exportButton.addEventListener("click", function () {
          var payload = {
            exportedAt: new Date().toISOString(),
            order: order,
            report: report,
            orders: orders,
            reports: reports,
            events: events,
          };
          var blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
          var url = URL.createObjectURL(blob);
          var anchor = document.createElement("a");
          anchor.href = url;
          anchor.download = "orbit-admin-export.json";
          anchor.click();
          URL.revokeObjectURL(url);
          App.showToast("JSON 내보내기를 완료했습니다.");
        });
      }

      if (resetButton) {
        resetButton.addEventListener("click", function () {
          App.clearAllData();
          App.showToast("로컬 데이터를 초기화했습니다.");
          setTimeout(function () {
            window.location.reload();
          }, 220);
        });
      }
    },

    initLogin: function () {
      var auth = this.loadAuth();
      var params = this.getParams();
      var redirect = params.get("redirect") || "index.html";
      var providerButtons = document.querySelectorAll("[data-login-provider]");
      var currentUser = document.getElementById("currentUserStatus");
      var modeText = document.getElementById("loginModeText");
      var providerStatus = document.getElementById("providerStatus");
      var configuredProviders = Object.keys(this.oauthProviders).filter(function (provider) {
        return App.isRealOAuthEnabled(provider);
      });

      this.track("view_login", { redirect: redirect });

      if (currentUser) {
        if (auth) {
          currentUser.textContent = auth.name + " · " + auth.provider.toUpperCase() + " 로그인 상태";
        } else {
          currentUser.textContent = "로그인 후 주문과 리포트 저장이 가능합니다.";
        }
      }

      if (modeText) {
        modeText.textContent = configuredProviders.length
          ? "설정된 공급자는 실제 OAuth로, 나머지는 mock 로그인으로 동작합니다."
          : "현재는 mock 로그인 모드입니다. 앱키를 넣으면 실제 OAuth redirect로 전환됩니다.";
      }

      if (providerStatus) {
        providerStatus.textContent = configuredProviders.length
          ? "실 OAuth 구성 완료: " + configuredProviders.join(", ")
          : "실 OAuth 미구성";
      }

      providerButtons.forEach(function (button) {
        button.addEventListener("click", function () {
          var provider = button.dataset.loginProvider;
          App.startProviderLogin(provider, redirect);
        });
      });
    },

    initAuthCallback: function () {
      var params = this.getParams();
      var provider = params.get("provider");
      var code = params.get("code");
      var state = this.parseStateToken(params.get("state"));
      var error = params.get("error");
      var status = document.getElementById("callbackStatus");
      var detail = document.getElementById("callbackDetail");

      if (error) {
        if (status) {
          status.textContent = "로그인에 실패했습니다.";
        }
        if (detail) {
          detail.textContent = "공급자 응답 오류: " + error;
        }
        this.track("login_error", { provider: provider || "unknown", error: error });
        return;
      }

      if (!provider || !code) {
        if (status) {
          status.textContent = "유효하지 않은 로그인 응답입니다.";
        }
        if (detail) {
          detail.textContent = "provider 또는 code 파라미터가 없습니다.";
        }
        return;
      }

      if (status) {
        status.textContent = "로그인을 처리하는 중입니다.";
      }
      if (detail) {
        detail.textContent = this.oauthProviders[provider]
          ? this.oauthProviders[provider].label + " 인증 코드를 교환하고 있습니다."
          : "공급자 인증 코드를 교환하고 있습니다.";
      }

      this.callApi("http://localhost:8787/api/auth/social-login", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          provider: provider,
          code: code,
          state: params.get("state"),
        }),
      })
        .then(function (result) {
          if (!result.ok || !result.json.user) {
            throw new Error(result.json && result.json.error ? result.json.error : "auth exchange failed");
          }

          App.saveAuth(result.json.user);
          App.track("login_success", { provider: provider, mode: "oauth_callback" });
          if (status) {
            status.textContent = "로그인이 완료되었습니다.";
          }
          if (detail) {
            detail.textContent = "잠시 후 다음 화면으로 이동합니다.";
          }
          setTimeout(function () {
            window.location.href = (state && state.redirect) || "index.html";
          }, 320);
        })
        .catch(function (exchangeError) {
          if (status) {
            status.textContent = "로그인 처리에 실패했습니다.";
          }
          if (detail) {
            detail.textContent = exchangeError.message;
          }
          App.track("login_error", { provider: provider, error: exchangeError.message });
        });
    },

    route: function () {
      var pathname = window.location.pathname;

      this.renderAuthUI();

      if (pathname === "/" || pathname.endsWith("index.html")) {
        this.initLanding();
        return;
      }
      if (pathname.endsWith("login.html")) {
        this.initLogin();
        return;
      }
      if (pathname.endsWith("auth-callback.html")) {
        this.initAuthCallback();
        return;
      }
      if (pathname.endsWith("order.html")) {
        this.initOrder();
        return;
      }
      if (pathname.endsWith("checkout.html")) {
        this.initCheckout();
        return;
      }
      if (pathname.endsWith("report.html")) {
        this.initReport();
        return;
      }
      if (pathname.endsWith("admin.html")) {
        this.initAdmin();
      }
    },
  };

  window.App = App;
  document.addEventListener("DOMContentLoaded", function () {
    App.route();
  });
})();
