// 달려라 기관사 — game data: grades, 60 stations, 60 trains, economy
export const GRADES = [
  { name: '일반', color: '#8a96a3' },
  { name: '희귀', color: '#2f8fe0' },
  { name: '에픽', color: '#9b4de0' },
  { name: '신화', color: '#e0457b' },
  { name: '전설', color: '#f0a020' },
  { name: '시크릿', color: '#20d0c0' },
];

// size: 3 = big, 2 = mid, 1 = small. region: city/farm/hill/mount/coast
// seg = the track from this station to the next one: [length km, speed limit km/h]
const S = (name, size, region, km, lim) => ({ name, size, region, seg: [km, lim] });
export const STATIONS = [
  S('서울', 3, 'city', 1.8, 80), S('용산', 2, 'city', 1.9, 90), S('노량진', 1, 'city', 1.7, 90),
  S('영등포', 2, 'city', 2.2, 110), S('안양', 2, 'city', 2.4, 120), S('수원', 3, 'city', 2.6, 130),
  S('오산', 1, 'farm', 2.6, 140), S('평택', 2, 'farm', 2.9, 150), S('천안', 3, 'city', 3.0, 160),
  S('조치원', 1, 'farm', 3.0, 160), S('신탄진', 1, 'farm', 2.8, 150), S('대전', 3, 'city', 3.2, 170),
  S('옥천', 1, 'hill', 3.3, 170), S('이원', 1, 'hill', 3.0, 160), S('영동', 1, 'hill', 3.2, 180),
  S('황간', 1, 'mount', 3.4, 180), S('김천', 2, 'hill', 3.6, 200), S('구미', 2, 'farm', 3.5, 220),
  S('왜관', 1, 'farm', 3.8, 230), S('대구', 3, 'city', 3.9, 240), S('경산', 2, 'farm', 4.0, 250),
  S('청도', 1, 'hill', 4.2, 250), S('밀양', 2, 'hill', 4.0, 260), S('삼랑진', 1, 'hill', 4.0, 250),
  S('구포', 2, 'city', 3.2, 200), S('사상', 2, 'city', 3.0, 180), S('부산', 3, 'city', 3.6, 180),
  S('부전', 2, 'city', 3.8, 200), S('신해운대', 2, 'coast', 4.2, 220), S('기장', 1, 'coast', 4.4, 230),
  S('태화강', 3, 'city', 4.6, 240), S('경주', 3, 'hill', 4.8, 250), S('포항', 3, 'city', 4.6, 230),
  S('영덕', 1, 'coast', 4.8, 230), S('후포', 1, 'coast', 4.8, 240), S('울진', 1, 'coast', 5.0, 240),
  S('삼척', 2, 'coast', 4.6, 230), S('동해', 2, 'coast', 4.0, 200), S('묵호', 1, 'coast', 4.4, 200),
  S('정동진', 1, 'coast', 5.0, 230), S('강릉', 3, 'city', 5.8, 280), S('진부', 1, 'mount', 6.0, 300),
  S('평창', 1, 'mount', 6.2, 320), S('둔내', 1, 'mount', 6.4, 340), S('횡성', 1, 'mount', 6.6, 360),
  S('만종', 1, 'hill', 6.4, 380), S('서원주', 2, 'hill', 6.6, 400), S('양평', 2, 'hill', 6.0, 360),
  S('덕소', 2, 'city', 5.0, 300), S('청량리', 3, 'city', 4.2, 220),
  // added Dec 13: north along the Gyeongwon line
  S('회기', 2, 'city', 4.6, 240), S('창동', 2, 'city', 5.4, 280), S('의정부', 3, 'city', 5.8, 300),
  S('양주', 1, 'farm', 6.2, 320), S('덕정', 1, 'farm', 6.6, 340), S('동두천', 2, 'hill', 6.4, 330),
  S('소요산', 1, 'mount', 6.8, 320), S('전곡', 1, 'hill', 7.0, 300), S('연천', 1, 'farm', 7.4, 280),
  S('백마고지', 2, 'mount', 0, 0),
];

// type: steam diesel railcar tram metro emu highspeed maglev retro
// T(name, grade, type, cars, body, stripe, accent, vmax, accel, brake)
const T = (name, grade, type, cars, body, stripe, accent, vmax, acc, brk, glow = false) =>
  ({ name, grade, type, cars, body, stripe, accent, vmax, acc, brk, glow });
// trains added on Dec 13 (kept out of the old save order)
const N = (...a) => ({ ...T(...a), added: 2 });
export const TRAINS = [
  // 일반 (0)
  T('꼬마 디젤', 0, 'railcar', 1, '#c9c3b2', '#6f7f5a', '#3e4a35', 70, 0.55, 0.85),
  T('들판 디젤', 0, 'railcar', 2, '#e8e2cf', '#3c7a3a', '#2a4d2a', 85, 0.6, 0.9),
  T('새벽 통근', 0, 'metro', 2, '#d8dde2', '#2a6bbf', '#1d3f73', 90, 0.8, 1.0),
  T('동네 트램', 0, 'tram', 2, '#f2d34a', '#2f2f2f', '#c23b22', 70, 0.95, 1.2),
  T('증기 할아버지', 0, 'steam', 3, '#23262b', '#9c2a22', '#b8952e', 80, 0.45, 0.8),
  T('바다 바람', 0, 'railcar', 3, '#f0f2f3', '#1d8ac9', '#0e4f7a', 100, 0.65, 0.95),
  T('초록 통근', 0, 'metro', 4, '#dfe4e0', '#2e9a4a', '#1b5e2e', 100, 0.85, 1.05),
  T('노을 디젤', 0, 'diesel', 3, '#d96b2b', '#f4e3c2', '#3a2a20', 110, 0.5, 0.9),
  T('시내 트램', 0, 'tram', 3, '#e24a3b', '#f5f5f0', '#333333', 80, 1.0, 1.25),
  T('은빛 통근', 0, 'metro', 6, '#c7ccd1', '#e05a1d', '#5a2a14', 110, 0.9, 1.1),
  T('산골 디젤', 0, 'diesel', 4, '#2f5d3a', '#e8d27a', '#1e2a1e', 120, 0.55, 0.95),
  T('하늘 전철', 0, 'emu', 4, '#eef3f7', '#58a8e8', '#2a5e8c', 130, 0.75, 1.05),
  T('참새호', 0, 'emu', 4, '#b98a5a', '#f2e6d0', '#5a3a20', 135, 0.75, 1.05),
  T('단풍 증기', 0, 'steam', 4, '#5a1d14', '#d9a02a', '#c8a24a', 100, 0.5, 0.85),
  N('골목 트램', 0, 'tram', 3, '#4aa36a', '#f6f2e0', '#23402e', 85, 1.0, 1.25),
  N('시골 완행', 0, 'diesel', 4, '#a8452a', '#f2e8c8', '#3a1e14', 125, 0.55, 0.95),
  // 희귀 (1)
  T('파랑새호', 1, 'emu', 5, '#2a62c9', '#f4f6fa', '#e8c020', 150, 0.8, 1.1),
  T('강철 디젤', 1, 'diesel', 5, '#6a7480', '#f2c230', '#22272d', 140, 0.6, 1.0),
  T('도시의 별', 1, 'metro', 8, '#e9edf0', '#d1215a', '#6a0f2e', 120, 1.0, 1.15),
  T('해오름호', 1, 'emu', 6, '#f6f1e6', '#e8741c', '#8a3a10', 160, 0.8, 1.1),
  T('꽃길호', 1, 'diesel', 6, '#f2d9e3', '#d0457a', '#5a2a3a', 150, 0.6, 1.0),
  T('번개 증기', 1, 'steam', 5, '#1e2b4a', '#e6c84a', '#d8c070', 120, 0.55, 0.9),
  T('은하수 전철', 1, 'metro', 8, '#1f2540', '#8fa8ff', '#c8d0ff', 130, 1.05, 1.15),
  T('푸른 고래', 1, 'emu', 6, '#0f4c6e', '#7fd0e8', '#e8f4f8', 170, 0.85, 1.15),
  T('노란 나비', 1, 'tram', 4, '#f6c21c', '#1f5fa8', '#1f2f4a', 90, 1.05, 1.3),
  T('산들바람호', 1, 'emu', 7, '#e6f2ea', '#2fae7a', '#1d6046', 175, 0.85, 1.15),
  T('돌고래 특급', 1, 'diesel', 7, '#2aa0c8', '#f6f6f6', '#0f4a5e', 160, 0.65, 1.05),
  T('붉은 여우', 1, 'emu', 8, '#c8361e', '#f4d7a0', '#3a1208', 180, 0.9, 1.2),
  N('밤하늘 통근', 1, 'metro', 10, '#16203a', '#f0d050', '#9ab0e8', 135, 1.1, 1.2),
  N('여름 소나기', 1, 'emu', 8, '#3ab0d8', '#ffffff', '#1a5a7a', 185, 0.9, 1.2),
  // 에픽 (2)
  T('은빛 화살', 2, 'highspeed', 4, '#e7eaee', '#3a5fa8', '#c8102e', 230, 0.85, 1.35),
  T('회오리호', 2, 'emu', 8, '#5a3fa8', '#f0e6ff', '#1e1240', 190, 0.95, 1.2),
  T('검은 표범', 2, 'diesel', 8, '#1a1c20', '#e0b030', '#b0b4b8', 170, 0.7, 1.1),
  T('구름 위 열차', 2, 'retro', 5, '#f4f0e6', '#7a9cc8', '#c0a060', 170, 0.65, 1.05),
  T('청룡 특급', 2, 'highspeed', 6, '#0f6a5a', '#9fe0c8', '#f2f2ea', 250, 0.9, 1.4),
  T('황금 들판', 2, 'retro', 6, '#c89a2e', '#5a2a14', '#f4e6b0', 180, 0.65, 1.05),
  T('별빛 증기', 2, 'steam', 6, '#14183a', '#c8b060', '#e8d890', 140, 0.6, 0.95),
  T('백호 특급', 2, 'highspeed', 6, '#f6f6f6', '#2a2a2a', '#3a7ad0', 260, 0.95, 1.4),
  T('오로라 전철', 2, 'emu', 8, '#d8f0ea', '#8a4ad8', '#2ac0a0', 200, 1.0, 1.25),
  T('바다 독수리', 2, 'highspeed', 8, '#e8eef4', '#1c4a8a', '#f0b020', 270, 0.95, 1.45),
  N('사자왕호', 2, 'retro', 7, '#b8862a', '#4a1a0a', '#f8e0a0', 190, 0.7, 1.1),
  N('빙하 특급', 2, 'highspeed', 8, '#eaf6fb', '#5ac0e8', '#1a4a6a', 280, 1.0, 1.45),
  // 신화 (3)
  T('천둥새', 3, 'highspeed', 8, '#2a2f6a', '#f0d040', '#8ab0ff', 290, 1.0, 1.5),
  T('불사조', 3, 'highspeed', 8, '#c8241c', '#f6a020', '#fff0c0', 300, 1.0, 1.5),
  T('용의 숨결', 3, 'steam', 7, '#3a0f0f', '#e0a030', '#f0c860', 160, 0.7, 1.0),
  T('해태 특급', 3, 'highspeed', 8, '#f2ead8', '#2a8a5a', '#c89a30', 300, 1.05, 1.5),
  T('구미호', 3, 'maglev', 4, '#f6f2f8', '#e06a9a', '#8a2a5a', 330, 1.1, 1.55),
  T('봉황', 3, 'highspeed', 10, '#7a1f6a', '#f0c050', '#f8e8f0', 310, 1.05, 1.55),
  T('현무', 3, 'retro', 8, '#1a2a2a', '#4ab0a0', '#c8b070', 200, 0.75, 1.15),
  N('백두 특급', 3, 'highspeed', 10, '#f4f4f0', '#1a3a8a', '#d0302a', 315, 1.05, 1.55),
  N('바다 용', 3, 'maglev', 6, '#0e3a5a', '#40e0c0', '#e8f8ff', 345, 1.15, 1.6),
  // 전설 (4)
  T('황금 용', 4, 'highspeed', 10, '#d8b040', '#8a1a14', '#fff4c8', 330, 1.1, 1.6),
  T('별똥별 특급', 4, 'maglev', 6, '#1a1a3a', '#f0e070', '#a0c0ff', 380, 1.2, 1.65),
  T('태양의 마차', 4, 'retro', 8, '#e8b030', '#b02a14', '#fff2b0', 220, 0.8, 1.2),
  T('빛의 날개', 4, 'maglev', 8, '#f8fbff', '#40a0ff', '#ffd040', 400, 1.25, 1.7),
  T('시간 여행자', 4, 'steam', 8, '#2a1a0a', '#d8a030', '#f0d070', 180, 0.8, 1.1),
  N('은하 철마', 4, 'maglev', 10, '#20103a', '#ffd040', '#c0a0ff', 415, 1.3, 1.7),
  // 시크릿 (5)
  T('무지개 유령', 5, 'maglev', 10, '#f2f4ff', '#ff5ab0', '#5af0e0', 430, 1.3, 1.75, true),
  T('우주 고래', 5, 'maglev', 10, '#0a0f2a', '#5ad8ff', '#c070ff', 460, 1.35, 1.8, true),
  N('블랙홀 특급', 5, 'maglev', 10, '#050508', '#ffb040', '#ff60e0', 490, 1.4, 1.85, true),
];

// old (version 1) train order, used to move old saves to the new list
export const TRAINS_V1 = TRAINS.filter(t => !t.added).map(t => t.name);

export const TYPE_INFO = {
  steam: { label: '증기 기관차', seat: 60, loco: true, fare: 1.1, electric: false },
  diesel: { label: '디젤 기관차', seat: 72, loco: true, fare: 1.0, electric: false },
  railcar: { label: '디젤 동차', seat: 70, loco: false, fare: 1.0, electric: false },
  tram: { label: '트램', seat: 55, loco: false, fare: 0.9, electric: true },
  metro: { label: '통근 전철', seat: 120, loco: false, fare: 0.85, electric: true },
  emu: { label: '전기 열차', seat: 80, loco: false, fare: 1.05, electric: true },
  highspeed: { label: '고속 열차', seat: 64, loco: false, fare: 1.35, electric: true },
  maglev: { label: '자기부상 열차', seat: 70, loco: false, fare: 1.45, electric: true },
  retro: { label: '클래식 특급', seat: 40, loco: true, fare: 1.6, electric: false },
};
export const GRADE_FARE = [1, 1.3, 1.7, 2.2, 2.8, 3.6];
export const FARE_BASE = 120, FARE_PER_KM = 90;
export const STATION_WAIT = [0, 160, 320, 600]; // max waiting passengers by size

export function seatsOf(t) { const ti = TYPE_INFO[t.type]; return ti.seat * (ti.loco ? Math.max(1, t.cars - 1) : t.cars); }
export function fareMultOf(t) { return GRADE_FARE[t.grade] * TYPE_INFO[t.type].fare; }

// Prices: each train costs about h_k stops of earnings with the train before it.
(function price() {
  TRAINS[0].price = 0;
  for (let k = 0; k < TRAINS.length; k++) {
    const t = TRAINS[k];
    t.id = k;
    t.seats = seatsOf(t);
    t.unlockTo = Math.min(STATIONS.length, k + 2); // owning train k opens stations 1..k+2 (1-based)
    if (k === 0) continue;
    const p = TRAINS[k - 1];
    const reach = Math.min(STATIONS.length, k + 1);
    let km = 0, w = 0;
    for (let i = 0; i < reach; i++) { w += STATION_WAIT[STATIONS[i].size]; if (i < reach - 1) km += STATIONS[i].seg[0]; }
    const hop = km / Math.max(1, reach - 1), wait = w / reach;
    const load = Math.min(p.seats, wait * 0.8);
    const fare = (FARE_BASE + FARE_PER_KM * hop / 0.45) * fareMultOf(p);
    const perStop = 0.45 * load * fare * 1.1;
    const hops = 1.3 + k * 0.07;
    const raw = perStop * hops;
    const mag = Math.pow(10, Math.floor(Math.log10(raw)) - 1);
    t.price = Math.max(t.price || 0, Math.round(raw / mag) * mag, Math.round(TRAINS[k - 1].price * 1.08 / mag) * mag);
  }
})();

// approximate real positions [lat, lon] for the route map (same order as STATIONS)
export const GEO = [
  [37.556, 126.972], [37.530, 126.965], [37.514, 126.942], [37.516, 126.907], [37.402, 126.923],
  [37.266, 127.000], [37.145, 127.067], [36.991, 127.085], [36.810, 127.146], [36.601, 127.296],
  [36.451, 127.429], [36.332, 127.434], [36.306, 127.571], [36.248, 127.620], [36.175, 127.776],
  [36.230, 127.913], [36.114, 128.181], [36.128, 128.331], [35.990, 128.398], [35.879, 128.628],
  [35.815, 128.737], [35.647, 128.736], [35.474, 128.769], [35.400, 128.849], [35.206, 128.999],
  [35.163, 128.986], [35.115, 129.042], [35.164, 129.059], [35.178, 129.176], [35.245, 129.217],
  [35.538, 129.353], [35.798, 129.138], [36.071, 129.343], [36.415, 129.365], [36.677, 129.452],
  [36.993, 129.400], [37.442, 129.165], [37.497, 129.123], [37.546, 129.106], [37.691, 129.034],
  [37.764, 128.899], [37.636, 128.565], [37.562, 128.420], [37.509, 128.218], [37.484, 127.986],
  [37.385, 127.900], [37.379, 127.851], [37.493, 127.492], [37.587, 127.209], [37.580, 127.047],
  [37.589, 127.058], [37.653, 127.047], [37.738, 127.046], [37.775, 127.045], [37.843, 127.062],
  [37.928, 127.055], [37.948, 127.061], [38.025, 127.071], [38.101, 127.074], [38.207, 127.188]
];
// rough outline of the southern half of the peninsula, for decoration only
export const LAND = [
  [37.75, 126.55], [37.95, 126.75], [38.2, 126.95], [38.33, 127.1], [38.36, 127.5], [38.3, 128.1], [38.6, 128.35],
  [38.2, 128.6], [37.8, 128.95], [37.45, 129.2], [37.0, 129.43], [36.5, 129.45], [36.0, 129.58],
  [35.5, 129.47], [35.2, 129.25], [35.08, 129.05], [35.0, 128.6], [34.85, 128.2], [34.75, 127.75],
  [34.6, 127.3], [34.4, 126.6], [34.55, 126.3], [35.1, 126.35], [35.6, 126.5], [36.0, 126.6],
  [36.4, 126.5], [36.8, 126.15], [37.0, 126.7], [37.3, 126.6], [37.75, 126.55]
];
