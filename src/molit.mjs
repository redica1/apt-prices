// 국토교통부 아파트 매매 실거래가 상세 자료 (data.go.kr 15126468)
const ENDPOINT = 'https://apis.data.go.kr/1613000/RTMSDataSvcAptTradeDev/getRTMSDataSvcAptTradeDev';
const PAGE_SIZE = 1000;

const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
const tag = (xml, name) => {
  const m = xml.match(new RegExp(`<${name}>([\\s\\S]*?)</${name}>`));
  return m ? m[1].replace(/&(amp|lt|gt|quot|apos);/g, (_, e) => ENTITIES[e]).trim() : '';
};

export function parseResponse(xml) {
  const code = tag(xml, 'resultCode');
  if (!/^0+$/.test(code)) {
    const reason = tag(xml, 'returnAuthMsg') || tag(xml, 'resultMsg') || tag(xml, 'errMsg') || '알 수 없는 응답';
    throw new Error(`국토부 API 오류: ${reason} (코드 ${tag(xml, 'returnReasonCode') || code || '없음'})`);
  }
  const rows = [...xml.matchAll(/<item>([\s\S]*?)<\/item>/g)].map(([, item]) => parseItem(item));
  return { rows, total: Number(tag(xml, 'totalCount')) };
}

function parseItem(item) {
  const pad = (s) => s.padStart(2, '0');
  const row = {
    apt: tag(item, 'aptNm'),
    dong: tag(item, 'umdNm'),
    area: Number(tag(item, 'excluUseAr')),
    date: `${tag(item, 'dealYear')}-${pad(tag(item, 'dealMonth'))}-${pad(tag(item, 'dealDay'))}`,
    floor: Number(tag(item, 'floor')),
    price: Number(tag(item, 'dealAmount').replace(/,/g, '')), // 만원
    cancelled: tag(item, 'cdealType') === 'O',
    direct: tag(item, 'dealingGbn') === '직거래',
  };
  if (!row.apt || !(row.area > 0) || !(row.price > 0) || !/^\d{4}-\d\d-\d\d$/.test(row.date)) {
    throw new Error('국토부 API 응답 형식이 예상과 다릅니다. 필드 이름이 바뀌었는지 확인하세요.');
  }
  return row;
}

// 포털은 인코딩된 키와 디코딩된 키를 함께 준다. 어느 쪽을 넣어도 동작하게 한다.
const encodeKey = (key) => (/%[0-9a-f]{2}/i.test(key) ? key : encodeURIComponent(key));

async function request(url, attempts = 4) {
  for (let i = 1; ; i++) {
    let problem;
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(30000) });
      const body = await res.text();
      if (res.ok) return body;
      problem = `HTTP ${res.status}`;
      if (res.status === 401 || res.status === 403) i = attempts;
    } catch (e) {
      problem = e.cause?.code || e.name;
    }
    // 주소에는 서비스키가 들어 있으므로 오류 메시지에 넣지 않는다.
    if (i >= attempts) throw new Error(`국토부 API 요청 실패: ${problem}`);
    await new Promise((r) => setTimeout(r, 2000 * i));
  }
}

/** 한 시군구의 한 달치 거래 전부. month는 'YYYY-MM'. */
export async function fetchMonth({ key, lawdCd, month }) {
  const all = [];
  for (let page = 1; ; page++) {
    const url = `${ENDPOINT}?serviceKey=${encodeKey(key)}&LAWD_CD=${lawdCd}` +
      `&DEAL_YMD=${month.replace('-', '')}&pageNo=${page}&numOfRows=${PAGE_SIZE}`;
    const { rows, total } = parseResponse(await request(url));
    all.push(...rows);
    if (all.length >= total) return all;
    if (!rows.length) throw new Error(`${month}: 전체 ${total}건 중 ${all.length}건만 받았습니다.`);
  }
}
