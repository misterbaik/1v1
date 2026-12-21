import { useEffect, useState } from 'react';
import { supabase, supabaseReady } from './supabase.js';

const FALLBACK_SERVICES = [
  { slug: 'fish', title: '낚시 출조일지', description: '출조 날짜와 포인트, 물때와 조과를 사진과 함께 기록해요.', url: 'https://pickle.com/m/GSzuc7YR7D-K0fkwZjjANA', badge: '무료', ad_label: '낚시용품 · 선상낚시 예약', color: 'from-sky-200 to-blue-100', emoji: '🎣' },
  { slug: 'kayak', title: '카약·보팅일지', description: '항적과 거리, 바람과 파고를 남기고 다음 출항을 준비해요.', url: 'https://pickle.com/m/GSzuc7YR7D-K0fkwZjjANA', badge: '무료', ad_label: '카약·보팅 장비 · 안전용품', color: 'from-teal-200 to-emerald-100', emoji: '🛶' },
  { slug: 'puzzle', title: '직소퍼즐게임', description: '내 사진으로 퍼즐을 만들어 조각 수를 고르고 완성 기록에 도전해요.', url: 'https://muse.ai/s/jigso-peojeul-geim-gongyuyong-gxg6xxxlgxe9xaxnxa/_7Bc1ysdd6SsnOsFjMV4z6XRDm9zab5JN6HqiFZ_OYg', badge: '무료', ad_label: '퍼즐 제작 · 액자', color: 'from-violet-200 to-purple-100', emoji: '🧩' },
  { slug: 'puffer', title: '복어 피아노 연습실', description: '귀여운 복어 건반으로 단계별 악보를 따라 천천히 연습해요.', url: 'https://muse.ai/s/bogeo-kaerigteo-aeb-uc6xyoxmxedxnxw8/VM_yGkM4WupMMO08SC5ZjYelVDNwods3OTxiPEdUT1c', badge: '무료', ad_label: '악기 · 피아노 레슨', color: 'from-pink-200 to-rose-100', emoji: '🐡' },
  { slug: 'codi', title: '코디룸', description: '내 얼굴 사진을 쇼핑몰 모델 위에 겹쳐 가상 피팅해 확인해요.', url: 'https://muse.ai/s/eolgul-obeorei-aeb-xul7vxlchjxuwxs/OYt08x8gVeZ-rU84rOeGJAF5T4KS2kBknQ70Ra1o0iA', badge: '무료', ad_label: '패션 · 의류 쇼핑', color: 'from-amber-200 to-orange-100', emoji: '👗' },
  { slug: 'arcade', title: '코인오락실', description: '출석으로 모은 코인으로 즐기는 미니게임 모음. 한 판 10코인.', url: null, badge: '코인 사용', ad_label: '게임 · 기프티콘', color: 'from-fuchsia-200 to-pink-100', emoji: '🕹️' },
];

const GAMES = [
  { id: 'reaction', name: '반응속도', desc: '초록불이 켜지면 최대한 빨리 눌러요.', emoji: '⚡' },
  { id: 'rps', name: '가위바위보 대결', desc: '컴퓨터와 5판 승부예요.', emoji: '✊' },
  { id: 'number', name: '숫자 맞히기', desc: '1~50 사이 숫자를 맞혀요.', emoji: '🔢' },
  { id: 'mole', name: '두더지 잡기', desc: '20초 동안 두더지를 잡아요.', emoji: '🐹' },
  { id: 'memory', name: '순서 기억하기', desc: '빛나는 순서를 따라 눌러요.', emoji: '🧠' },
  { id: 'cards', name: '카드 짝 맞추기', desc: '같은 그림 카드 짝을 찾아요.', emoji: '🃏' },
];

// 게임 효과음 (파일 없이 WebAudio로 생성)
let audioCtx = null;
function beep(freq, dur = 0.12, delay = 0, type = 'sine', vol = 0.15) {
  try {
    audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
    if (audioCtx.state === 'suspended') audioCtx.resume();
    const t = audioCtx.currentTime + delay;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    gain.gain.setValueAtTime(vol, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(gain).connect(audioCtx.destination);
    osc.start(t);
    osc.stop(t + dur);
  } catch { /* 소리 안 나도 게임은 계속 */ }
}
const sfx = {
  tap: () => beep(660, 0.07, 0, 'triangle', 0.08),
  start: () => { beep(523, 0.1); beep(784, 0.14, 0.09); },
  win: () => { beep(523, 0.12); beep(659, 0.12, 0.11); beep(784, 0.12, 0.22); beep(1047, 0.22, 0.33); },
  lose: () => { beep(330, 0.16, 0, 'triangle'); beep(247, 0.24, 0.15, 'triangle'); },
};

export default function App() {
  const [view, setView] = useState('home');
  const [user, setUser] = useState(null);
  const [profile, setProfile] = useState(null);
  const [balance, setBalance] = useState(null);
  const [services, setServices] = useState(FALLBACK_SERVICES);
  const [notices, setNotices] = useState([]);
  const [toast, setToast] = useState('');
  const [authMode, setAuthMode] = useState(null); // 'login' | 'signup' | 'reset'
  const [recovery, setRecovery] = useState(false);

  const showToast = (msg) => { setToast(msg); setTimeout(() => setToast(''), 3500); };

  async function refreshMe(u = user) {
    if (!supabase || !u) { setProfile(null); setBalance(null); return; }
    const [{ data: p }, { data: w }] = await Promise.all([
      supabase.from('profiles').select('*').eq('id', u.id).single(),
      supabase.from('coin_wallets').select('balance').eq('user_id', u.id).single(),
    ]);
    setProfile(p || null);
    setBalance(w?.balance ?? 0);
  }

  useEffect(() => {
    if (!supabase) return;
    supabase.from('services').select('*').eq('is_public', true).order('sort_order')
      .then(({ data }) => {
        if (data?.length) {
          setServices(data.map((s) => ({
            ...FALLBACK_SERVICES.find((f) => f.slug === s.slug),
            ...s,
          })));
        }
      });
    supabase.from('notices').select('*').eq('is_public', true)
      .order('is_pinned', { ascending: false }).order('created_at', { ascending: false }).limit(5)
      .then(({ data }) => setNotices(data || []));
    supabase.auth.getSession().then(({ data }) => {
      const u = data.session?.user || null;
      setUser(u);
      refreshMe(u);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'PASSWORD_RECOVERY') setRecovery(true);
      const u = session?.user || null;
      setUser(u);
      refreshMe(u);
    });
    return () => sub.subscription.unsubscribe();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function checkAttendance() {
    if (!user) { setAuthMode('login'); return; }
    const { data, error } = await supabase.rpc('check_attendance');
    if (error) { showToast('출석 실패: ' + error.message); return; }
    const r = Array.isArray(data) ? data[0] : data;
    if (r?.already_done) showToast('오늘은 이미 출석했어요.');
    else showToast(`출석 완료! +${r.reward}코인${r.bonus ? ` 연속 보너스 +${r.bonus}` : ''}`);
    refreshMe();
  }

  function openService(s) {
    if (s.slug === 'arcade') { setView('arcade'); window.scrollTo(0, 0); return; }
    if (user && supabase) {
      supabase.from('usage_logs').insert({ user_id: user.id, service_slug: s.slug, action: 'open' }).then(() => {});
    }
    if (s.url) window.open(s.url, '_blank', 'noopener,noreferrer');
  }

  const isAdmin = profile?.role === 'admin';

  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-20 bg-[#fffaf2]/90 backdrop-blur border-b border-orange-100 shadow-[0_2px_12px_rgba(251,146,60,0.08)]">
        <div className="max-w-6xl mx-auto px-4 py-3 flex items-center gap-3">
          <button onClick={() => setView('home')} className="flex items-center gap-2 shrink-0">
            <img src="/logo.png" alt="1v1" className="h-9 w-auto" />
            <span className="font-extrabold text-lg text-rose-500">1v1.co.kr</span>
          </button>
          <nav className="hidden md:flex items-center gap-1 text-sm font-semibold ml-3 bg-white/70 border border-orange-100 rounded-full p-1">
            <button onClick={() => setView('home')}
              className={`px-3.5 py-1.5 rounded-full transition ${view === 'home' ? 'bg-violet-500 text-white shadow' : 'text-gray-600 hover:bg-violet-50 hover:text-violet-600'}`}>
              🏠 홈
            </button>
            <button onClick={() => setView('arcade')}
              className={`px-3.5 py-1.5 rounded-full transition ${view === 'arcade' ? 'bg-violet-500 text-white shadow' : 'text-gray-600 hover:bg-violet-50 hover:text-violet-600'}`}>
              🕹️ 코인오락실
            </button>
            {isAdmin && (
              <button onClick={() => setView('admin')}
                className={`px-3.5 py-1.5 rounded-full transition ${view === 'admin' ? 'bg-violet-500 text-white shadow' : 'text-violet-600 hover:bg-violet-50'}`}>
                🛠️ 관리자
              </button>
            )}
          </nav>
          <div className="ml-auto flex items-center gap-2">
            {user ? (
              <div className="flex items-center gap-1 bg-white border border-orange-100 rounded-full p-1 shadow-sm">
                {balance !== null && (
                  <span className="bg-amber-100 text-amber-700 font-bold text-sm px-3 py-1.5 rounded-full">🪙 {balance.toLocaleString()}</span>
                )}
                <button onClick={() => setView('mypage')}
                  className={`text-sm font-semibold px-3 py-1.5 rounded-full transition ${view === 'mypage' ? 'bg-rose-500 text-white' : 'hover:bg-rose-50 hover:text-rose-500'}`}>
                  👤 마이페이지
                </button>
                <button onClick={async () => { await supabase.auth.signOut(); setView('home'); }}
                  className="text-sm text-gray-400 hover:text-gray-600 px-2 py-1.5">
                  로그아웃
                </button>
              </div>
            ) : (
              <>
                <button onClick={() => setAuthMode('login')} className="text-sm font-semibold px-3 py-2 rounded-full hover:bg-white transition">로그인</button>
                <button onClick={() => setAuthMode('signup')} className="bg-gradient-to-r from-violet-500 to-rose-500 text-white text-sm font-bold px-4 py-2 rounded-full shadow">회원가입</button>
              </>
            )}
          </div>
        </div>
      </header>

      {!supabaseReady && (
        <div className="bg-amber-100 text-amber-800 text-center text-sm py-2 px-4">
          Supabase 키가 설정되지 않았어요. .env에 VITE_SUPABASE_PUBLISHABLE_KEY를 넣어 주세요.
        </div>
      )}

      <main className="max-w-6xl mx-auto px-4 pb-24 md:pb-12">
        {view === 'home' && (
          <Home services={services} notices={notices} user={user} profile={profile}
            balance={balance} onOpen={openService} onAttendance={checkAttendance}
            onSignup={() => setAuthMode('signup')} />
        )}
        {view === 'arcade' && (
          <Arcade user={user} balance={balance} refreshMe={refreshMe}
            onLogin={() => setAuthMode('login')} showToast={showToast} />
        )}
        {view === 'mypage' && user && (
          <MyPage user={user} profile={profile} balance={balance} refreshMe={refreshMe} showToast={showToast} onAttendance={checkAttendance} />
        )}
        {view === 'admin' && isAdmin && <Admin showToast={showToast} />}
      </main>

      <footer className="border-t border-orange-100 py-8 text-center text-sm text-gray-500">
        <img src="/logo.png" alt="" className="h-8 mx-auto mb-2 opacity-80" />
        웹에서는 대부분 무료예요. 광고 없는 웹앱은 코인 결제 후 다운로드할 수 있어요. (1번 결제 = 1번 다운로드)
      </footer>

      <nav className="md:hidden fixed bottom-0 inset-x-0 bg-white/95 backdrop-blur border-t border-orange-100 flex justify-around py-1.5 text-[11px] font-semibold z-20 shadow-[0_-2px_12px_rgba(0,0,0,0.05)]">
        <button onClick={() => setView('home')} className={`flex flex-col items-center gap-0.5 px-3 py-1 rounded-2xl ${view === 'home' ? 'text-violet-600 bg-violet-50' : 'text-gray-500'}`}>
          <span className="text-lg leading-none">🏠</span>홈
        </button>
        <button onClick={() => setView('arcade')} className={`flex flex-col items-center gap-0.5 px-3 py-1 rounded-2xl ${view === 'arcade' ? 'text-violet-600 bg-violet-50' : 'text-gray-500'}`}>
          <span className="text-lg leading-none">🕹️</span>오락실
        </button>
        <button onClick={() => (user ? setView('mypage') : setAuthMode('login'))} className={`flex flex-col items-center gap-0.5 px-3 py-1 rounded-2xl ${view === 'mypage' ? 'text-violet-600 bg-violet-50' : 'text-gray-500'}`}>
          <span className="text-lg leading-none">👤</span>마이
        </button>
      </nav>

      {authMode && (
        <AuthModal mode={authMode} setMode={setAuthMode} close={() => setAuthMode(null)} showToast={showToast} />
      )}
      {recovery && (
        <NewPasswordModal close={() => setRecovery(false)} showToast={showToast} />
      )}
      {toast && (
        <div className="fixed bottom-20 md:bottom-8 left-1/2 -translate-x-1/2 bg-gray-800 text-white px-5 py-3 rounded-full shadow-lg z-30 text-sm">
          {toast}
        </div>
      )}
    </div>
  );
}

function Home({ services, notices, user, profile, balance, onOpen, onAttendance, onSignup }) {
  return (
    <>
      <section className="mt-6 rounded-3xl bg-gradient-to-r from-violet-200 via-pink-100 to-amber-100 p-6 md:p-10 shadow-sm">
        <h1 className="text-2xl md:text-4xl font-extrabold">
          {user ? `${profile?.nickname || '회원'}님, 다시 만나서 반가워요 👋` : '나를 위한 서비스, 1v1'}
        </h1>
        <p className="mt-2 text-gray-600">웹에서는 대부분 무료예요. 매일 출석하면 코인이 쌓여요.</p>
        <div className="mt-5 flex flex-wrap gap-3 items-center">
          <button onClick={onAttendance} className="bg-rose-500 hover:bg-rose-600 text-white font-bold px-6 py-3 rounded-full shadow transition">
            🎁 오늘 출석하고 10코인 받기
          </button>
          {user && balance !== null && (
            <span className="bg-white/75 text-amber-700 font-bold text-sm px-4 py-2 rounded-full">🪙 보유 코인 {balance.toLocaleString()}개</span>
          )}
          {!user && <button onClick={onSignup} className="bg-white font-bold px-6 py-3 rounded-full shadow">무료로 시작하기</button>}
        </div>
      </section>

      <h2 className="mt-10 text-xl font-extrabold">✨ 나의 서비스</h2>
      <section className="mt-4 grid grid-cols-2 md:grid-cols-3 gap-4">
        {services.map((s) => (
          <article key={s.slug} className="bg-white rounded-3xl shadow-sm overflow-hidden flex flex-col transition duration-200 hover:-translate-y-1 hover:shadow-md">
            <div className={`bg-gradient-to-br ${s.color || 'from-pink-100 to-amber-100'} h-28 md:h-36 flex items-center justify-center`}>
              <span className="text-5xl md:text-6xl bg-white/70 w-20 h-20 md:w-24 md:h-24 rounded-full flex items-center justify-center">{s.emoji || '✨'}</span>
            </div>
            <div className="p-4 flex flex-col flex-1">
              <div className="flex items-center gap-2">
                <h3 className="font-extrabold">{s.title}</h3>
                <span className="text-[11px] bg-emerald-100 text-emerald-700 font-bold px-2 py-0.5 rounded-full">{s.badge}</span>
              </div>
              <p className="text-sm text-gray-500 mt-1 flex-1">{s.description}</p>
              <button onClick={() => onOpen(s)} className="mt-3 bg-violet-500 hover:bg-violet-600 text-white font-bold py-2.5 rounded-full transition">
                {s.slug === 'arcade' ? '플레이하기' : '앱 열기 ↗'}
              </button>
              {s.ad_label && (
                <p className="mt-3 text-[11px] text-gray-400 border border-dashed border-gray-200 rounded-xl px-2 py-1.5 text-center">
                  제휴 광고 · {s.ad_label}
                </p>
              )}
            </div>
          </article>
        ))}
      </section>

      <section className="mt-10 rounded-3xl bg-gradient-to-r from-sky-100 to-violet-100 p-6">
        <h2 className="font-extrabold text-lg">광고 없이 깔끔하게, 웹앱으로</h2>
        <p className="text-sm text-gray-600 mt-1">
          웹앱은 코인 결제 후에만 다운로드할 수 있고, 1번 결제 = 1번 다운로드예요. 다운로드는 결제 계정에 연결돼요.
        </p>
      </section>

      {notices.length > 0 && (
        <section className="mt-10">
          <h2 className="text-xl font-extrabold">공지사항</h2>
          <ul className="mt-3 bg-white rounded-3xl shadow-sm divide-y">
            {notices.map((n) => (
              <li key={n.id} className="p-4">
                <p className="font-bold">{n.is_pinned ? '📌 ' : ''}{n.title}</p>
                {n.body && <p className="text-sm text-gray-500 mt-1">{n.body}</p>}
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}

function AuthModal({ mode, setMode, close, showToast }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [nickname, setNickname] = useState('');
  const [error, setError] = useState('');
  const [errorField, setErrorField] = useState(null);
  const [busy, setBusy] = useState(false);

  async function submit(e) {
    e.preventDefault();
    setError(''); setErrorField(null); setBusy(true);
    try {
      if (mode === 'reset') {
        const { error: err } = await supabase.auth.resetPasswordForEmail(email, {
          redirectTo: window.location.origin,
        });
        if (err) throw err;
        showToast('비밀번호 재설정 메일을 보냈어요. 메일함(스팸함 포함)을 확인해 주세요.');
        close();
      } else if (mode === 'signup') {
        const { error: err } = await supabase.auth.signUp({
          email, password,
          options: { data: { nickname: nickname || email.split('@')[0] } },
        });
        if (err) throw err;
        showToast('가입 완료! 바로 이용할 수 있어요. 메일 인증하면 축하 코인을 받아요.');
        close();
      } else {
        const { error: err } = await supabase.auth.signInWithPassword({ email, password });
        if (err) {
          // 가입된 이메일인지 구분해서 안내
          let registered = null;
          try {
            const { data } = await supabase.rpc('email_registered', { p_email: email });
            if (typeof data === 'boolean') registered = data;
          } catch { /* 함수 없으면 통합 안내 */ }
          if (registered === false) {
            setErrorField('email');
            setError('가입되지 않은 이메일이에요. 회원가입을 먼저 해 주세요.');
          } else if (registered === true) {
            setErrorField('password');
            setError('가입된 이메일이에요. 비밀번호가 틀렸으니 다시 확인해 주세요.');
          } else {
            setError('이메일 또는 비밀번호가 맞지 않아요.');
          }
          return;
        }
        showToast('로그인했어요.');
        close();
      }
    } catch (err) {
      setError(err.message || '문제가 생겼어요. 잠시 후 다시 시도해 주세요.');
    } finally {
      setBusy(false);
    }
  }

  const inputCls = (field) =>
    `w-full border rounded-2xl px-4 py-3 outline-none focus:ring-2 focus:ring-violet-300 ${errorField === field ? 'border-rose-400 bg-rose-50' : 'border-gray-200'}`;

  return (
    <div className="fixed inset-0 bg-black/40 z-40 flex items-center justify-center p-4" onClick={close}>
      <div className="bg-white rounded-3xl w-full max-w-md p-6 shadow-xl" onClick={(e) => e.stopPropagation()}>
        <img src="/logo.png" alt="" className="h-12 mx-auto" />
        <h2 className="text-center text-xl font-extrabold mt-2">
          {mode === 'login' ? '다시 만나서 반가워요' : mode === 'reset' ? '비밀번호 찾기' : '1v1 시작하기'}
        </h2>
        <p className="text-center text-sm text-gray-500 mt-1">
          {mode === 'reset'
            ? '가입한 이메일로 비밀번호 재설정 링크를 보내드려요.'
            : '메일 인증 전에도 바로 이용할 수 있어요. 인증하면 축하 100코인을 받아요.'}
        </p>
        <div className="mt-5 bg-orange-50 rounded-full p-1 grid grid-cols-2 text-sm font-bold">
          <button onClick={() => setMode('login')} className={`py-2 rounded-full ${mode === 'login' ? 'bg-white shadow' : 'text-gray-500'}`}>로그인</button>
          <button onClick={() => setMode('signup')} className={`py-2 rounded-full ${mode === 'signup' ? 'bg-white shadow' : 'text-gray-500'}`}>회원가입</button>
        </div>
        <form onSubmit={submit} className="mt-5 space-y-3">
          {mode === 'signup' && (
            <input className={inputCls('nickname')} placeholder="닉네임" value={nickname} onChange={(e) => setNickname(e.target.value)} />
          )}
          <input className={inputCls('email')} type="email" required placeholder="이메일" value={email} onChange={(e) => setEmail(e.target.value)} />
          {mode !== 'reset' && (
            <input className={inputCls('password')} type="password" required placeholder="비밀번호" value={password} onChange={(e) => setPassword(e.target.value)} />
          )}
          {error && <p className="bg-rose-50 text-rose-600 text-sm font-semibold rounded-2xl px-4 py-3">{error}</p>}
          <button disabled={busy} className="w-full bg-gradient-to-r from-violet-500 to-rose-500 text-white font-extrabold py-3.5 rounded-full disabled:opacity-50">
            {busy ? '처리 중…' : mode === 'login' ? '로그인' : mode === 'reset' ? '재설정 메일 보내기' : '회원가입'}
          </button>
        </form>
        {mode === 'login' && (
          <button onClick={() => setMode('reset')} className="w-full text-center text-sm text-gray-500 mt-4 underline">
            비밀번호를 잊으셨나요?
          </button>
        )}
        {mode === 'reset' && (
          <button onClick={() => setMode('login')} className="w-full text-center text-sm text-gray-500 mt-4 underline">
            로그인으로 돌아가기
          </button>
        )}
      </div>
    </div>
  );
}

function NewPasswordModal({ close, showToast }) {
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e) {
    e.preventDefault();
    if (password.length < 6) { setError('비밀번호는 6자 이상으로 해 주세요.'); return; }
    if (password !== confirm) { setError('두 비밀번호가 서로 달라요. 다시 확인해 주세요.'); return; }
    setBusy(true); setError('');
    const { error: err } = await supabase.auth.updateUser({ password });
    setBusy(false);
    if (err) { setError('변경 실패: ' + err.message); return; }
    showToast('비밀번호를 바꿨어요. 이제 새 비밀번호로 로그인하세요.');
    close();
  }

  const cls = 'w-full border border-gray-200 rounded-2xl px-4 py-3 outline-none focus:ring-2 focus:ring-violet-300';
  return (
    <div className="fixed inset-0 bg-black/40 z-40 flex items-center justify-center p-4">
      <div className="bg-white rounded-3xl w-full max-w-md p-6 shadow-xl">
        <h2 className="text-center text-xl font-extrabold">새 비밀번호 설정</h2>
        <p className="text-center text-sm text-gray-500 mt-1">앞으로 로그인할 때 쓸 비밀번호를 정해 주세요.</p>
        <form onSubmit={submit} className="mt-5 space-y-3">
          <input className={cls} type="password" required placeholder="새 비밀번호 (6자 이상)" value={password} onChange={(e) => setPassword(e.target.value)} />
          <input className={cls} type="password" required placeholder="새 비밀번호 다시 입력" value={confirm} onChange={(e) => setConfirm(e.target.value)} />
          {error && <p className="bg-rose-50 text-rose-600 text-sm font-semibold rounded-2xl px-4 py-3">{error}</p>}
          <button disabled={busy} className="w-full bg-gradient-to-r from-violet-500 to-rose-500 text-white font-extrabold py-3.5 rounded-full disabled:opacity-50">
            {busy ? '처리 중…' : '비밀번호 변경'}
          </button>
        </form>
      </div>
    </div>
  );
}

function Arcade({ user, balance, refreshMe, onLogin, showToast }) {
  const [game, setGame] = useState(null);
  const [playId, setPlayId] = useState(null);
  const [busy, setBusy] = useState(false);

  async function start(g) {
    if (!user) { onLogin(); return; }
    setBusy(true);
    const { data, error } = await supabase.rpc('start_arcade', { p_game: g.id });
    setBusy(false);
    if (error) {
      showToast(error.message.includes('부족') ? '코인이 부족해요. 출석으로 모아 보세요.' : '시작 실패: ' + error.message);
      return;
    }
    const r = Array.isArray(data) ? data[0] : data;
    sfx.start();
    setPlayId(r.play_id);
    setGame(g);
    refreshMe();
  }

  async function finish(reward) {
    const { data, error } = await supabase.rpc('finish_arcade', { p_play: playId, p_reward: reward });
    if (error) showToast('보상 처리 실패: ' + error.message);
    else {
      const r = Array.isArray(data) ? data[0] : data;
      if (reward > 0) sfx.win(); else sfx.lose();
      showToast(reward > 0 ? `보상 +${r.reward}코인!` : '아쉽네요. 다음 판에 도전해요.');
    }
    setGame(null); setPlayId(null);
    refreshMe();
  }

  if (game) {
    const props = { onFinish: finish };
    return (
      <section className="mt-6 bg-white rounded-3xl shadow-sm p-6" onClickCapture={(e) => { if (e.target.closest('button')) sfx.tap(); }}>
        <h2 className="text-xl font-extrabold">{game.emoji} {game.name}</h2>
        <p className="text-sm text-gray-500">{game.desc} · 보상 최대 30코인</p>
        <div className="mt-6">
          {game.id === 'reaction' && <ReactionGame {...props} />}
          {game.id === 'rps' && <RpsGame {...props} />}
          {game.id === 'number' && <NumberGame {...props} />}
          {game.id === 'mole' && <MoleGame {...props} />}
          {game.id === 'memory' && <MemoryGame {...props} />}
          {game.id === 'cards' && <CardsGame {...props} />}
        </div>
      </section>
    );
  }

  return (
    <>
      <section className="mt-6 bg-gradient-to-r from-violet-600 to-pink-600 rounded-3xl p-6 text-white flex items-center gap-3 flex-wrap shadow">
        <div>
          <h2 className="text-2xl font-extrabold">🕹️ 코인오락실</h2>
          <p className="text-sm opacity-90 mt-1">한 판 10코인 · 성적에 따라 최대 30코인 보상</p>
        </div>
        {balance !== null && (
          <span className="ml-auto bg-white/20 border border-white/40 rounded-full px-4 py-1.5 font-bold text-sm">
            🪙 보유 {balance.toLocaleString()}코인
          </span>
        )}
      </section>
      <section className="mt-5 grid grid-cols-2 md:grid-cols-3 gap-4">
        {GAMES.map((g) => (
          <article key={g.id} className="bg-white rounded-3xl shadow-sm p-5">
            <div className="text-4xl">{g.emoji}</div>
            <h3 className="font-extrabold mt-2">{g.name}</h3>
            <p className="text-sm text-gray-500 mt-1">{g.desc}</p>
            <span className="inline-block bg-amber-100 text-amber-700 text-[11px] font-bold rounded-full px-2.5 py-1 mt-2">보상 최대 30코인</span>
            <button disabled={busy} onClick={() => start(g)} className="mt-3 w-full bg-rose-500 hover:bg-rose-600 text-white font-bold py-2.5 rounded-full disabled:opacity-50 transition">
              10코인으로 시작
            </button>
          </article>
        ))}
      </section>
      <p className="mt-6 text-[11px] text-gray-400 border border-dashed border-gray-200 rounded-xl px-3 py-2 text-center bg-white">
        제휴 광고 · 게임 · 기프티콘
      </p>
    </>
  );
}

function ReactionGame({ onFinish }) {
  const [state, setState] = useState('wait'); // wait | ready | go | done
  const [ms, setMs] = useState(null);
  const timer = useRefTimer();

  function begin() {
    setState('ready');
    timer.set(setTimeout(() => { setState('go'); timer.start = Date.now(); }, 1000 + Math.random() * 2500));
  }
  function tap() {
    if (state === 'wait') begin();
    else if (state === 'ready') { timer.clear(); setState('wait'); }
    else if (state === 'go') {
      const t = Date.now() - timer.start;
      setMs(t); setState('done');
    }
  }
  const reward = ms === null ? 0 : ms < 250 ? 30 : ms < 350 ? 20 : ms < 500 ? 10 : 5;
  return (
    <div className="text-center">
      <button onClick={tap}
        className={`w-full h-56 rounded-3xl text-white text-2xl font-extrabold ${state === 'go' ? 'bg-emerald-500' : state === 'ready' ? 'bg-rose-400' : 'bg-violet-400'}`}>
        {state === 'wait' && '눌러서 시작'}
        {state === 'ready' && '초록불을 기다리세요…'}
        {state === 'go' && '지금 눌러요!'}
        {state === 'done' && `${ms}ms`}
      </button>
      {state === 'done' && (
        <button onClick={() => onFinish(reward)} className="mt-4 bg-rose-500 text-white font-bold px-8 py-3 rounded-full">
          보상 {reward}코인 받기
        </button>
      )}
    </div>
  );
}

function useRefTimer() {
  const [id, setId] = useState(null);
  return {
    start: 0,
    set(t) { setId(t); },
    clear() { if (id) clearTimeout(id); },
  };
}

function RpsGame({ onFinish }) {
  const hands = ['✌️', '✊', '🖐️'];
  const [round, setRound] = useState(0);
  const [wins, setWins] = useState(0);
  const [msg, setMsg] = useState('가위·바위·보 중 하나를 고르세요. 5판 중 이긴 만큼 보상!');
  function play(me) {
    const cpu = Math.floor(Math.random() * 3);
    const win = (me - cpu + 3) % 3 === 1;
    const draw = me === cpu;
    const nextWins = wins + (win ? 1 : 0);
    const nextRound = round + 1;
    setWins(nextWins); setRound(nextRound);
    setMsg(`나 ${hands[me]} vs 컴퓨터 ${hands[cpu]} — ${draw ? '무승부' : win ? '이겼어요!' : '졌어요'} (${nextRound}/5판, ${nextWins}승)`);
    if (nextRound >= 5) setTimeout(() => onFinish(nextWins * 6), 900);
  }
  return (
    <div className="text-center">
      <p className="font-semibold">{msg}</p>
      <div className="mt-6 flex justify-center gap-4">
        {hands.map((h, i) => (
          <button key={h} onClick={() => play(i)} className="text-5xl bg-orange-50 hover:bg-orange-100 w-24 h-24 rounded-3xl">{h}</button>
        ))}
      </div>
    </div>
  );
}

function NumberGame({ onFinish }) {
  const [target] = useState(() => 1 + Math.floor(Math.random() * 50));
  const [guess, setGuess] = useState('');
  const [tries, setTries] = useState(0);
  const [msg, setMsg] = useState('1~50 사이 숫자를 맞혀 보세요. 적게 시도할수록 보상 커요.');
  function submit(e) {
    e.preventDefault();
    const g = parseInt(guess, 10);
    if (!g) return;
    const t = tries + 1;
    setTries(t); setGuess('');
    if (g === target) {
      const reward = t <= 3 ? 30 : t <= 5 ? 20 : t <= 8 ? 10 : 5;
      setMsg(`정답! ${t}번 만에 맞혔어요.`);
      setTimeout(() => onFinish(reward), 800);
    } else {
      setMsg(g < target ? `더 큰 숫자예요. (${t}번째)` : `더 작은 숫자예요. (${t}번째)`);
    }
  }
  return (
    <form onSubmit={submit} className="text-center">
      <p className="font-semibold">{msg}</p>
      <div className="mt-5 flex justify-center gap-2">
        <input type="number" min="1" max="50" value={guess} onChange={(e) => setGuess(e.target.value)}
          className="border border-gray-200 rounded-2xl px-4 py-3 w-32 text-center text-lg" placeholder="숫자" />
        <button className="bg-violet-500 text-white font-bold px-6 rounded-2xl">확인</button>
      </div>
    </form>
  );
}

function MoleGame({ onFinish }) {
  const [active, setActive] = useState(-1);
  const [score, setScore] = useState(0);
  const [left, setLeft] = useState(20);
  const [running, setRunning] = useState(false);

  function begin() {
    setScore(0); setLeft(20); setRunning(true);
    const moleTimer = setInterval(() => setActive(Math.floor(Math.random() * 9)), 700);
    const clock = setInterval(() => {
      setLeft((v) => {
        if (v <= 1) {
          clearInterval(moleTimer); clearInterval(clock);
          setActive(-1); setRunning(false);
          return 0;
        }
        return v - 1;
      });
    }, 1000);
  }
  const reward = Math.min(30, score * 2);
  return (
    <div className="text-center">
      <p className="font-semibold">점수 {score} · 남은 시간 {left}초</p>
      <div className="mt-5 grid grid-cols-3 gap-3 max-w-sm mx-auto">
        {Array.from({ length: 9 }).map((_, i) => (
          <button key={i} disabled={!running}
            onClick={() => { if (i === active) { setScore((s) => s + 1); setActive(-1); } }}
            className="h-24 rounded-3xl bg-amber-50 text-5xl">
            {i === active ? '🐹' : ''}
          </button>
        ))}
      </div>
      {!running && left === 20 && (
        <button onClick={begin} className="mt-5 bg-rose-500 text-white font-bold px-8 py-3 rounded-full">시작</button>
      )}
      {!running && left === 0 && (
        <button onClick={() => onFinish(reward)} className="mt-5 bg-rose-500 text-white font-bold px-8 py-3 rounded-full">
          보상 {reward}코인 받기
        </button>
      )}
    </div>
  );
}

function MemoryGame({ onFinish }) {
  const colors = ['bg-rose-400', 'bg-sky-400', 'bg-emerald-400', 'bg-amber-400'];
  const [seq, setSeq] = useState([]);
  const [input, setInput] = useState([]);
  const [flash, setFlash] = useState(-1);
  const [phase, setPhase] = useState('idle'); // idle | show | input | done
  const [msg, setMsg] = useState('순서를 보고 따라 눌러요. 단계가 오를수록 보상 커요.');

  function playSeq(s) {
    setPhase('show');
    s.forEach((c, i) => {
      setTimeout(() => setFlash(c), 600 * (i + 1));
      setTimeout(() => setFlash(-1), 600 * (i + 1) + 350);
    });
    setTimeout(() => { setPhase('input'); setMsg('따라 눌러 보세요.'); }, 600 * (s.length + 1));
  }
  function begin() {
    const s = [Math.floor(Math.random() * 4)];
    setSeq(s); setInput([]); setMsg('잘 보세요…');
    playSeq(s);
  }
  function tap(c) {
    if (phase !== 'input') return;
    const next = [...input, c];
    setInput(next);
    if (seq[next.length - 1] !== c) {
      const reward = Math.min(30, (seq.length - 1) * 5);
      setPhase('done');
      setMsg(`아쉬워요. ${seq.length - 1}단계까지 성공!`);
      setTimeout(() => onFinish(reward), 900);
      return;
    }
    if (next.length === seq.length) {
      const s = [...seq, Math.floor(Math.random() * 4)];
      setSeq(s); setInput([]); setMsg(`${seq.length}단계 성공! 다음 순서예요.`);
      setTimeout(() => playSeq(s), 700);
    }
  }
  return (
    <div className="text-center">
      <p className="font-semibold">{msg}</p>
      <div className="mt-5 grid grid-cols-2 gap-3 max-w-xs mx-auto">
        {colors.map((c, i) => (
          <button key={c} onClick={() => tap(i)}
            className={`h-28 rounded-3xl ${c} ${flash === i ? 'ring-8 ring-gray-700 scale-95' : 'opacity-80'}`} />
        ))}
      </div>
      {phase === 'idle' && (
        <button onClick={begin} className="mt-5 bg-rose-500 text-white font-bold px-8 py-3 rounded-full">시작</button>
      )}
    </div>
  );
}

function CardsGame({ onFinish }) {
  const faces = ['🐡', '🎣', '🧩', '👗', '🛶', '🕹️'];
  const [deck] = useState(() =>
    [...faces, ...faces].map((f, i) => ({ id: i, face: f })).sort(() => Math.random() - 0.5)
  );
  const [open, setOpen] = useState([]);
  const [matched, setMatched] = useState([]);
  const [tries, setTries] = useState(0);

  function tap(card) {
    if (open.includes(card.id) || matched.includes(card.id) || open.length === 2) return;
    const next = [...open, card.id];
    setOpen(next);
    if (next.length === 2) {
      const t = tries + 1;
      setTries(t);
      const [a, b] = next.map((id) => deck.find((d) => d.id === id));
      if (a.face === b.face) {
        const m = [...matched, a.id, b.id];
        setMatched(m); setOpen([]);
        if (m.length === deck.length) {
          const reward = t <= 8 ? 30 : t <= 12 ? 20 : t <= 16 ? 10 : 5;
          setTimeout(() => onFinish(reward), 700);
        }
      } else {
        setTimeout(() => setOpen([]), 800);
      }
    }
  }
  return (
    <div className="text-center">
      <p className="font-semibold">시도 {tries}번 · 맞힌 짝 {matched.length / 2}/6</p>
      <div className="mt-5 grid grid-cols-4 gap-3 max-w-md mx-auto">
        {deck.map((card) => {
          const shown = open.includes(card.id) || matched.includes(card.id);
          return (
            <button key={card.id} onClick={() => tap(card)}
              className={`h-20 rounded-2xl text-4xl ${shown ? 'bg-violet-100' : 'bg-violet-400'}`}>
              {shown ? card.face : ''}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function MyPage({ user, profile, balance, refreshMe, showToast, onAttendance }) {
  const [txs, setTxs] = useState([]);
  const [attendance, setAttendance] = useState([]);
  const [nickname, setNickname] = useState(profile?.nickname || '');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  useEffect(() => {
    supabase.from('coin_transactions').select('*').eq('user_id', user.id)
      .order('created_at', { ascending: false }).limit(20)
      .then(({ data }) => setTxs(data || []));
    supabase.from('attendance').select('*').eq('user_id', user.id)
      .order('attend_date', { ascending: false }).limit(31)
      .then(({ data }) => setAttendance(data || []));
  }, [user.id, balance]);

  async function saveNickname() {
    const { error } = await supabase.from('profiles').update({ nickname }).eq('id', user.id);
    if (error) showToast('저장 실패: ' + error.message);
    else { showToast('닉네임을 바꿨어요.'); refreshMe(); }
  }

  async function changePassword() {
    if (newPassword.length < 6) { showToast('비밀번호는 6자 이상으로 해 주세요.'); return; }
    if (newPassword !== confirmPassword) { showToast('두 비밀번호가 서로 달라요. 다시 확인해 주세요.'); return; }
    const { error } = await supabase.auth.updateUser({ password: newPassword });
    if (error) showToast('변경 실패: ' + error.message);
    else {
      showToast('비밀번호를 바꿨어요.');
      setNewPassword(''); setConfirmPassword('');
    }
  }

  async function resendConfirm() {
    const { error } = await supabase.auth.resend({ type: 'signup', email: user.email });
    showToast(error ? '발송 실패: ' + error.message : '인증 메일을 보냈어요. 메일함을 확인해 주세요.');
  }

  const verified = Boolean(user.email_confirmed_at);

  return (
    <>
      <h2 className="mt-8 text-2xl font-extrabold">마이페이지</h2>
      <section className="mt-5 grid md:grid-cols-2 gap-4">
        <div className="bg-white rounded-3xl shadow-sm p-6">
          <h3 className="font-extrabold">내 정보</h3>
          <p className="text-sm text-gray-500 mt-2">{user.email}</p>
          <p className="text-sm mt-1">
            등급 {profile?.grade === 'paid' ? '유료' : '무료'}
            {profile?.role === 'admin' && ' · 관리자'}
            {' · '}메일 인증 {verified ? '완료' : '미완료'}
          </p>
          {!verified && (
            <button onClick={resendConfirm} className="mt-3 bg-amber-400 text-white font-bold px-5 py-2.5 rounded-full text-sm">
              메일 인증하고 100코인 받기
            </button>
          )}
          <div className="mt-4 flex gap-2">
            <input value={nickname} onChange={(e) => setNickname(e.target.value)} placeholder="닉네임"
              className="border border-gray-200 rounded-2xl px-4 py-2.5 flex-1" />
            <button onClick={saveNickname} className="bg-violet-500 text-white font-bold px-5 rounded-2xl">저장</button>
          </div>
        </div>
        <div className="bg-gradient-to-br from-amber-100 to-rose-100 rounded-3xl shadow-sm p-6">
          <h3 className="font-extrabold">코인 지갑</h3>
          <p className="text-4xl font-extrabold mt-3">🪙 {(balance ?? 0).toLocaleString()}</p>
          <p className="text-sm text-gray-600 mt-2">출석·오락실 보상으로 모으고, 웹앱 다운로드에 사용해요.</p>
          <p className="text-sm text-gray-600 mt-1">최근 출석 {attendance.length}일 기록</p>
        </div>
      </section>

      <section className="mt-6 bg-white rounded-3xl shadow-sm p-6">
        <h3 className="font-extrabold">출석·코인</h3>
        <p className="text-sm text-gray-500 mt-2">매일 출석하면 10코인, 연속 출석하면 보너스 코인을 받아요. 최근 출석 {attendance.length}일 기록 · 보유 {(balance ?? 0).toLocaleString()}코인</p>
        <button onClick={onAttendance} className="mt-3 bg-gradient-to-r from-amber-400 to-rose-500 text-white font-bold px-5 py-2.5 rounded-full text-sm shadow">
          🪙 오늘 출석하고 10코인 받기
        </button>
      </section>

      <section className="mt-6 bg-white rounded-3xl shadow-sm p-6">
        <h3 className="font-extrabold">비밀번호 변경</h3>
        <div className="mt-3 flex flex-col sm:flex-row gap-2">
          <input type="password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} placeholder="새 비밀번호 (6자 이상)"
            className="border border-gray-200 rounded-2xl px-4 py-2.5 flex-1" />
          <input type="password" value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} placeholder="새 비밀번호 다시 입력"
            className="border border-gray-200 rounded-2xl px-4 py-2.5 flex-1" />
          <button onClick={changePassword} className="bg-violet-500 text-white font-bold px-5 py-2.5 rounded-2xl">변경</button>
        </div>
      </section>

      <section className="mt-6 bg-white rounded-3xl shadow-sm p-6">
        <h3 className="font-extrabold">코인 내역</h3>
        {txs.length === 0 ? (
          <p className="text-sm text-gray-400 mt-3">아직 내역이 없어요.</p>
        ) : (
          <ul className="mt-3 divide-y text-sm">
            {txs.map((t) => (
              <li key={t.id} className="py-2.5 flex justify-between">
                <span>{t.memo || t.type}<span className="text-gray-400 ml-2">{new Date(t.created_at).toLocaleString('ko-KR')}</span></span>
                <span className={`font-bold ${t.amount > 0 ? 'text-emerald-600' : 'text-rose-500'}`}>
                  {t.amount > 0 ? '+' : ''}{t.amount}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}

function Admin({ showToast }) {
  const [members, setMembers] = useState([]);
  const [notices, setNotices] = useState([]);
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [stats, setStats] = useState(null);

  async function load() {
    const [{ data: p }, { data: n }, { count: attCount }, { data: txs }] = await Promise.all([
      supabase.from('profiles').select('*').order('created_at', { ascending: false }).limit(100),
      supabase.from('notices').select('*').order('created_at', { ascending: false }).limit(20),
      supabase.from('attendance').select('*', { count: 'exact', head: true })
        .eq('attend_date', new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Seoul' })),
      supabase.from('coin_transactions').select('amount').limit(1000),
    ]);
    setMembers(p || []);
    setNotices(n || []);
    const issued = (txs || []).filter((t) => t.amount > 0).reduce((a, t) => a + t.amount, 0);
    const used = (txs || []).filter((t) => t.amount < 0).reduce((a, t) => a - t.amount, 0);
    setStats({ members: (p || []).length, todayAttendance: attCount || 0, issued, used });
  }
  useEffect(() => { load(); }, []);

  async function adjust(target, amount) {
    const { error } = await supabase.rpc('admin_adjust_coins', {
      p_target: target, p_amount: amount, p_memo: '관리자 조정',
    });
    showToast(error ? '실패: ' + error.message : `${amount > 0 ? '+' : ''}${amount}코인 조정 완료`);
    load();
  }

  async function addNotice(e) {
    e.preventDefault();
    const { error } = await supabase.from('notices').insert({ title, body });
    if (error) showToast('등록 실패: ' + error.message);
    else { showToast('공지를 등록했어요.'); setTitle(''); setBody(''); load(); }
  }

  async function deleteNotice(id) {
    const { error } = await supabase.from('notices').delete().eq('id', id);
    showToast(error ? '삭제 실패: ' + error.message : '공지를 삭제했어요.');
    load();
  }

  return (
    <>
      <h2 className="mt-8 text-2xl font-extrabold">관리자</h2>
      {stats && (
        <section className="mt-5 grid grid-cols-2 md:grid-cols-4 gap-4">
          {[['회원 수', stats.members], ['오늘 출석', stats.todayAttendance], ['코인 발행', stats.issued], ['코인 사용', stats.used]].map(([label, v]) => (
            <div key={label} className="bg-white rounded-3xl shadow-sm p-5">
              <p className="text-sm text-gray-500">{label}</p>
              <p className="text-2xl font-extrabold mt-1">{Number(v).toLocaleString()}</p>
            </div>
          ))}
        </section>
      )}

      <section className="mt-6 bg-white rounded-3xl shadow-sm p-6">
        <h3 className="font-extrabold">회원 관리</h3>
        <ul className="mt-3 divide-y text-sm">
          {members.map((m) => (
            <li key={m.id} className="py-3 flex flex-wrap items-center gap-2">
              <span className="font-bold">{m.nickname || '(닉네임 없음)'}</span>
              <span className="text-gray-400">{m.grade === 'paid' ? '유료' : '무료'}{m.role === 'admin' ? ' · 관리자' : ''} · {m.status}</span>
              <span className="ml-auto flex gap-1">
                <button onClick={() => adjust(m.id, 100)} className="bg-emerald-100 text-emerald-700 font-bold px-3 py-1.5 rounded-full">+100</button>
                <button onClick={() => adjust(m.id, -100)} className="bg-rose-100 text-rose-600 font-bold px-3 py-1.5 rounded-full">-100</button>
              </span>
            </li>
          ))}
        </ul>
      </section>

      <section className="mt-6 bg-white rounded-3xl shadow-sm p-6">
        <h3 className="font-extrabold">공지 관리</h3>
        <form onSubmit={addNotice} className="mt-3 space-y-2">
          <input required value={title} onChange={(e) => setTitle(e.target.value)} placeholder="공지 제목"
            className="w-full border border-gray-200 rounded-2xl px-4 py-2.5" />
          <textarea value={body} onChange={(e) => setBody(e.target.value)} placeholder="공지 내용"
            className="w-full border border-gray-200 rounded-2xl px-4 py-2.5" rows={3} />
          <button className="bg-violet-500 text-white font-bold px-6 py-2.5 rounded-full">공지 등록</button>
        </form>
        <ul className="mt-4 divide-y text-sm">
          {notices.map((n) => (
            <li key={n.id} className="py-2.5 flex items-center gap-2">
              <span className="font-semibold">{n.title}</span>
              <button onClick={() => deleteNotice(n.id)} className="ml-auto text-rose-500 font-bold">삭제</button>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
