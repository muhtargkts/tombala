// Tiny i18n for the player and admin pages. Languages: Turkish (tr) and English (en).
// Static text: data-i18n="key" (text), data-i18n-ph="key" (placeholder), data-i18n-title="key" (tooltip).
// Dynamic text: t('key', { var: value }). Pages listen for the "langchange" event to re-render.
const I18N = {
  tr: {
    'title.player': 'Tombala', 'title.admin': 'Tombala – Admin',
    'stage.1': 'Çinko 1', 'stage.2': 'Çinko 2', 'stage.3': 'Tombala',
    // player
    'p.enterName': 'Adını yaz ve kartını al:', 'p.namePh': 'Adın', 'p.join': 'Katıl',
    'p.regen': '🔄 Kartı değiştir', 'p.ranking': '🏅 Sıralama', 'p.gameOver': 'Oyun bitti',
    'p.nameTaken': 'Bu isim zaten alınmış. Başka bir isim yaz.',
    'p.removed': 'Oyundan çıkarıldın. Tekrar katılabilirsin.',
    'p.started': 'Oyun başladı, kart değiştirilemez.', 'p.full': 'Oyun dolu.',
    'p.won': '🎉 {stage} senin!', 'p.falseClaim': 'Henüz tamamlanmadı! Yanlış çağrı.', 'p.cantClaim': 'Şu an talep edilemez.',
    // admin
    'a.players': '{n} oyuncu', 'a.next': 'Sıradaki: {stage}', 'a.over': 'Oyun bitti 🎉',
    'a.joinQr': '📱 Katıl (QR)', 'a.newGame': 'Yeni Oyun', 'a.draw': 'Sayı Çek', 'a.ranking': '🏅 Sıralama',
    'a.rankHint': 'İşaretlediği ve çekilmiş sayılara göre. ✋ = şu an çağırabilir. ✗ = çekilmemiş sayı işaretlemiş.',
    'a.noPlayers': 'Henüz oyuncu yok.', 'a.left': 'kaldı', 'a.removeTitle': 'Oyuncuyu çıkar (ismini serbest bırakır)',
    'a.removeConfirm': '{name} oyundan çıkarılsın mı?', 'a.resetConfirm': 'Yeni oyun başlasın mı? Tüm kartlar yenilenir.',
    'a.badKey': 'Geçersiz admin anahtarı. Konsoldaki bağlantıyı kullan.',
    'a.joinTitle': '📱 Oyuna Katıl', 'a.close': 'Kapat', 'a.scan': 'Telefonunla QR kodu okut, adını yaz ve kartını al.',
    'a.internet': '🌐 İnternet', 'a.wifi': '📶 Aynı Wi-Fi', 'a.copy': 'Linki kopyala', 'a.copied': 'Kopyalandı ✓',
    'a.copyFail': 'Kopyalanamadı, linki elle seç', 'a.pasteHint': 'Cloudflare linkini kendin başlattıysan buraya yapıştır:',
    'a.add': 'Ekle', 'a.badUrl': 'Geçerli bir http(s) linki yaz.', 'a.qrAlt': 'QR kod',
  },
  en: {
    'title.player': 'Tombala', 'title.admin': 'Tombala – Admin',
    'stage.1': 'Çinko 1', 'stage.2': 'Çinko 2', 'stage.3': 'Tombala',
    'p.enterName': 'Enter your name and get your card:', 'p.namePh': 'Your name', 'p.join': 'Join',
    'p.regen': '🔄 New card', 'p.ranking': '🏅 Ranking', 'p.gameOver': 'Game over',
    'p.nameTaken': 'That name is already taken. Please use another name.',
    'p.removed': 'You were removed from the game. You can join again.',
    'p.started': 'The game has started, the card can no longer be changed.', 'p.full': 'The game is full.',
    'p.won': '🎉 You won {stage}!', 'p.falseClaim': 'Not complete yet! False claim.', 'p.cantClaim': 'Cannot claim right now.',
    'a.players': '{n} players', 'a.next': 'Next: {stage}', 'a.over': 'Game over 🎉',
    'a.joinQr': '📱 Join (QR)', 'a.newGame': 'New game', 'a.draw': 'Draw number', 'a.ranking': '🏅 Ranking',
    'a.rankHint': 'Based on marked numbers that were actually drawn. ✋ = can claim right now. ✗ = marked numbers that were not drawn.',
    'a.noPlayers': 'No players yet.', 'a.left': 'left', 'a.removeTitle': 'Remove player (frees their name)',
    'a.removeConfirm': 'Remove {name} from the game?', 'a.resetConfirm': 'Start a new game? All cards will be regenerated.',
    'a.badKey': 'Invalid admin key. Use the link printed in the console.',
    'a.joinTitle': '📱 Join the game', 'a.close': 'Close', 'a.scan': 'Scan the QR code with your phone, enter your name and get your card.',
    'a.internet': '🌐 Internet', 'a.wifi': '📶 Same Wi-Fi', 'a.copy': 'Copy link', 'a.copied': 'Copied ✓',
    'a.copyFail': 'Could not copy, select the link by hand', 'a.pasteHint': 'If you started Cloudflare yourself, paste the link here:',
    'a.add': 'Add', 'a.badUrl': 'Enter a valid http(s) link.', 'a.qrAlt': 'QR code',
  },
};

let LANG = (() => {
  if (typeof localStorage === 'undefined') return 'tr'; // e.g. loaded by tests in Node
  const saved = localStorage.getItem('lang');
  if (saved === 'tr' || saved === 'en') return saved;
  return /^tr/i.test(navigator.language || '') ? 'tr' : 'en';
})();

function t(key, vars) {
  let s = (I18N[LANG] && I18N[LANG][key]) || I18N.tr[key] || key;
  if (vars) for (const k in vars) s = s.replaceAll('{' + k + '}', vars[k]);
  return s;
}

function applyI18n() {
  document.documentElement.lang = LANG;
  document.querySelectorAll('[data-i18n]').forEach((el) => { el.textContent = t(el.dataset.i18n); });
  document.querySelectorAll('[data-i18n-ph]').forEach((el) => { el.placeholder = t(el.dataset.i18nPh); });
  document.querySelectorAll('[data-i18n-title]').forEach((el) => { el.title = t(el.dataset.i18nTitle); });
  document.querySelectorAll('[data-i18n-alt]').forEach((el) => { el.alt = t(el.dataset.i18nAlt); });
  document.querySelectorAll('[data-i18n-aria]').forEach((el) => { el.setAttribute('aria-label', t(el.dataset.i18nAria)); });
  document.querySelectorAll('#langswitch button').forEach((b) => b.classList.toggle('sel', b.dataset.lang === LANG));
}

function setLang(l) {
  if (l !== 'tr' && l !== 'en') return;
  LANG = l;
  localStorage.setItem('lang', l);
  applyI18n();
  window.dispatchEvent(new Event('langchange'));
}

function initI18n() {
  const box = document.getElementById('langswitch');
  if (box) {
    for (const l of ['tr', 'en']) {
      const b = document.createElement('button');
      b.dataset.lang = l; b.textContent = l.toUpperCase();
      b.onclick = () => setLang(l);
      box.append(b);
    }
  }
  applyI18n();
}

if (typeof module !== 'undefined') module.exports = { I18N };
