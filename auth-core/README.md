# Auth Core Service (SVC-003)

Auth Core 서비스는 CSR 차세대 IdP 플랫폼의 핵심 인증 및 인가 엔진입니다. OAuth 2.1 표준을 완전 준수하며, OIDC 1.0 사양 연동 및 Redis 기반의 분산 SSO 세션 관리를 수행합니다.

## 📋 핵심 기능

1. **OAuth 2.1 Authorization Code 흐름 (PKCE 필수)**
   - `/authorize` 요청 시 PKCE `code_challenge` 등록 및 사용자 로그인 유도
   - 로그인 성공 시 단기 만료(60초) Authorization Code 발급 및 Redis 적재
   - `/token` 요청 시 `code_verifier`를 해시 검증하여 위변조 감지 및 토큰 교환 처리
2. **Client Credentials Grant**
   - 시스템 간 연동 및 배치 서비스 처리를 위한 클라이언트 인증(Client Secret 해시 대조) 지원
3. **OIDC (OpenID Connect) 메타데이터 & UserInfo**
   - `/.well-known/openid-configuration` 사양 지원
   - Access Token 내의 JWT Payload 분석을 통한 `/userinfo` 응답
4. **Redis 기반 SSO 세션 관리**
   - 최초 로그인 시 중앙 SSO 세션(`__Host-IdP-Session` HTTP-Only Secure 쿠키)을 발행하고 Redis 세션 클러스터링 동기화
5. **Internal gRPC 통신**
   - 토큰의 실제 암호학적 서명 및 발행 처리를 위해 `Token Service`의 gRPC 인터페이스(`TokenInternalService`) 연동
6. **동기 블로킹 호출 최적화**
   - JAX-RS 엔드포인트에 `@Blocking` 어노테이션을 적용하여 gRPC stub 호출 시 이벤트 루프 스레드 블로킹 예외 차단

---

## 🛠 기술 스택

- **Runtime**: Java 24
- **Framework**: Quarkus 3.25.0
- **Database**: PostgreSQL 17 (JPA / Hibernate ORM with Panache)
- **Cache / Store**: Redis 7.2 (Quarkus Redis Client)
- **Communication**: gRPC / HTTP REST

---

## 🚦 REST API 명세

### 1. Authorization Endpoint (`GET /authorize`)
사용자 인증 및 인가 코드 발급을 요청하는 최외곽 진입점입니다.
- **파라미터 (Query)**:
  - `client_id` (필수)
  - `redirect_uri` (필수)
  - `scope` (필수)
  - `state` (권장)
  - `code_challenge` (OAuth 2.1 필수)
  - `code_challenge_method` (`S256` 필수)

### 2. Token Endpoint (`POST /token`)
발급된 인가 코드 또는 Client Credentials를 통해 실제 토큰 세트를 교환받는 백엔드 전용 엔드포인트입니다.
- **Content-Type**: `application/x-www-form-urlencoded`
- **파라미터 (Form)**:
  - `grant_type` (필수, `authorization_code` 또는 `client_credentials`)
  - `client_id` (필수)
  - `code` (`authorization_code` 시 필수)
  - `redirect_uri` (`authorization_code` 시 필수)
  - `code_verifier` (OAuth 2.1 필수, PKCE 검증용 평문 값)
  - `client_secret` (`client_credentials` 시 필수)

### 3. OpenID Provider Configuration (`GET /.well-known/openid-configuration`)
IdP의 글로벌 규격 지원 메타데이터를 표준 JSON 형식으로 외부에 공개합니다.

### 4. UserInfo Endpoint (`GET /userinfo`)
Bearer JWT 형태로 헤더에 첨부된 Access Token의 서명 주체(`sub`)를 파싱하여, 해당 사용자의 프로필 마스터 데이터 조회를 제공합니다.
- **헤더 (Header)**:
  - `Authorization: Bearer <Access-Token>`

---

## ⚙️ 설정 정보 (`application.yaml`)

```yaml
quarkus:
  http:
    port: 8082
    limits:
      max-form-attribute-size: 1048576 # 긴 JWT/어설션 폼 데이터 업로드를 허용하기 위해 1MB로 확장
  grpc:
    server:
      port: 9002
```

---

## 🚀 빌드 및 실행 방법

### 1. 전체 시스템 실행 (Docker Compose)
`auth-core` 서비스는 PostgreSQL, Redis, Token Service(gRPC) 등의 인프라 및 마이크로서비스 의존성을 가집니다. 최상위 디렉토리의 `docker-compose.yml`을 사용하여 전체 환경을 한 번에 실행하는 것을 권장합니다.

```bash
# 최상위 프로젝트 디렉토리에서 실행
docker compose up -d
```

### 2. 로컬 개발 모드 단독 실행
코드 변경사항을 실시간으로 확인하며 개발할 때는 Quarkus Dev Mode를 사용합니다. (단, 로컬 PostgreSQL 및 Redis가 실행 중이어야 합니다.)

```bash
# 로컬 개발 모드로 auth-core 기동
./gradlew :auth-core:quarkusDev
```

### 3. 프로덕션 빌드
테스트를 제외하고 JAR/네이티브 배포판을 빌드하려면 다음 명령을 실행합니다.

```bash
./gradlew :auth-core:build -x test
```
