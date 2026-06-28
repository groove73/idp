# CSR 차세대 IdP 플랫폼 (MVP Version)

본 프로젝트는 CSR(Client-Side Rendering) 환경에 최적화되고 포스트 양자 암호화(PQC) 및 Passkey-First 아키텍처를 지원하는 차세대 Identity Provider(IdP) 플랫폼입니다. MVP 단계에서는 핵심 인증 및 인가를 담당하는 3대 서비스(`identity`, `auth-core`, `token`)를 중심으로 구동됩니다.

---

## 🏗️ MVP 3대 핵심 서비스

1. **Identity Service (`identity`)**
   - 사용자 마스터 데이터 및 권한 체계(RBAC) 관리
   - Argon2id를 적용한 패스워드 해싱 및 사용자 자격 증명 검증
2. **Auth Core Service (`auth-core`)**
   - OAuth 2.1 규격(Authorization Code + PKCE 필수화) 및 OIDC 1.0 프로토콜 핸들링
   - Redis 기반 SSO 분산 세션 관리 및 인증 상태 제어
3. **Token Service (`token`)**
   - JWT 토큰 발급 및 비대칭 키 서명 로테이션(JWKS) 관리
   - ML-DSA 기반 하이브리드 포스트 양자 암호화(PQC) 및 RTR(Refresh Token Rotation) 지원

---

## 🔄 시스템 간 호출 관계 (Call Relationships)

MVP 서비스를 관통하는 OAuth 2.1 인가 코드 흐름에서의 각 컴포넌트 간 트래픽 흐름 및 호출 방식은 다음과 같습니다.

```mermaid
sequenceDiagram
    autonumber
    actor User as 사용자 (브라우저)
    participant GW as API Gateway
    participant Auth as Auth Core Service
    participant Redis as Redis Cache
    participant DB as PostgreSQL
    participant Token as Token Service

    User->>GW: 1. 인가 요청 (GET /authorize?client_id=...&code_challenge=...)
    GW->>Auth: 라우팅 (gRPC/HTTP)
    Auth->>Redis: SSO 세션 확인
    alt 세션 없음 (최초 로그인)
        Auth-->>User: 로그인 페이지(HTML) 반환
        User->>Auth: 로그인 시도 (POST /authorize with credentials)
        Auth->>DB: 사용자 식별 및 패스워드 대조
        Auth->>Redis: SSO 세션 신규 등록
    end
    Auth->>Redis: 인가 코드 & code_challenge 임시 저장 (TTL 1분)
    Auth-->>User: Authorization Code 반환 (302 Redirect)
    
    User->>GW: 2. 토큰 교환 요청 (POST /token with code_verifier)
    GW->>Auth: 라우팅
    Auth->>Redis: 인가 코드 및 code_challenge 조회 (즉시 파기)
    Auth->>Auth: PKCE 검증 연산 (SHA-256(verifier) == challenge)
    
    Note over Auth, Token: mTLS 기반 내부 gRPC 통신 실행
    Auth->>Token: IssueInternalTokens 요청 (gRPC)
    Token-->>Auth: JWT Access/Refresh Token 응답
    Auth-->>User: JWT Bearer 토큰 세트 반환 (JSON)
```

---

## 🧪 테스트 방법 (How to Test)

Docker Compose 로컬 인프라를 구동하고, 인가 흐름 및 토큰 교환을 직접 테스트하는 방법입니다.

### 1. 인프라 실행 및 데이터베이스 초기화
로컬 환경에서 PostgreSQL 17 및 Redis 7.2 클러스터를 구동합니다.
```bash
docker-compose up -d idp-postgres idp-redis
```
- 데이터베이스 구동 시 `db/init.sql` 스크립트가 실행되어 `users`, `oauth_clients`, `passkeys`, `audit_logs` 테이블이 자동으로 생성됩니다.

### 2. 테스트용 시드 데이터(Seed Data) 적재
PostgreSQL에 접속하여 테스트용 OAuth 클라이언트와 테스트 사용자를 등록합니다.

```sql
-- 테스트 사용자 생성 (비밀번호: password123)
INSERT INTO users (user_id, email, password_hash, status)
VALUES ('a3b1029c-829d-4c3e-8f9d-7201c8932901', 'test@csr.com', 'password123', 'ACTIVE');

-- 테스트 OAuth 클라이언트 등록
INSERT INTO oauth_clients (client_id, client_secret_hash, client_name, redirect_uris, allowed_scopes, token_settings)
VALUES (
    'test-client-id',
    'test-client-secret',
    'Test Web Application',
    ARRAY['http://localhost:3000/callback'],
    ARRAY['openid', 'profile', 'email'],
    '{"accessTokenTtl": 900, "refreshTokenTtl": 2592000}'::jsonb
);
```

### 3. OAuth 2.1 인가 코드 흐름 테스트

#### A. 인가 요청 (Browser or Curl)
브라우저 혹은 API 테스트 도구(Postman 등)로 아래 URI에 접근합니다:
```text
http://localhost:8082/authorize?client_id=test-client-id&redirect_uri=http://localhost:3000/callback&scope=openid%20profile&response_type=code&code_challenge=E9Melhoa2OwvFrGMTJguCH5yOF4g99FijKVG0OB9-T0&code_challenge_method=S256&state=xyz123
```
- 로그인 화면이 렌더링되면 아이디 `test@csr.com`, 패스워드 `password123`으로 로그인을 완료합니다.
- 성공적으로 리다이렉트되어 `http://localhost:3000/callback?code=AUTH_CODE_VALUE&state=xyz123` 형태의 주소로 이동합니다. 파라미터 내 `code` 값을 복사합니다.

#### B. 토큰 교환 요청 (Token Exchange)
인가 코드와 PKCE `code_verifier`를 사용하여 최종 JWT 토큰을 요청합니다:
```bash
curl -X POST http://localhost:8082/token \
  -H "Content-Type: application/x-www-form-urlencoded" \
  -d "grant_type=authorization_code" \
  -d "client_id=test-client-id" \
  -d "code=AUTH_CODE_VALUE" \
  -d "redirect_uri=http://localhost:3000/callback" \
  -d "code_verifier=dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOOpO0"
```
- **성공 응답 예시**:
  ```json
  {
    "access_token": "eyJhbGciOiJSUzI1NiIsInR5cCI6IkpXVCJ9...",
    "refresh_token": "rtr_session_9281c3e...",
    "expires_in": 900,
    "token_type": "Bearer"
  }
  ```

#### C. UserInfo 조회 테스트
발급받은 `access_token`으로 사용자의 상세 프로필 정보를 조회합니다:
```bash
curl -H "Authorization: Bearer <ACCESS_TOKEN>" http://localhost:8082/userinfo
```
- **성공 응답 예시**:
  ```json
  {
    "sub": "a3b1029c-829d-4c3e-8f9d-7201c8932901",
    "email": "test@csr.com",
    "email_verified": true,
    "status": "ACTIVE"
  }
  ```

---

## 💻 OAuth 2.0 Flow Simulator (웹 시뮬레이터)

로컬 빌드 환경(`npm run dev`)에서 복잡한 OAuth 2.1 인가 코드 흐름(PKCE 연산, 디렉션 세션, 토큰 교환 및 라이프사이클)을 웹 기반 UI에서 시각적으로 쉽게 모니터링하고 제어할 수 있는 시뮬레이터를 제공합니다.

- **접근 주소**: `http://localhost:5173/simulation`
- **주요 기능**:
  - 세 가지 클라이언트 인증 모드(`NONE`, `CLIENT_SECRET_BASIC`, `PRIVATE_KEY_JWT`) 실시간 전환 및 인라인데이터 자동 생성
  - 인증 서버로의 인라인 사용자 로그인(SSO 세션 수립) 및 인가 코드 획득 흐름 가시화
  - 토큰 요청 Payload 명세 확인 및 실제 HTTP POST 발급 결과 대조
  - **JWT Decoder 내장**: 엑세스/리프레시 토큰과 클라이언트 어설션 헤더/페이로드를 파싱하여 plaintext로 실시간 출력
  - **Token Lifecycle Actions**: 발급된 토큰 갱신(Refresh), 강제 폐기(Revoke) 및 중앙 SSO 로그아웃 기능 지원

---

## 📝 개발 이력 및 트러블슈팅 문서

프로젝트의 고도화 작업 과정과 주요 트러블슈팅 경험을 담은 기술 블로그 포스트 포맷 문서가 `docs/` 디렉토리에 정리되어 있습니다.

1. **[docs/blog_post_part1.md](file:///Volumes/data/code/idp/docs/blog_post_part1.md)**:
   - JDK 24 JPMS 모듈 캡슐화 해제 설정 (`build.gradle.kts` 고도화)
   - BouncyCastle 기반 Argon2id 비밀번호 검증 복구
   - Reactive Event Loop 스레드 차단 문제 예방 (JAX-RS `@Blocking` 및 Vert.x `executeBlocking` 비동기 워커 스레드 오프로딩)
   - javax.annotation.Generated 컴파일 전파 설정 (`java-library` 및 `api` 상속)
2. **[docs/blog_post_part2.md](file:///Volumes/data/code/idp/docs/blog_post_part2.md)**:
   - Vite Proxy 매핑 우선순위 및 404 Not Found 트러블슈팅
   - 413 Request Entity Too Large 대응 (`max-form-attribute-size` 1MB 확장)
   - JWT 내 `aud` (Audience) 클레임 주입 규격 추가 및 `refresh_token` 조건부 발급 제어
   - 시뮬레이터 UI/UX 편의성 향상 (이메일 & 그랜트 타입 노출, 모던 툴바 적용)

