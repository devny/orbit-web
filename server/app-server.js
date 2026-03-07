#!/usr/bin/env node
const http = require('http');
const fs = require('fs');
const path = require('path');

const ROOT_DIR = path.join(__dirname, '..');
const PUBLIC_DIR = ROOT_DIR;
const DATA_DIR = path.join(ROOT_DIR, 'data');
const DB_PATH = path.join(DATA_DIR, 'mock-db.json');
const PORT = Number(process.env.PORT || 4173);

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8',
  '.woff2': 'font/woff2',
};

function ensureDbFile() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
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
  return JSON.parse(fs.readFileSync(DB_PATH, 'utf8'));
}

function writeDb(db) {
  db.updatedAt = new Date().toISOString();
  fs.writeFileSync(DB_PATH, JSON.stringify(db, null, 2));
}

function json(res, statusCode, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET,POST,OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Cache-Control': 'no-store',
  });
  res.end(body);
}

function sendFile(res, filePath) {
  const ext = path.extname(filePath).toLowerCase();
  const mimeType = MIME_TYPES[ext] || 'application/octet-stream';
  fs.readFile(filePath, (error, content) => {
    if (error) {
      json(res, 500, { error: 'file read error', message: error.message });
      return;
    }
    res.writeHead(200, {
      'Content-Type': mimeType,
      'Cache-Control': ext === '.html' ? 'no-store' : 'public, max-age=300',
    });
    res.end(content);
  });
}

function parseBody(req) {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', (chunk) => {
      raw += chunk;
    });
    req.on('end', () => {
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
    req.on('error', reject);
  });
}

function checksum(seed) {
  const s = String(seed || '').replace(/\D/g, '');
  let sum = 0;
  for (let i = 0; i < s.length; i += 1) {
    sum += Number(s[i]) * (i + 3);
  }
  return sum;
}

function generateReport(order) {
  const base = checksum((order.input && order.input.birthDate) || '');
  const scores = {
    '연애': 52 + ((base + 11) % 43),
    '금전': 48 + ((base + 17) % 45),
    '직장': 50 + ((base + 23) % 44),
    '관계': 46 + ((base + 29) % 47),
  };

  const templates = {
    'today-990': {
      summaries: [
        '오늘은 속도보다 정확성이 성과를 만듭니다.',
        '작은 정리가 큰 효율을 만드는 흐름입니다.',
        '감정 반응보다 사실 확인이 좋은 결과를 만듭니다.',
      ],
      energyKeywords: ['정리 우세', '사실 우세', '속도 조절'],
      energyDescriptions: [
        '오늘의 운은 감각보다 정리 능력에서 올라갑니다.',
        '감정 해석보다 데이터와 맥락 확인이 더 잘 맞는 날입니다.',
        '서두르기보다 호흡을 나누면 오히려 결과가 빨라집니다.',
      ],
      timingWindows: ['오전 9:00~11:00', '오후 1:00~3:00', '저녁 7:00 전'],
      timingDescriptions: [
        '중요한 결정은 오전 집중 시간대에 내리는 편이 유리합니다.',
        '연락과 제안은 점심 이후가 반응이 부드럽습니다.',
        '늦은 밤 결정보다는 오늘 안에 정리만 해두는 편이 낫습니다.',
      ],
      pushActions: [
        '밀어도 되는 것: 미뤄둔 정리, 가격 비교, 확인 전화',
        '밀어도 되는 것: 짧은 제안, 일정 확정, 할 일 구조화',
        '밀어도 되는 것: 기준 정리, 문서화, 우선순위 재배치',
      ],
      holdActions: [
        '미루는 게 나은 것: 감정적인 즉답, 충동 결제, 관계 단정',
        '미루는 게 나은 것: 증거 없는 확신, 밤 시간대 큰 결정',
        '미루는 게 나은 것: 한 번에 여러 약속 잡기, 무리한 낙관',
      ],
      guide: '중요한 메시지는 짧고 명확하게 전달할수록 효과가 좋습니다.',
      caution: '확인되지 않은 정보로 판단을 서두르지 않는 것이 좋습니다.',
      details:
        '오늘의 흐름은 기본기에 집중할수록 안정적입니다. 중요한 대화에서는 결론을 먼저 전달하고, 이유를 덧붙이면 이해도가 높아집니다.',
    },
    'match-990': {
      summaries: [
        '관계에서는 표현의 타이밍이 분위기를 좌우합니다.',
        '핵심이 명확할수록 관계 안정에 유리합니다.',
        '상대의 관점을 먼저 확인하면 갈등을 줄일 수 있습니다.',
      ],
      energyKeywords: ['대화 조율', '리듬 확인', '온도 조절'],
      energyDescriptions: [
        '궁합의 핵심은 감정의 크기보다 말의 순서를 맞추는 데 있습니다.',
        '잘 맞는 관계도 오늘은 반응 속도보다 리듬이 중요합니다.',
        '관계 운은 표현 강도보다 상대가 받아들이는 온도에서 갈립니다.',
      ],
      timingWindows: ['오후 12:00~2:00', '오후 6:00 전', '잠들기 전 대화는 보류'],
      timingDescriptions: [
        '먼저 가볍게 분위기를 풀고 본론으로 들어가면 흐름이 좋습니다.',
        '관계 확인 대화는 피곤하기 전 타이밍이 안정적입니다.',
        '늦은 밤의 대화는 감정 왜곡이 커질 수 있어 피하는 편이 좋습니다.',
      ],
      pushActions: [
        '밀어도 되는 것: 안부 연락, 오해 정리, 짧은 약속 제안',
        '밀어도 되는 것: 공감 표현, 관계의 기준 확인, 솔직한 요청',
        '밀어도 되는 것: 먼저 듣기, 한 문장 요약, 다음 행동 제안',
      ],
      holdActions: [
        '미루는 게 나은 것: 답을 재촉하는 말, 감정 검사, 단정적 표현',
        '미루는 게 나은 것: 상대 의도를 추측해 결론내리는 행동',
        '미루는 게 나은 것: 과거 이야기 재소환, 서운함 몰아붙이기',
      ],
      guide: '먼저 공감 한 문장, 다음에 제안 한 문장 순서로 대화해 보세요.',
      caution: '추측성 표현은 관계 피로를 키울 수 있으니 피하는 것이 좋습니다.',
      details:
        '오늘의 궁합 흐름은 상호 리듬을 맞추는 방식에서 차이가 납니다. 상대의 반응을 먼저 확인한 뒤 요청을 전달하면 소통 효율이 높아집니다.',
    },
    'month-1900': {
      summaries: [
        '이번 달은 초반 정리, 중반 실행, 후반 점검 흐름이 유리합니다.',
        '목표를 3개 이내로 압축하면 성과가 분산되지 않습니다.',
        '중요 과제는 일정 선점이 핵심인 한 달입니다.',
      ],
      energyKeywords: ['선점 운영', '분산 방지', '주간 리듬'],
      energyDescriptions: [
        '이번 달 운은 한 번에 많이 하기보다 먼저 잡아두는 힘에서 나옵니다.',
        '월간 흐름은 선택이 많을수록 흐려지고, 기준이 적을수록 선명해집니다.',
        '좋은 달도 관리 포인트를 놓치면 체감 효율이 떨어질 수 있습니다.',
      ],
      timingWindows: ['1주차 설계', '2~3주차 실행', '4주차 점검'],
      timingDescriptions: [
        '초반에 기준을 잡고 중반에 밀어붙일수록 성과가 납니다.',
        '중요 관계와 일정을 월 중반 전에 배치하는 편이 유리합니다.',
        '후반부는 확장보다 점검과 보완에 초점을 두는 게 맞습니다.',
      ],
      pushActions: [
        '밀어도 되는 것: 선약 잡기, 목표 3개 선정, 고정비 점검',
        '밀어도 되는 것: 주간 루틴 설정, 관계 조율, 일정 선점',
        '밀어도 되는 것: 작은 실행 반복, 기록 습관, 우선순위 재배치',
      ],
      holdActions: [
        '미루는 게 나은 것: 무리한 확장, 즉흥 소비, 목표 과다 설정',
        '미루는 게 나은 것: 체계 없이 동시에 시작하는 새 계획',
        '미루는 게 나은 것: 후반부의 큰 결단, 일정 과잉 수락',
      ],
      guide: '주간 단위로 우선순위를 재정렬하면 체감 효율이 높아집니다.',
      caution: '즉흥 지출은 월 후반 부담으로 이어지기 쉬우니 주의하세요.',
      details:
        '월간 흐름은 단계별 속도 조절이 중요합니다. 시작 구간에서는 정리와 기준 수립, 중반은 실행 밀도 강화, 후반은 점검과 조정이 유리합니다.',
    },
  };

  const template = templates[order.productId] || templates['today-990'];
  return {
    orderId: order.id,
    createdAt: new Date().toISOString(),
    summary: template.summaries[base % template.summaries.length],
    scores,
    energyKeyword: template.energyKeywords[base % template.energyKeywords.length],
    energyDescription: template.energyDescriptions[base % template.energyDescriptions.length],
    timingWindow: template.timingWindows[base % template.timingWindows.length],
    timingDescription: template.timingDescriptions[base % template.timingDescriptions.length],
    pushAction: template.pushActions[base % template.pushActions.length],
    holdAction: template.holdActions[base % template.holdActions.length],
    guide: template.guide,
    caution: template.caution,
    details: template.details,
  };
}

function nextOrderId() {
  return 'ORD-' + Date.now() + '-' + Math.floor(Math.random() * 1000);
}

function nextSessionId() {
  return 'SES-' + Date.now() + '-' + Math.floor(Math.random() * 1000);
}

async function handleApi(req, res, pathname) {
  if (req.method === 'GET' && pathname === '/health') {
    json(res, 200, { ok: true, service: 'orbit-web', now: new Date().toISOString() });
    return true;
  }

  if (req.method === 'POST' && pathname === '/api/orders') {
    const body = await parseBody(req);
    if (!body.productId || !body.productName || !body.amount) {
      json(res, 400, { error: 'productId, productName, amount are required' });
      return true;
    }
    const db = readDb();
    const order = {
      id: nextOrderId(),
      productId: body.productId,
      productName: body.productName,
      amount: Number(body.amount),
      paymentStatus: 'pending',
      paymentMethod: null,
      input: body.input || {},
      createdAt: new Date().toISOString(),
    };
    db.orders.push(order);
    writeDb(db);
    json(res, 201, { order });
    return true;
  }

  if (req.method === 'POST' && pathname === '/api/auth/social-login') {
    const body = await parseBody(req);
    const provider = body.provider;
    const supported = {
      naver: { name: '네이버 사용자', email: 'naver.user@example.com' },
      kakao: { name: '카카오 사용자', email: 'kakao.user@example.com' },
      google: { name: '구글 사용자', email: 'google.user@example.com' },
    };
    if (!supported[provider]) {
      json(res, 400, { error: 'unsupported provider' });
      return true;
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
    return true;
  }

  if (req.method === 'POST' && /^\/api\/orders\/[^/]+\/pay$/.test(pathname)) {
    const orderId = pathname.split('/')[3];
    const body = await parseBody(req);
    const db = readDb();
    const order = db.orders.find((item) => item.id === orderId);
    if (!order) {
      json(res, 404, { error: 'order not found' });
      return true;
    }
    if (body.simulateFail) {
      json(res, 400, { error: 'simulated payment failure' });
      return true;
    }
    order.paymentStatus = 'paid';
    order.paymentMethod = body.method || 'card';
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
    return true;
  }

  if (req.method === 'GET' && /^\/api\/orders\/[^/]+$/.test(pathname)) {
    const orderId = pathname.split('/')[3];
    const db = readDb();
    const order = db.orders.find((item) => item.id === orderId);
    if (!order) {
      json(res, 404, { error: 'order not found' });
      return true;
    }
    json(res, 200, { order });
    return true;
  }

  if (req.method === 'GET' && /^\/api\/reports\/[^/]+$/.test(pathname)) {
    const orderId = pathname.split('/')[3];
    const db = readDb();
    const report = db.reports.find((item) => item.orderId === orderId);
    if (!report) {
      json(res, 404, { error: 'report not found' });
      return true;
    }
    json(res, 200, { report });
    return true;
  }

  if (req.method === 'POST' && pathname === '/api/events') {
    const body = await parseBody(req);
    const db = readDb();
    const event = {
      event: body.event || 'unknown',
      payload: body.payload || {},
      timestamp: new Date().toISOString(),
    };
    db.events.push(event);
    writeDb(db);
    json(res, 201, { event });
    return true;
  }

  if (req.method === 'GET' && pathname === '/api/admin/summary') {
    const db = readDb();
    const paidOrders = db.orders.filter((item) => item.paymentStatus === 'paid').length;
    json(res, 200, {
      orders: db.orders.length,
      paidOrders,
      reports: db.reports.length,
      events: db.events.length,
      conversion: db.orders.length ? Number(((paidOrders / db.orders.length) * 100).toFixed(1)) : 0,
    });
    return true;
  }

  return false;
}

function resolveFilePath(pathname) {
  let requestPath = pathname;
  if (requestPath === '/') {
    requestPath = '/index.html';
  }
  const safePath = path.normalize(decodeURIComponent(requestPath)).replace(/^([.][.][/\\])+/, '');
  const fullPath = path.join(PUBLIC_DIR, safePath);
  if (!fullPath.startsWith(PUBLIC_DIR)) {
    return null;
  }
  return fullPath;
}

const server = http.createServer(async (req, res) => {
  try {
    if (req.method === 'OPTIONS') {
      json(res, 204, {});
      return;
    }

    const url = new URL(req.url, `http://localhost:${PORT}`);
    const pathname = url.pathname;

    if (pathname === '/health' || pathname.startsWith('/api/')) {
      const handled = await handleApi(req, res, pathname);
      if (!handled) {
        json(res, 404, { error: 'not found' });
      }
      return;
    }

    const fullPath = resolveFilePath(pathname);
    if (!fullPath) {
      json(res, 403, { error: 'forbidden' });
      return;
    }

    fs.stat(fullPath, (error, stats) => {
      if (error) {
        json(res, 404, { error: 'not found' });
        return;
      }
      if (stats.isDirectory()) {
        const indexPath = path.join(fullPath, 'index.html');
        if (fs.existsSync(indexPath)) {
          sendFile(res, indexPath);
          return;
        }
        json(res, 404, { error: 'not found' });
        return;
      }
      sendFile(res, fullPath);
    });
  } catch (error) {
    json(res, 500, { error: 'internal error', message: error.message });
  }
});

server.listen(PORT, () => {
  ensureDbFile();
  console.log(`[app-server] listening on http://localhost:${PORT}`);
});
