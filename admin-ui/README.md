# 🖥️ Admin UI & OAuth 2.0 Flow Simulator

본 서브프로젝트는 CSR 차세대 IdP 플랫폼의 웹 어드민 관리 대시보드이자, OAuth 2.1 인가 및 토큰 라이프사이클 흐름을 시각적으로 모니터링하고 시뮬레이션할 수 있는 **OAuth 2.0 Flow Simulator**가 내장된 웹 프론트엔드 애플리케이션입니다.

---

## 🚀 주요 기능 (Core Features)

1. **OAuth 2.0 Flow Simulator (`/simulation`)**
   - **클라이언트 인증 옵션별 흐름 지원**: `NONE` (Public), `CLIENT_SECRET_BASIC`, `PRIVATE_KEY_JWT` 세 가지 인증 모드 지원.
   - **그랜트 타입 지원**: `authorization_code` (PKCE 포함) 및 `client_credentials` (M2M) 흐름을 단계별 제어.
   - **인라인 사용자 인증**: 전체 화면 리다이렉트 없이 시뮬레이터 페이지 내에서 바로 사용자 계정을 선택해 중앙 Identity Provider 서버에 로그인하여 SSO 세션을 굽는 인라인 테스트 지원.
   - **실시간 명세 미리보기**: 토큰 교환 단계에서 실제로 전송할 HTTP POST 요청의 Header와 Form-Body(urlencoded) 데이터를 즉석에서 확인 가능.
   - **내장 JWT Decoder**: 서버로부터 발급받은 Access Token, Refresh Token 및 클라이언트가 서명한 Client Assertion (JWT)의 페이로드와 헤더를 즉석에서 평문으로 분석해 보여주는 디코더 탑재.
   - **토큰 라이프사이클 액션**: 토큰 갱신(Refresh Token), 토큰 강제 폐기(Revoke) 및 강제 SSO 로그아웃 버튼 탑재.

2. **사용자 및 클라이언트 관리 대시보드**
   - 등록된 사용자 계정 및 RBAC 역할/ABAC 속성 정보 조회 및 관리.
   - OAuth 2.1 클라이언트의 Redirect URI, Allowed Scopes, Token Auth Method(인증 방식) 및 JWKS 공개키 관리.

---

## 🛠 기술 스택 (Tech Stack)

- **Library / Core**: React 19, TypeScript
- **Bundler / Dev Server**: Vite 6 (Vite Proxy 설정 포함)
- **Styling**: Tailwind CSS 4, Lucide React (Icons)
- **State & Data Fetching**: TanStack Query v5 (React Query), Axios
- **Routing**: React Router DOM v6

---

## ⚙️ 로컬 프록시 설정 (`vite.config.ts`)

로컬 개발 환경에서는 크로스 도메인(CORS) 제한 없이 `auth-core` 백엔드 서버(포트 `8082`)와 통신하기 위해 Vite Dev Server의 Reverse Proxy 설정을 사용합니다.

```typescript
proxy: {
  // 1. 인가 코드 요청 API (접두사 유지)
  '/authorize': {
    target: 'http://localhost:8082',
    changeOrigin: true,
    secure: false,
  },
  // 2. 토큰 및 토큰 폐기 API (접두사 '/auth' 제거 후 백엔드 '/token' 등으로 맵핑)
  '/auth': {
    target: 'http://localhost:8082',
    changeOrigin: true,
    secure: false,
    rewrite: (path) => path.replace(/^\/auth/, ''),
  },
  // 3. 로그아웃 API (접두사 유지)
  '/logout': {
    target: 'http://localhost:8082',
    changeOrigin: true,
    secure: false,
  }
}
```
> **주의**: `/authorize` 경로는 `/auth`로 시작하기 때문에 매칭 우선순위를 보장하기 위해 객체 내부에서 반드시 `/auth` 규칙보다 **앞에 선언**되어야 올바르게 포워딩됩니다.

---

## 🏃 실행 방법 (How to Run)

### 1. 의존성 패키지 설치
```bash
cd admin-ui
npm install
```

### 2. 개발 서버 기동 (Dev Mode)
핫 리로딩이 활성화된 로컬 Vite 개발 서버를 구동합니다:
```bash
npm run dev
```
- **개발 환경 URL**: `http://localhost:5173`
- **시뮬레이터 직접 접근**: `http://localhost:5173/simulation`

### 3. 프로덕션 빌드
```bash
npm run build
```
- 빌드 결과물은 `dist/` 폴더에 정적 HTML/JS/CSS 파일로 저장됩니다.

---

## 💡 시뮬레이터 이용 팁 (Simulator Usage)

1. **상단 플로팅 툴바 활용**:
   - 시뮬레이터 진행 중 특정 API 오류 등으로 단계가 꼬이거나 세션 만료 테스트가 필요할 경우, 상단 우측 툴바의 **[Start Over]**(입력값 전체 초기화) 및 **[Force SSO Logout]**(인증 서버의 SSO 쿠키 삭제) 버튼을 사용해 언제든지 즉시 흐름을 리셋할 수 있습니다.
2. **클라이언트 셀렉트 정보**:
   - 타겟 클라이언트 드롭다운을 열면 각 클라이언트에 매핑된 **이메일 주소**와 지원하는 **그랜트 타입 목록**이 같이 표시되므로, 알맞은 인증 흐름을 매칭하여 테스트를 시작할 수 있습니다.
