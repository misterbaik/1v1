# 1v1.co.kr 웹앱

React + Vite + Tailwind CSS + Supabase로 만든 1v1.co.kr 실제 배포용 웹앱입니다.
회원가입·로그인·출석·코인·코인오락실·마이페이지·관리자 페이지가 Supabase DB와 직접 연결됩니다.

## 로컬 실행

```bash
npm install
cp .env.example .env   # .env에 VITE_SUPABASE_PUBLISHABLE_KEY 값 입력
npm run dev
```

키 값은 Supabase 대시보드 > Connect 또는 Settings > API에서 복사하세요.
publishable(anon) 키만 사용합니다. service_role 키와 DB 비밀번호는 절대 넣지 마세요.

## 빌드

```bash
npm run build   # dist/ 폴더 생성
```

## Cloudflare Pages 배포

1. 이 코드를 GitHub 저장소에 올립니다. (`.env`는 올리지 않습니다 — `.gitignore`에 포함됨)
2. Cloudflare 대시보드 > Workers & Pages > Create > Pages > Connect to Git에서 저장소를 연결합니다.
3. 빌드 설정을 입력합니다.
   - Framework preset: Vite
   - Build command: `npm run build`
   - Build output directory: `dist`
4. Settings > Environment variables에 아래 두 개를 등록합니다. (Production과 Preview 모두)
   - `VITE_SUPABASE_URL` = `https://gyxxxbmuulfynrivcbgi.supabase.co`
   - `VITE_SUPABASE_PUBLISHABLE_KEY` = Supabase publishable 키
5. Deploy를 누르면 `*.pages.dev` 주소로 먼저 열립니다. 여기서 로그인·출석이 되는지 확인하세요.

GitHub 없이 올리려면 로컬에서 `npm run build` 후 `dist` 폴더를
Cloudflare Pages의 Direct Upload로 올려도 됩니다. 단, 환경변수는 빌드 전에 `.env`에 있어야 합니다.

## 도메인 1v1.co.kr 연결 순서

1. Cloudflare에 도메인을 추가합니다. (Websites > Add a site > `1v1.co.kr`)
2. Cloudflare가 알려주는 네임서버 2개를 도메인 등록 업체(가비아 등) 관리 화면에서 교체합니다.
   전파에 수 시간 걸릴 수 있습니다.
3. Pages 프로젝트 > Custom domains > Set up a custom domain에서 `1v1.co.kr`과 `www.1v1.co.kr`을 추가합니다.
   Cloudflare가 DNS 레코드와 HTTPS 인증서를 자동으로 설정합니다.
4. Supabase 대시보드 > Authentication > URL Configuration에서
   Site URL을 `https://1v1.co.kr`로 바꾸고, Redirect URLs에 `https://1v1.co.kr/**`를 추가합니다.
   (메일 인증 링크가 localhost로 가는 문제를 막기 위함)

## 참고

- DB 테이블·함수는 이미 Supabase 프로젝트에 만들어져 있습니다.
  (초기 설정 SQL과 로그인 이메일 확인 함수 실행 완료 상태 기준)
- 관리자 페이지는 `profiles.role = 'admin'`인 계정으로 로그인했을 때만 보입니다.
- 코인 지급·차감·출석·오락실 보상은 모두 서버 함수(RPC)로 처리되어 화면에서 조작할 수 없습니다.
- 오락실 보상 점수는 아직 화면에서 보내는 값이라 상한(최대 30)만 걸려 있습니다.
  실서비스 전 게임 결과 서버 검증을 추가하는 것을 권장합니다.
