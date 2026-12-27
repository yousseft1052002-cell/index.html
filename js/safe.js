/* Audius and Radio Browser are open: anyone can add to them. This keeps extremist
   and hateful uploads out of every list, and lets each person hide an artist. */
const Safe = (() => {
  // accounts that publish armed-group propaganda
  const who = new Set(['dEKb3N2', 'WrdkOB', 'JG798o6', 'dRYx1vK', 'vrmGZm', 'RKoE8ER', 'j4AObWB', 'd9b1EQ2', '4za3Mq9', '35QAWlM', 'Z42g45J', 'r2XAlxZ', 'E0v3YAR', 'XZRGYZ', 'OJy9X', '7Y2oEKA', 'YJRmQjW', 'QK0wVw', '6vr83M', 'GYxjXjw']);
  // checked against text after plain() has unified spelling
  const ar = /دوله الاسلام|الدوله الاسلاميه|دوله الخلافه|الخلافه الاسلاميه|داعش|الصوارم|مؤسسه اجناد|موسسه اجناد|جهاد|مجاهد|استشهادي|لاح فجر|مرج دابق|جحيم الكفر|الكفار|المرهفات|الوغ[يا]|الكماه|عزف السلاح|دوله الحق|رثيت جنود|توحيد ميديا|رصوا الصفوف|جرد سيوف|الي الموت|نحو ممات|بثار|القاعده الجهاد|كتائب|النزال|القسام|ابو عبيده|تورابورا|طوفان الاقصي|احمل السلاح|سمر الحراب|موسسه|مناصر|ارشيف الخلاف|صدي التوحيد|صرح الموحد|الاشاوس|جنود الفداء|سلامي علي الدوله|عبوات|الاقتحام/;
  const en = /islamic state|\bisis\b|\bisil\b|\bdaesh\b|dawlat? (al|ul) ?islam|salil (al|as)|\bajnad\b|\bjihad|mujahid|al ?qa[ei]da|\btaliban\b|khilafah|\b14 ?88\b|\b1488\b|white power|white pride|\brahowa\b|sieg heil|heil hitler|\bhitler\b|\bnazi\b|race war|ethnic cleansing|genocide|holohoax|gas the|kill all|\bkkk\b|sale?el (al|as)|al ?qassam|abu ?obe?ida|\bhamas\b|horst wessel|fahne hoch|\bwolfnacht\b|\bskrewdriver\b|\blandser\b|stahlgewitter|rechtsrock|waffen ?ss|deutschland erwache|remove kebab|blood (and|&) honou?r|combat ?18|atomwaffen|white race|\bnigger|\bfaggots?\b|\bkikes?\b/;
  const off = /devotional|comedy|islamic|religio|\bkids\b/i, talk = /spoken|podcast|audiobook|sermon|speech/i;   // this is a music app
  // chants pass for songs here, and most of the propaganda travels as chants, so those come from the licensed catalogue only
  const chant = /نشيد|اناشيد|انشوده|انشاد|منشد|nashee+d|nashi+d|neshee+d|neshid|nasyid|nasyeed/;
  // copies pulled off other sites, which give themselves away by the file name
  const rip = /y2m(eta|ate)|yt1s|ytmp3|snaptube|savefrom|ssyoutube|x2(mate|download)|onlymp3|\b(64|96|128|160|192|256|320) ?kbps\b|[(_ ](128|160|192|256|320)k\)|\bt-series\b/i;
  // Arabic script: verified artists, artists with a real following, and small ones checked by hand
  const AR = /[\u0600-\u06ff]/, small = new Set(DATA.arabWho.split(' ')), known = u => u.is_verified || u.follower_count >= 200 || small.has(u.id);
  const adult = /\bporn|\bxxx\b|\berotic|\bhentai|\bsex ?(radio|music|fm)/;
  // stations run by armed groups that many countries list as terrorist organisations; the short names only count in their own country
  const outlet = /المنار|al ?manar|قناه المسيره|اذاعه المسيره|al ?masirah|صوت الاقصي|اذاعه الاقصي|al ?aqsa (voice|radio)|صوت القدس|النجباء|nujaba|الاتجاه|al ?etejah|اذاعه البيان|al ?bayan radio/, local = { LB: /النور|\bnour\b/, YE: /\bsam fm\b|سام اف|المسيره/, IQ: /العهد|al ?ahad/, SO: /andalus|الاندلس/ };
  const armed = s => { const p = plain(s.name); return outlet.test(p) || !!local[s.countrycode]?.test(p) };
  const bad = s => { const p = plain(s); return ar.test(p) || en.test(p) || adult.test(p) };
  const hidden = id => S.hide.some(h => String(h.id) === String(id));
  return {
    bad, hidden, rip: s => rip.test(s),
    /* a song from Audius, before it becomes one of ours */
    song(t, searching) {
      const u = t.user, g = t.genre || '', text = `${t.title} ${u.name} ${u.handle} ${t.tags || ''}`;
      if (who.has(u.id) || hidden(u.id) || bad(text) || rip.test(text) || talk.test(g) || chant.test(plain(text + ' ' + g))) return false;
      if (off.test(g) && !searching) return false;
      return !AR.test(t.title + u.name + g) || known(u);
    },
    artist: u => !who.has(u.id) && !hidden(u.id) && !bad(`${u.name} ${u.handle}`) && !chant.test(plain(u.name)) && (!AR.test(u.name) || known(u)),
    list: p => !!p.user && !who.has(p.user.id) && !hidden(p.user.id) && !bad(`${p.playlist_name} ${p.user.name}`) && !chant.test(plain(p.playlist_name)) && (!AR.test(p.playlist_name + p.user.name) || known(p.user)),
    station: s => !hidden(s.stationuuid) && !armed(s) && !bad(`${s.name} ${s.tags}`)
  };
})();
