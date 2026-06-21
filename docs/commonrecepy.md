# 📝 CSR 차세대 IdP 플랫폼 기술 아키텍처 설계서 (V4 완결 통합본)

## 1. 문서 개요
본 문서는 CSR(Client-Side Rendering) 프론트엔드 환경 및 분산 마이크로서비스 환경에 최적화된 차세대 Identity Provider(IdP) 플랫폼의 기술 아키텍처를 정의한다. 본 플랫폼은 클라우드 네이티브 기반의 고성능, 고가용성 인증 및 인가 프레임워크를 지향하며, 포스트 양자 암호화(PQC) 및 생체인증(Passkey)을 기본 사양으로 수용한다.

## 2. 핵심 아키텍처 목표
- **OAuth 2.1 완전 수용**: 암시적 그랜트(Implicit Grant) 및 자원 소유자 비밀번호 그랜트(ROPC)를 전면 배제하고, Authorization Code + PKCE 구조를 필수 강제화한다.
- **Passkey-First Identity**: 기존의 패스워드 기반 시스템을 탈피하여 WebAuthn 표준 API 기반의 패스키 인증을 주 인증 수단으로 설정한다.
- **PQC-Ready Crypto Agility**: 하이브리드 키 교환 및 서명 알고리즘(ML-KEM, ML-DSA) 구조를 채택하여 향후 양자 컴퓨터 위협에 대응한다.
- **Zero Trust Architecture**: 모든 마이크로서비스 간 내부 통신은 gRPC와 상호 TLS(mTLS, TLS 1.3 Strict)를 기반으로 하여 지속적인 검증 체계를 유지한다.

## 3. 기술 스택 명세 (Technical Stack)
- **Runtime**: Java 25 (GraalVM Ahead-Of-Time 네이티브 이미지 컴파일 최적화)
- **Framework**: Quarkus 4.x (Reactive 프로그래밍 모델 및 Virtual Thread 가상 스레드 풀 활용)
- **Build System**: Gradle 8.x + Kotlin DSL
- **Primary DB**: PostgreSQL 17 (정형 데이터 관리, 커넥션 풀링 최적화, 감사 로그 파티셔닝)
- **Cache/Session**: Redis (분산 세션, 래이트 리밋 토큰 버킷, RTR 토큰 블랙리스트 관리)
- **RPC Framework**: gRPC (Protobuf 3 기반 내부 서비스 초고속 RPC 통신)
- **Containerization**: Docker / Kubernetes (K8s 아키텍처 배포 전환을 염두에 둔 인프라 추상화)

## 4. 논리 아키텍처 (Logical Architecture)
플랫폼은 외부 진입점 역할을 수행하는 API Gateway 레이어와 철저하게 격리된 내부 도메인 마이크로서비스 레이어로 이뤄진 분산 환경 구조를 준수한다.

```text
+-----------------------------------------------------------------------+
|                         API Gateway Layer                             |
|    [Rate Limiting]  ->  [TLS Termination]  ->  [JWT Validation]       |
+-----------------------------------------------------------------------+
       |                         |                         |
  (gRPC / mTLS)             (gRPC / mTLS)             (gRPC / mTLS)
       v                         v                         v
+-----------------------+ +-----------------------+ +-----------------------+
|   Identity Service    | |   Auth Core Service   | |   Security Service    |
|   사용자, 권한, RBAC   | |  OAuth2.1 / OIDC Core | |  Passkey, MFA, Risk   |
+-----------------------+ +-----------------------+ +-----------------------+
       |                         |                         |
+----------------------+----------------------+-------------------------+
       v                                               v
+-----------------------+                       +-----------------------+
|     Token Service     |                       |     Audit Service     |
|  JWKS, 발급, 로테이션 |                       |  분산 감사 로그 기록  |
+-----------------------+                       +-----------------------+
                                   |
                        +-----------------------+
                        |  Data & Cache Layer   |
                        |   PostgreSQL / Redis  |
                        +-----------------------+
```

## 5. 마이크로서비스 상세 설계

### 5.1 Gateway Service
- **역할**: 플랫폼의 단일 진입점(Single Entry Point)으로서 모든 외부 HTTP/HTTPS 요청을 수용하고 백엔드로 라우팅한다.
- **핵심 기능**:
  - **Rate Limiting**: IP 및 API Key 기반 분산 래이트 리밋 제어 (Redis 내 Token Bucket 알고리즘 적용).
  - **Edge JWT Validation**: 클라이언트가 제출한 Access Token의 서명 무결성 및 만료 여부를 1차 검증하여 무효한 요청의 내부망 진입을 전면 차단한다.
  - **CORS & Security Header**: CSR 웹 어플리케이션 보호를 위한 엄격한 CORS 정책 및 CSP(Content Security Policy) 헤더 상시 주입.

### 5.2 Identity Service
- **역할**: 사용자 정체성(Identity) 정보 및 엔터프라이즈 권한 체계를 중앙 집중 관리한다.
- **핵심 기능**:
  - **사용자 프로필 관리**: 패스워드 저장 시 Argon2id 알고리즘 기반 단방향 해싱 암호화 처리.
  - **RBAC/ABAC 매핑**: Role 및 속성 기반 권한 제어 정보 관리.
  - **Identity Federation**: 외부 소셜 IdP(Google, Apple 등)와의 연동 처리 및 계정 연동(Account Linking) 허브 역할 수행.

### 5.3 Auth Core Service
- **역할**: OAuth 2.1 및 OIDC 1.0 코어 사양을 구현하고 통합 SSO 웹 세션을 전담한다.
- **핵심 기능**:
  - **인가 코드 관리**: Authorization Code 발급 및 PKCE code_challenge / code_verifier 유효성 검증 알고리즘 구동.
  - **SSO 세션 토폴로지**: 중앙 집중식 웹 SSO 세션 관리 및 브라우저 세션 생명주기 동기화 처리.

### 5.4 Security Service
- **역할**: 고도화된 인증 요소(Passkey, MFA) 및 실시간 위험 분석 엔진을 구동한다.
- **핵심 기능**:
  - **Passkey Engine**: WebAuthn Attestation(등록) 및 Assertion(인증) 프로세스 해석 파서 탑재.
  - **Multi-Factor Auth**: TOTP(RFC 6238), Email/SMS OTP 인프라 연동 및 복구용 백업 코드 단방향 암호화 관리.
  - **Adaptive Risk Engine**: 접속 IP 대역, 지리적 위치(Geo-IP), 디바이스 핑거프린트 분석을 통한 Step-Up Authentication 동적 트리거.

### 5.5 Token Service
- **역할**: 암호학적 토큰(JWT)의 발급, 서명, 로테이션 및 무효화를 전담한다.
- **핵심 기능**:
  - **비대칭 키 서명**: 고성능 비대칭 암호키 쌍 기반 디지털 서명 가동.
  - **JWKS 제공**: `/.well-known/jwks.json` 엔드포인트 노출 및 주기적인 비대칭 키 자동 로테이션(Secret Rotation) 처리.
  - **RTR (Refresh Token Rotation)**: Refresh Token 재사용 감지 시 해당 계정 토큰을 전체 무효화하는 블랙리스트 캐싱 제어.

### 5.6 Audit Service
- **역할**: 플랫폼 내부에서 발생하는 모든 보안 이벤트와 API 호출 로그를 불변의 형태로 유실 없이 수집한다.
- **핵심 기능**:
  - **비동기 이벤트 수집**: Reactive Stream 데이터 처리를 통한 고속 로그 수집 파이프라인 가동.
  - **로그 불변성(Immutability)**: 개인정보 접근, 인증 실패, 권한 변동 이벤트에 대한 데이터베이스 감사 로그 파티셔닝 분리 저장.

## 6. 관계형 데이터 모델 구조 (DDL 명세)
PostgreSQL 17 규격에 최적화된 핵심 데이터 모델 스키마 DDL 구조는 다음과 같다.

```sql
CREATE TABLE users (
    user_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    email VARCHAR(255) UNIQUE NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    status VARCHAR(50) NOT NULL DEFAULT 'ACTIVE',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE oauth_clients (
    client_id VARCHAR(100) PRIMARY KEY,
    client_secret_hash VARCHAR(255) NOT NULL,
    client_name VARCHAR(150) NOT NULL,
    redirect_uris TEXT[] NOT NULL,
    allowed_scopes TEXT[] NOT NULL,
    token_settings JSONB NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE passkeys (
    credential_id BYTEA PRIMARY KEY,
    user_id UUID NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
    public_key BYTEA NOT NULL,
    sign_count BIGINT NOT NULL DEFAULT 0,
    device_type VARCHAR(100),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE audit_logs (
    log_id BIGSERIAL,
    event_type VARCHAR(100) NOT NULL,
    actor_id VARCHAR(255),
    ip_address VARCHAR(45) NOT NULL,
    user_agent TEXT,
    payload JSONB,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP NOT NULL,
    PRIMARY KEY (log_id, created_at)
) PARTITION BY RANGE (created_at);
```

## 7. OAuth 2.1 인증 메커니즘 설계
OAuth 2.1 스펙에 의거하여, 브라우저 환경(CSR)에서 구동되는 프론트엔드 어플리케이션의 인가 코드 그랜트(Authorization Code Grant)는 반드시 PKCE(Proof Key for Code Exchange)를 필수로 수반한다.

```text
[CSR Browser App]             [Gateway / Auth Core]           [Redis Cache Cluster]
       |                               |                                |
       | 1. /authorize 요청             |                                |
       |------------------------------>|                                |
       |    (code_challenge, S256)     |                                |
       |                               | 2. 세션 검증 & Auth Code 생성   |
       |                               |--------------------------------|
       |                               | 3. Code 및 Challenge 매핑 저장  |
       |                               |------------------------------->|
       | 4. Authorization Code 반환     |                                | (TTL = 1분)
       |<------------------------------|                                |
       |                               |                                |
       | 5. /token 교환 요청            |                                |
       |------------------------------>|                                |
       |    (code_verifier, Auth Code) | 6. 기존 매핑 데이터 조회        |
       |                               |------------------------------->|
       |                               |<-------------------------------|
       |                               |    (가져온 code_challenge 값)   |
       |                               |                                |
       |                               | 7. SHA-256(verifier)           |
       |                               |    == challenge 일치 검증      |
       |                               |--------------------------------|
       | 8. JWT Access/Refresh 발급    |                                |
       |<------------------------------|                                |
```

1. **클라이언트 요청**: CSR 브라우저 앱은 암호학적으로 생성한 평문 `code_verifier`를 준비하고, 이를 SHA-256 알고리즘으로 인코딩한 `code_challenge` 값을 생성하여 `/authorize` 엔드포인트로 인가 요청을 전송한다.
2. **인가 코드 생성 및 캐싱**: 사용자의 주 인증 처리가 완료되면 Auth Core 서비스는 고유한 인가 코드(Authorization Code)를 생성한 뒤, 내부 Redis 메모리 클러스터에 클라이언트가 보냈던 `code_challenge` 구조와 매핑하여 1분 미만의 짧은 TTL 사양으로 임시 저장한다.
3. **토큰 교환 및 유효성 검증**: 브라우저는 발급받은 인가 코드와 해싱하기 전의 평문 원본 값인 `code_verifier`를 바디에 담아 API Gateway를 거쳐 `/token` 엔드포인트로 최종 토큰 교환 요청을 보낸다.
4. **검증식 연산**: Auth Core 서비스는 전달받은 평문 `code_verifier`를 다시 실시간 해싱하여 `SHA-256(code_verifier) == code_challenge` 공식이 정확하게 성립하는지 대조 확인한 후 최종 구조적 JWT 토큰 세트를 교부한다.

## 8. OIDC (OpenID Connect) 핵심 엔드포인트 명세
글로벌 에코시스템과의 완전한 상호 호환성(Interoperability) 보장을 위해 외부로 노출하는 3대 표준 API 사양은 다음과 같다.
- `/.well-known/openid-configuration`: IdP 플랫폼의 메타데이터 공급 엔드포인트로서, 지원 사양 및 엔드포인트 경로 URI 목록을 표준 JSON 객체 포맷으로 출력한다.
- `/userinfo`: 유효성이 검증된 OIDC Access Token을 제시했을 때 동작하며, 사용자의 기본 식별자(sub), 이메일 주소 등을 JSON 구조로 반환한다.
- `/jwks`: Token Service가 비대칭 키 서명 아키텍처에 사용하는 현재 활성화 상태의 공개키 인프라를 JWK(JSON Web Key) 배열 형식으로 상시 공개한다.

## 9. Single Sign-On (SSO) 세션 토폴로지
- **중앙 세션 관리**: Auth Core 서비스는 사용자가 최초 인증 성공 시 도메인 전반에 유효 범위를 가지는 암호화 기반 중앙 세션 쿠키(`__Host-IdP-Session`)를 생성 브라우저에 주입하며, 해당 스냅샷을 Redis 클러스터 상에 동기화 유지한다.
- **연동 앱 SSO 연계 구조**: 타 서브도메인 어플리케이션에서 인가 요청이 재차 진입할 경우, API Gateway는 해당 쿠키의 존재 유무 및 Redis 내 실시간 활성화 상태 점검을 수행하여 추가 인증 없이 통합 인가 코드를 동적 발행한다.

## 10. Passkey (WebAuthn) 프로토콜 상세

### 10.1 등록(Registration) 흐름
1. **Challenge 생성**: Security Service는 암호학적으로 안전한 난수 기반 challenge 바이트 배열이 결합된 생성 옵션을 빌드하여 프론트엔드로 리턴한다.
2. **로컬 인증장치 구동**: CSR 브라우저 앱은 브라우저의 원시 런타임 API인 `navigator.credentials.create()`를 호출하여 사용자의 생체 인식을 확인하고 디바이스 내부 전용 비대칭 키 쌍을 신규 생성한다.
3. **공개키 검증 및 저장**: 결과물인 공개키 조합(Attestation Object)이 업로드되면 백엔드 Security Service는 challenge 복제 무결성을 검증한 후 passkeys 테이블에 바이너리 형태로 기록한다.

### 10.2 인증(Assertion) 흐름
1. **Challenge 요청**: 사용자가 로그인을 시도하면 시스템은 고유 등록 패스키 목록 정보와 새로운 난수 challenge 값이 포함된 요청 옵션을 브라우저에 반환한다.
2. **디바이스 서명 생성**: 브라우저는 내장 API인 `navigator.credentials.get()`을 실행하여 기기 내부에 보관 중이던 전용 개인키로 디지털 서명된 Assertion Object를 생성한다.
3. **서명 유효성 대조 검증**: 백엔드 Security Service는 전달받은 서명을 기존 저장된 공개키 데이터와 대조 검증한 후, 인증이 통과되면 통합 세션을 승인 처리한다.

## 11. Multi-Factor Authentication (MFA) 프레임워크
- **TOTP (Time-Based One-Time Password)**: RFC 6238 스펙 규격을 완전히 준수하며, 높은 보안성을 확보하기 위해 내부 기본 해시 엔진으로 HMAC-SHA256 또는 HMAC-SHA512 모듈을 구동한다. 타임 윈도우 오차 범위는 앞뒤로 최대 1주기(30초)까지 유연하게 인정한다.
- **Email OTP**: 인증 메일 발급 요청 접수 시 6자리의 보안 난수를 무작위 생성하며, Redis 메모리 내부에 3분의 만료 기한과 최대 3회의 입력 실패 임계치 제한(Throttling)을 두어 무차별 대입 공격을 차단한다.
- **Backup Code**: 최초 MFA 설정 시 암호학적으로 유일성이 보장된 8자리의 영숫자 조합 코드 10개를 난수 생성하여 배포하며, 사용 완료된 코드는 DB상에서 복구 불가능하도록 단방향 해싱 후 즉시 소멸(플래그 변환) 처리한다.

## 12. 단계별 보안 등급 (Step-Up Authentication)
플랫폼은 비즈니스가 요청하는 리소스의 위험 등급 및 중요도 컴플라이언스 기준에 따라 인증 신뢰 등급(Level of Assurance, LoA)을 동적으로 고도화하여 평가한다.

| 등급 (LoA) | 명칭 | 대상 작업 범위 | 요구되는 인증 조건 |
|---|---|---|---|
| LOA1 | Basic | 단순 개인 대시보드 조회 및 일반 메뉴 탐색 | Passkey 단일 인증 완료 상태 또는 기존 유효 웹 SSO 중앙 세션 보유 |
| LOA2 | Medium | 개인 프로필 메타데이터 수정, 서비스 일반 설정 변경 | LOA1 상태 조건 만족 + 현재 브라우저 활성 세션에 대한 유효 기간 재확인 및 연장 프로세스 |
| LOA3 | High | 대형 결제, 권한 대폭 변경, 중요 API Key 발급 및 암호 키 로테이션 | 직전 타임라인에 발급된 모바일 TOTP 번호 추가 입력 또는 하드웨어 토큰 생체 인증 재입증 필수 강제화 |

## 13. 컨텍스트 기반 위험 분석 엔진 (Risk-Based Authentication)
Security Service 내부에 상시 상주하는 위험도 분석 엔진(Risk Engine)은 사용자가 인증 토큰 발급을 시도할 때마다 접속 컨텍스트 파라미터를 복합 연산하여 실시간 위험 점수(Risk Score: 0 ~ 100)를 수치산출한다.
- **IP / Geo Location 분석**: 가상 사설망(VPN) 블랙리스트 오남용 접속 여부를 확인하며, 특히 불가능한 이동 속도 알고리즘(Impossible Travel - 예: 10분 전 대한민국 서울 IP로 접속한 세션이 물리적으로 이동이 불가능한 미국 뉴욕 IP 대역에서 로그인 요청을 시도함) 감지 시 위험 점수를 즉시 최대치로 가중 배점한다.
- **Device Fingerprinting**: 브라우저 유저 에이전트(User-Agent) 문자열 대조, HTML5 Canvas 핑거프린트 하드웨어 렌더링 무결성 스냅샷 점수, 디바이스 시스템 언어 설정의 급격한 변동 사항을 복합 비교 대조한다.
- **이상 징후 대응 스코어링 로직**:
  - **Score < 30 (Normal)**: 신뢰할 수 있는 일반 상태로 규정하며 추가 MFA 요구 없이 다이렉트 통과 처리한다.
  - **30 <= Score < 70 (Suspicious)**: 의심스러운 컨텍스트 징후로 판단하며 사용자가 LOA1 세션을 보유했더라도 강제적으로 상위 등급의 Step-Up MFA를 완수해야만 토큰을 발급하도록 제어한다.
  - **Score >= 70 (Critical)**: 완전한 위협 세션 침투로 간주하며, 인증 프로세스를 즉각 차단(Drop)하고 Audit Service를 통해 보안 관제 감사팀에 실시간 경보 메시지를 즉시 전파한다.

## 14. JWT 설계 및 무효화 전략 (Token Strategy)
- **Access Token 사양**: 분산 환경 내부의 데이터 전송 오버헤드를 낮추기 위해 JWT 페이로드는 최소 필수 데이터로 간소화 구성하며, 유효 기간은 15분으로 엄격히 제한한다. 서명 알고리즘은 성능과 보안의 밸런스를 고려해 RS256 혹은 EdDSA 구조를 유지한다.
- **Refresh Token 사양**: 최대 30일의 롱라이프 수명을 가지며, 데이터베이스에 매번 동기 조회를 유발하지 않는 고성능 암호화 스트링 형태로 발급 설계한다.
- **RTR (Refresh Token Rotation) 구조**: CSR 프론트엔드가 토큰 갱신을 위해 기존 Refresh Token을 제출할 때마다, 사용한 기존 Refresh Token을 일회성으로 즉시 폐기(Redis 블랙리스트 즉시 등록) 처리하고 완벽하게 새로 정렬된 신규 Refresh Token 세트를 동시 재교부한다.
- **토큰 탈취 보호 아키텍처**: 이미 사용되어 만료 및 폐기 처리된 과거 레코드의 Refresh Token이 다시 동일 엔드포인트에 인입되는 비정상 동작이 실시간 감지되면, 시스템은 이를 심각한 토큰 탈취 상태(Replay Attack)로 즉시 규정하고 해당 계정 컨텍스트 하위의 모든 활성 토큰 세트와 SSO 세션 스냅샷을 분산 클러스터 전반에서 강제 일괄 무효화(Revocation) 처리한다.

## 15. 포스트 양자 암호화 (PQC) 대응 아키텍처
양자 컴퓨터 고도화 단계에서 우려되는 공격 방식인 'Harvest Now, Decrypt Later(지금 암호화 트래픽 데이터를 통째로 가로채 수집해 두고, 향후 고성능 양자 컴퓨터가 상용화되면 사후에 해독해 내는 위협)' 공격을 원천 무력화하기 위한 하이브리드 보호 아키텍처를 전격 수립한다.
- **ML-KEM (Kyber) 도입**: 외부 진입 게이트웨이 및 서비스 간 네트워크 라우팅 레이어 종료점 통신 과정에서 전통적인 비대칭 키 교환 체계인 ECDHE(타원곡선 디피-헬먼) 방식과 NIST 표준 양자 내성 공개키 암호 사양인 ML-KEM-768 모델을 유기적으로 조합 적용한 하이브리드 키 교환 방식을 순차 결합 적용한다.
- **ML-DSA (Dilithium) 디지털 서명**: Token Service 하부 서명 발급 아키텍처 레이어에 차세대 양자 내성 디지털 서명 규격인 ML-DSA-65 알고리즘 패키지를 플러그인 형태로 언제든 수용 및 탈부착할 수 있는 추상화 인터페이스 아키텍처(Crypto Agility Core)를 내장한다. 이를 통해 기존 전통 레거시 인증 검증 헤더 서명 구조 위에 양자 내성 디지털 서명을 중첩 설계 레이어로 결합하는 차세대 이중 서명 토큰 검증 메커니즘 인프라를 지원한다.

## 16. gRPC 인터페이스 명세 (Protobuf3 규격)
컴포넌트 간 트래픽 전송 효율 최적화 및 제로 트러스트 고속 RPC 통신을 처리하기 위해 수립한 protobuf3 환경 정의 규격서 사양은 다음과 같다.

```protobuf
syntax = "proto3";

package idp.architecture.v1;

option java_multiple_files = true;
option java_package = "com.csr.idp.protobuf.v1";

service SecurityInternalService {
  rpc EvaluateRiskScore (RiskEvaluationRequest) returns (RiskEvaluationResponse);
  rpc VerifyPasskeyAssertion (PasskeyVerificationRequest) returns (PasskeyVerificationResponse);
}

service TokenInternalService {
  rpc IssueInternalTokens (TokenIssuanceRequest) returns (TokenIssuanceResponse);
  rpc InvalidateUserSessions (SessionInvalidateRequest) returns (SessionInvalidateResponse);
}

message RiskEvaluationRequest {
  string user_id = 1;
  string ip_address = 2;
  string user_agent = 3;
  string device_fingerprint = 4;
}

message RiskEvaluationResponse {
  int32 risk_score = 1;
  string recommended_loa_level = 2;
  bool is_blocked = 3;
}

message PasskeyVerificationRequest {
  string user_id = 1;
  bytes challenge = 2;
  bytes credential_id = 3;
  bytes client_data_json = 4;
  bytes authenticator_data = 5;
  bytes signature = 6;
}

message PasskeyVerificationResponse {
  bool is_valid = 1;
  int64 updated_sign_count = 2;
}

message TokenIssuanceRequest {
  string user_id = 1;
  string client_id = 2;
  repeated string scopes = 3;
}

message TokenIssuanceResponse {
  string access_token = 1;
  string refresh_token = 2;
  int64 expires_in = 3;
}

message SessionInvalidateRequest {
  string user_id = 1;
  string reason_code = 2;
}

message SessionInvalidateResponse {
  bool success = 1;
  int32 revoked_token_count = 2;
}
```

## 17. Docker Compose 로컬 통합 인프라 구성 코드
개발 환경 로컬 검증 및 향후 Kubernetes 오케스트레이션 매니페스트 배포 구조로의 100% 원활한 유기적 이식을 보장하기 위해 선언한 `docker-compose.yml` 원스톱 멀티 서비스 네트워크 인프라 스크립트 명세이다.

```yaml
version: '3.8'

networks:
  idp-internal-mesh:
    name: idp-internal-mesh
    driver: bridge

volumes:
  postgres_data:
  redis_data:

services:
  idp-postgres:
    image: postgres:17-alpine
    container_name: idp-postgres
    networks:
      - idp-internal-mesh
    environment:
      POSTGRES_DB: csr_idp_core
      POSTGRES_USER: idp_admin
      POSTGRES_PASSWORD: SecretSecurePassword123!
    volumes:
      - postgres_data:/var/lib/postgresql/data
    ports:
      - "5432:5432"
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U idp_admin -d csr_idp_core"]
      interval: 5s
      timeout: 5s
      retries: 5

  idp-redis:
    image: redis:7.2-alpine
    container_name: idp-redis
    networks:
      - idp-internal-mesh
    command: redis-server --appendonly yes --requirepass RedisSecretAuthKey99!
    volumes:
      - redis_data:/data
    ports:
      - "6379:6379"
    healthcheck:
      test: ["CMD", "redis-cli", "-a", "RedisSecretAuthKey99!", "ping"]
      interval: 5s
      timeout: 5s
      retries: 5

  idp-gateway:
    image: csr-idp/gateway-service:latest
    container_name: idp-gateway
    networks:
      - idp-internal-mesh
    ports:
      - "443:8443"
    environment:
      - QUARKUS_PROFILE=prod
      - AUTH_CORE_SERVICE_URL=grpc://idp-auth-core:9001
      - SECURITY_SERVICE_URL=grpc://idp-security:9002
    depends_on:
      idp-postgres:
        condition: service_healthy
      idp-redis:
        condition: service_healthy

  idp-auth-core:
    image: csr-idp/auth-core-service:latest
    container_name: idp-auth-core
    networks:
      - idp-internal-mesh
    environment:
      - DATABASE_URL=jdbc:postgresql://idp-postgres:5432/csr_idp_core
      - REDIS_HOST=idp-redis
      - REDIS_PORT=6379
      - TOKEN_SERVICE_URL=grpc://idp-token:9003
    depends_on:
      idp-postgres:
        condition: service_healthy
      idp-redis:
        condition: service_healthy

  idp-token:
    image: csr-idp/token-service:latest
    container_name: idp-token
    networks:
      - idp-internal-mesh
    environment:
      - VAULT_ADDR=http://idp-vault:8200
      - PQC_ENABLED=true
      - PQC_HYBRID_ALGORITHM=ML-DSA-65

  idp-security:
    image: csr-idp/security-service:latest
    container_name: idp-security
    networks:
      - idp-internal-mesh
    environment:
      - REDIS_HOST=idp-redis
      - DATABASE_URL=jdbc:postgresql://idp-postgres:5432/csr_idp_core
    depends_on:
      idp-redis:
        condition: service_healthy
```

## 18. 풀스택 관측 가능성 (Monitoring & Observability)
- **OpenTelemetry 표준 통합 준수**: 분산 구조의 마이크로서비스 인프라 전반에 OpenTelemetry SDK 에이전트를 완전 기본 결합 빌드한다. 사용자가 API 진입 시 발급받는 고유 트레이스 컨텍스트 식별 코드(Trace Context ID)를 내부 gRPC 메타데이터 영역에 실시간 연계 전파 보장함으로써, 인가 및 토큰 생성을 유발하는 연속적 동기 흐름 아키텍처의 트래픽 병목 지점 및 유실 에러 라인을 시각적으로 추적한다.
- **Prometheus 메트릭 가시화**: 분산 서버군 내부의 기본적인 물리 리소스 사용률(CPU, Memory 사양), JVM 가상 스레드 풀 수치, gRPC 에러율을 주기적으로 스크래핑 파이프라인으로 흡수 수집한다.
- **Grafana 대시보드**: 수집 처리된 메트릭 데이터를 실시간 가시화 웹 대시보드 차트로 구성하여, 초당 토큰 처리량(TPS), 인가 스펙 오류 빈도, 인프라스트럭처 장애 유발 유무를 한눈에 식별 제어할 수 있는 관제 편의성을 보장한다.

## 19. 심층 보안 아키텍처 대책
- **Argon2id 파라미터 최적화**: 패스워드 없는 환경(Passwordless)의 과도기 단계에서 상존하는 레거시 패스워드 기반 저장 데이터 모델의 무력화 시도를 차단하기 위해, OWASP 컴플라이언스 표본 기준에 부합하도록 메모리 하드닝 파라미터를 최소 `m=65536` (64MB 메모리 점유), `t=3` (3회 반복 연산), `p=4` (4개 병렬 가상 스레드 프로세싱) 수준으로 튜닝 정의하여 기본 장착 적용한다.
- **비밀 데이터 로테이션 전략**: 데이터베이스 원시 접속 패스워드 정보 및 내부 암호화 서명 복호화용 마스터 비밀키 정보는 인프라 내부에 하드코딩하지 않고 HashiCorp Vault 자격 증명 솔루션 시스템과 상시 직접 실시간 유기 동기화 처리한다. 어떠한 인적 수동 개입 구조 없이도 90일 주기로 내부 크론 스케줄러가 알아서 키를 완전 재생성 및 자동 변경 적용하는 무중단 비밀 데이터 로테이션 체계를 구현한다.
- **TLS Strict-Mode 강제 규격**: 외부 인터넷망 진입은 물론이고 격리된 내부 사설 가상 네트워크 메시 레이어 내부에서 이뤄지는 컴포넌트 간 모든 gRPC RPC 네트워크 통신 트래픽 세부 영역에 이르기까지 TLS 1.3 통신 암호 규격을 Strict 모드로 강제 지정 구동하여 인공 패킷 가로채기나 중간자 공격(MITM)을 전면 차단한다.

## 20. 장애 복구 및 시스템 레실리언스 (Resilience)
- **Retry & Circuit Breaker 결합 패턴**: MicroProfile Fault Tolerance 보안 가이드 기술 명세를 응용 적용한다. Audit Service 등 부차적 성격의 통계 로깅 서비스 컴포넌트가 순간적 트래픽 폭증으로 인해 시스템 타임아웃 장애를 일으킬 경우, 전체 사용자 로그인 인가 흐름이 동반 중단되는 연쇄 장애 전파 현상을 막기 위해 서킷 브레이커(Circuit Breaker) 차단막 시스템을 능동 배치한다.
- **Graceful Shutdown 트랜잭션 유예**: 클라우드 인프라의 지속적인 상시 지속 배포 환경이나 예기치 못한 컨테이너 인프라 종료 명령(SIGTERM) 신호를 백엔드 엔진이 가상 수신할 경우, 연산 중이던 실시간 대형 토큰 암호화 해싱 연산 구조 및 데이터베이스 디스크 감사 로그 플러시 트랜잭션의 중도 단절 및 파손을 막기 위해 최대 30초간 프로세스 실제 물리 종료 액션을 안전하게 유예 연장 보존 처리하는 우아한 종료 아키텍처 모델을 기본 탑재한다.

## 21. 인프라 확장 및 차세대 마이크레이션 전략
- **SCIM 2.0 표준 내장**: 엔터프라이즈 기업 고객사의 인사 정보(HR) 데이터베이스 시스템과의 상시 유기적인 대규모 임직원 조직도 정보 동기화 및 신규 사용자 계정 자동 프로비저닝 처리를 보장하기 위해, 업계 표준 REST API 스펙 사양인 SCIM 2.0(System for Cross-domain Identity Management) 엔진 규격을 코어에 기본 탑재 지원한다.
- **Dynamic Client Registration (DCR) 확장**: 사전 인가 권한을 완전 획득한 신뢰 등급의 외부 협력사 SaaS 플랫폼 인프라 또는 자사 내부의 신규 비즈니스 서비스 테넌트 시스템이 안전하게 정의된 규격 API 호출 한 번만으로 자신들만의 전용 인증 클라이언트를 실시간 즉각 셀프 등록 가동할 수 있도록 RFC 7591 스펙을 코어 엔진에 확장 구현한다.
- **Kubernetes 오케스트레이션 완전 이식**: 현재 가볍게 정의해 둔 로컬 검증용 `docker-compose.yml` 구조 환경 정의 사양의 각 인프라 컴포넌트 파일 규격 레이아웃은 차후 클라우드 고가용성 메인 프로덕션 환경 마이그레이션 적용 시, 실제 운영 환경용 Kubernetes Deployment 및 대용량 StatefulSet, Service, Ingress 선언형 매니페스트 컴포넌트 구조로 100% 아무런 환경 격차 오버헤드 없이 온전히 이식 치환될 수 있도록 완벽한 클라우드 네이티브 아키텍처 추상화를 준수 설계한다.

## 22. 결론
본 기술 아키텍처 설계 사양이 규정하는 세부 아키텍처 인프라 라인업을 완전하게 구현함으로써, 비즈니스는 글로벌 탑티어 수준의 독립형 Auth0 신원 인프라 서비스 체계에 완벽하게 준하는 최상위 등급의 뛰어난 유연성과 무중단 선진 보안 에코시스템 기반을 고스란히 독점 소장하게 된다. 더 나아가, 다가오는 포스트 양자 컴퓨팅 암호 해독 보안 위협 영역까지 선제적으로 완벽하게 제어 가능한 독보적인 차세대 엔터프라이즈 Identity 통합 시스템의 초석을 확립한다.
