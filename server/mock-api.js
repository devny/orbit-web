#!/usr/bin/env node
const http = require("http");
const fs = require("fs");
const path = require("path");

const PORT = Number(process.env.PORT || 8787);
const DB_PATH = path.join(__dirname, "..", "data", "mock-db.json");

function ensureDbFile() {
  if (!fs.existsSync(DB_PATH)) {
    const initial = {
      orders: [],
      reports: [],
      events: [],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    fs.writeFileSync(DB_PATH, JSON.stringify(initial, null, 2));
  }
}

function readDb() {
  ensureDbFile();
  const raw = fs.readFileSync(DB_PATH, "utf8");
  return JSON.parse(raw);
}

function writeDb(db) {
  db.updatedAt = new Date().toISOString();
  fs.writeFileSync(DB_PATH, JSON.stringify(db, null, 2));
}

function json(res, statusCode, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(statusCode, {
    "Content-Type": "application/json; charset=utf-8",
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET,POST,OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
  });
  res.end(body);
}

function parseBody(req) {
  return new Promise((resolve, reject) => {
    let raw = "";
    req.on("data", (chunk) => {
      raw += chunk;
    });
    req.on("end", () => {
      if (!raw) {
        resolve({});
        return;
      }
      try {
        resolve(JSON.parse(raw));
      } catch (error) {
        reject(error);
      }
    });
    req.on("error", reject);
  });
}

function checksum(seed) {
  const s = String(seed || "").replace(/\D/g, "");
  let sum = 0;
  for (let i = 0; i < s.length; i += 1) {
    sum += Number(s[i]) * (i + 3);
  }
  return sum;
}

function generateReport(order) {
  const base = checksum((order.input && order.input.birthDate) || "");
  const scores = {
    "연애": 52 + ((base + 11) % 43),
    "금전": 48 + ((base + 17) % 45),
    "직장": 50 + ((base + 23) % 44),
    "관계": 46 + ((base + 29) % 47),
  };

  const summaries = [
    "오늘은 속도보다 정확성이 성과를 만듭니다.",
    "작은 정리가 큰 효율을 만드는 흐름입니다.",
    "감정 반응보다 사실 확인이 좋은 결과를 만듭니다.",
  ];

  return {
    orderId: order.id,
    createdAt: new Date().toISOString(),
    summary: summaries[base % summaries.length],
    scores,
    guide: "핵심 메시지를 먼저 전달하면 커뮤니케이션 효율이 올라갑니다.",
    caution: "추측 기반 판단은 줄이고 확인 기반 결정을 유지하세요.",
    details: "mock API에서 생성된 테스트 리포트입니다.",
  };
}

function nextOrderId() {
  return "ORD-" + Date.now() + "-" + Math.floor(Math.random() * 1000);
}

function nextSessionId() {
  return "SES-" + Date.now() + "-" + Math.floor(Math.random() * 1000);
}

const server = http.createServer(async (req, res) => {
  try {
    if (req.method === "OPTIONS") {
      json(res, 204, {});
      return;
    }

    const url = new URL(req.url, `http://localhost:${PORT}`);
    const pathname = url.pathname;

    if (req.method === "GET" && pathname === "/health") {
      json(res, 200, { ok: true, now: new Date().toISOString() });
      return;
    }

    if (req.method === "POST" && pathname === "/api/orders") {
      const body = await parseBody(req);
      if (!body.productId || !body.productName || !body.amount) {
        json(res, 400, { error: "productId, productName, amount are required" });
        return;
      }
      const db = readDb();
      const order = {
        id: nextOrderId(),
        productId: body.productId,
        productName: body.productName,
        amount: Number(body.amount),
        paymentStatus: "pending",
        paymentMethod: null,
        input: body.input || {},
        createdAt: new Date().toISOString(),
      };
      db.orders.push(order);
      writeDb(db);
      json(res, 201, { order });
      return;
    }

    if (req.method === "POST" && pathname === "/api/auth/social-login") {
      const body = await parseBody(req);
      const provider = body.provider;
      const supported = {
        naver: { name: "네이버 사용자", email: "naver.user@example.com" },
        kakao: { name: "카카오 사용자", email: "kakao.user@example.com" },
        google: { name: "구글 사용자", email: "google.user@example.com" },
      };
      if (!supported[provider]) {
        json(res, 400, { error: "unsupported provider" });
        return;
      }

      json(res, 200, {
        sessionId: nextSessionId(),
        user: {
          provider,
          name: supported[provider].name,
          email: supported[provider].email,
          loggedInAt: new Date().toISOString(),
        },
      });
      return;
    }

    if (req.method === "POST" && pathname.match(/^\/api\/orders\/[^/]+\/pay$/)) {
      const orderId = pathname.split("/")[3];
      const body = await parseBody(req);
      const db = readDb();
      const order = db.orders.find((item) => item.id === orderId);
      if (!order) {
        json(res, 404, { error: "order not found" });
        return;
      }
      if (body.simulateFail) {
        json(res, 400, { error: "simulated payment failure" });
        return;
      }
      order.paymentStatus = "paid";
      order.paymentMethod = body.method || "card";
      order.paidAt = new Date().toISOString();

      const report = generateReport(order);
      const existing = db.reports.findIndex((item) => item.orderId === order.id);
      if (existing >= 0) {
        db.reports[existing] = report;
      } else {
        db.reports.push(report);
      }
      writeDb(db);
      json(res, 200, { order, report });
      return;
    }

    if (req.method === "GET" && pathname.match(/^\/api\/orders\/[^/]+$/)) {
      const orderId = pathname.split("/")[3];
      const db = readDb();
      const order = db.orders.find((item) => item.id === orderId);
      if (!order) {
        json(res, 404, { error: "order not found" });
        return;
      }
      json(res, 200, { order });
      return;
    }

    if (req.method === "GET" && pathname.match(/^\/api\/reports\/[^/]+$/)) {
      const orderId = pathname.split("/")[3];
      const db = readDb();
      const report = db.reports.find((item) => item.orderId === orderId);
      if (!report) {
        json(res, 404, { error: "report not found" });
        return;
      }
      json(res, 200, { report });
      return;
    }

    if (req.method === "POST" && pathname === "/api/events") {
      const body = await parseBody(req);
      const db = readDb();
      const event = {
        event: body.event || "unknown",
        payload: body.payload || {},
        timestamp: new Date().toISOString(),
      };
      db.events.push(event);
      writeDb(db);
      json(res, 201, { event });
      return;
    }

    if (req.method === "GET" && pathname === "/api/admin/summary") {
      const db = readDb();
      const paidOrders = db.orders.filter((order) => order.paymentStatus === "paid").length;
      json(res, 200, {
        orders: db.orders.length,
        paidOrders,
        reports: db.reports.length,
        events: db.events.length,
        conversion: db.orders.length ? Number(((paidOrders / db.orders.length) * 100).toFixed(1)) : 0,
      });
      return;
    }

    json(res, 404, { error: "not found" });
  } catch (error) {
    json(res, 500, { error: "internal error", message: error.message });
  }
});

server.listen(PORT, () => {
  ensureDbFile();
  console.log(`[mock-api] listening on http://localhost:${PORT}`);
});
