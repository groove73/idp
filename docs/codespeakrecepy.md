# 📋 CSR 차세대 IdP 플랫폼 구축 개발 계획서 (codespeak 스타일 완결 통합본)

## 1. 프로젝트 목적 및 scope
본 개발 계획서는 CSR(Client-Side Rendering) 환경에 최적화되고 포스트 양자 암호화(PQC) 및 Passkey-First 아키텍처를 지원하는 차세대 Identity Provider(IdP) 플랫폼의 마일스톤 및 구현 사양을 정의한다. 본 플랫폼은 유기적으로 연결된 6대 마이크로서비스로 구성되며, 완전한 제로 트러스트(Zero Trust) 보안 통신 체계를 지향한다.

## 2. 컴포넌트별 개발 스펙 매트릭스

| 서비스 ID | 서비스명 | 핵심 개발 스펙 요약 | 구현 타겟 아웃풋 |
|---|---|---|---|
| SVC-001 | Gateway Service | Redis 내 Token Bucket 알고리즘 기반 분산 Rate Limiting, 최외곽 Edge JWT 무결성 검증 파이프라인 빌드. | 엄격한 CSP/CORS 보안 헤더 주입 모듈 및 TLS Termination 엔드포인트 수립. |
| SVC-002 | Identity Service | Argon2id 단방향 암호화 해싱을 적용한 고안전성 사용자 마스터 및 RBAC/ABAC 권한 제어 코어 빌드. | 외부 소셜 IdP(Google/Apple OIDC) 연동 규격 및 계정 통합 연동 허브(Account Linking) 구축. |
| SVC-003 | Auth Core Service | OAuth 2.1 스펙을 충족하는 Authorization Code + PKCE(S256) 검증 처리 및 OIDC 1.0 사양 연동. | 중앙 세션 쿠키(`__Host-IdP-Session`) 발행 제어 및 Redis 동기화식 실시간 웹 SSO 토폴로지 구현. |
| SVC-004 | Security Service | WebAuthn 표준 규격 사양에 따른 Passkey 등록(Attestation) 및 인증(Assertion) 파서 가동. | 모바일 TOTP(RFC 6238), 이메일 OTP, 단방향 해싱 백업 코드를 조합한 실시간 Adaptive 리스크 분석 분석 엔진 적용. |
| SVC-005 | Token Service | 비대칭 암호키 인프라를 활용한 JWT 서명 모듈 및 무중단 서명 키 로테이션(JWKS 엔드포인트) 구현. | RTR(Refresh Token Rotation) 메커니즘 빌드 및 토큰 Replay Attack 실시간 상시 방어 탐지 감지 체계 수립. |
| SVC-006 | Audit Service | Reactive Stream 데이터 처리를 통한 비동기 고속 이벤트 감사 로그 영속화 파이프라인 수립. | 개인정보 접근 및 권한 변동, 인증 실패 이벤트를 분리 관리하는 PostgreSQL 감사 로그 불변성 저장 스키마 구축. |

## 3. 데이터베이스 테이블 인프라 구현 (PostgreSQL 17 DDL)
각 컴포넌트 개발 단계에서 가장 먼저 프로비저닝되어야 하는 마스터 및 파티셔닝 구조 스크립트 규격이다.

```sql
-- [Step 1] 사용자 정체성 통합 관리를 위한 마스터 스케줄러 테이블
CREATE TABLE users (
    user_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    email VARCHAR(255) UNIQUE NOT NULL,
    password_hash VARCHAR(255) NOT NULL, -- Argon2id 튜닝 매개변수 기반 해시값 적재
    status VARCHAR(50) NOT NULL DEFAULT 'ACTIVE',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- [Step 2] OAuth 2.1 호환 클라이언트 메타 인프라 스토어 테이블
CREATE TABLE oauth_clients (
    client_id VARCHAR(100) PRIMARY KEY,
    client_secret_hash VARCHAR(255) NOT NULL,
    client_name VARCHAR(150) NOT NULL,
    redirect_uris TEXT[] NOT NULL,
    allowed_scopes TEXT[] NOT NULL,
    token_settings JSONB NOT NULL, -- Access/Refresh Token TTL 범위 매핑 데이터
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- [Step 3] FIDO2 / WebAuthn 표준 기반 생체인증 크레덴셜 영속 테이블
CREATE TABLE passkeys (
    credential_id BYTEA PRIMARY KEY,
    user_id UUID NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
    public_key BYTEA NOT NULL,
    sign_count BIGINT NOT NULL DEFAULT 0,
    device_type VARCHAR(100),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- [Step 4] 대용량 트래픽 적재 및 감사 추적을 위한 범위 기반 파티셔닝 로그 테이블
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

## 4. 제로 트러스트 분산 서비스 간 통신 인터페이스 (gRPC Protobuf3 규격)
내부 마이크로서비스 간 mTLS 기반 고속 동기 인터셉트 통신에 상시 점유되는 프로토콜 정의 인터페이스 코드 사양이다.

```protobuf
syntax = "proto3";

package idp.architecture.v1;

option java_multiple_files = true;
option java_package = "com.csr.idp.protobuf.v1";

// 컨텍스트 기반 위험 점수 산출 및 생체인증 무결성 대조 검증 인터페이스
service SecurityInternalService {
  rpc EvaluateRiskScore (RiskEvaluationRequest) returns (RiskEvaluationResponse);
  rpc VerifyPasskeyAssertion (PasskeyVerificationRequest) returns (PasskeyVerificationResponse);
}

// 연쇄적인 토큰 라이프사이클 및 RTR, 강제 무효화 처리 전담 인터페이스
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

## 5. 인프라 오케스트레이션 구성 규격 (Enterprise docker-compose.yml)
로컬 테스트 환경을 원스톱으로 구성하고, 차후 Kubernetes 환경(Deployment/StatefulSet)으로 격차 없이 안전하게 배포 이식하기 위해 정의된 선언형 프로덕션 스크립 명세이다.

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

# 관계형 데이터베이스 인프라 (PostgreSQL 17)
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

# 고성능 인메모리 분산 캐시 및 세션 클러스터 스토어 (Redis 7.2)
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

# 플랫폼 최외곽 진입점 인프라 레이어 (Quarkus 4.x Native Edge)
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

# OAuth 2.1 / OIDC 1.0 프로토콜 코어 처리 엔진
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

# 암호학적 JWT 서명 및 하이브리드 포스트 양자 암호(PQC) 전담 모듈
  idp-token:
    image: csr-idp/token-service:latest
    container_name: idp-token
    networks:
      - idp-internal-mesh
    environment:
      - VAULT_ADDR=http://idp-vault:8200
      - PQC_ENABLED=true
      - PQC_HYBRID_ALGORITHM=ML-DSA-65

# 생체인증 파서 및 리스크 인덱스 스코어링 분석 솔루션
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

## 6. 릴리즈 로드맵 및 단계별 마일스톤 (codespeak 가이드라인)
개발 프로세스는 총 5개의 메인 페이즈(Phase)로 분할되어 체계적으로 집행된다.

- **Phase 1: MVP 코어 및 아키텍처 인프라 안착 (1~3개월 차)**
  - `users` 및 `oauth_clients` 기본 PostgreSQL 데이터 모델 스키마 마이그레이션 적용 및 커넥션 풀 조율.
  - OAuth 2.1 Authorization Code + PKCE 인가 처리 로직 설계 및 임시 인가 코드 교환용 Redis 캐싱 알고리즘 검증.
  - Token Service 비대칭 암호키 기반 서명 API 기본 설계 단독 완료.
- **Phase 2: Passkey 생체인증 프로토콜 및 고급 보안 결합 (4~6개월 차)**
  - WebAuthn 챌린지 런타임 옵션 제공 모듈 및 외부 입력서(Attestation/Assertion) 바이너리 검증 해석 엔진 빌드.
  - RFC 6238 표준 기반 모바일 TOTP 검증 라이브러리 탑재 및 6자리 이메일 OTP 쓰로틀링(Throttling Counter) 핸들러 배치.
  - Audit Service 비동기 분산 수집 로그 적재 모듈 연결 완료.
- **Phase 3: 통합 관제 어드민 콘솔 및 연동 Federation 확장 (7~9개월 차)**
  - 입점 기업 담당자 및 서비스 연동 엔지니어를 위한 셀프 클라이언트 수동/자동 제어 대시보드 프로토타입 릴리즈.
  - 외부 소셜 IdP 공급자 다중 통합 연동 모듈(계정 연동 마스터 로직) 통합 빌드 수행.
- **Phase 4: 멀티 테넌시 확장 및 어댑티브 리스크 엔진 적재 (10~12개월 차)**
  - 단일 데이터베이스 및 Redis 레이어 인프라 상의 테넌트(Tenant) 식별자 완벽 격리 아키텍처 반영.
  - 접속 지오로케이션(Geo-IP), 불가능한 이동 속도(Impossible Travel), 캔버스 디바이스 핑거프린팅 스코어링 결합 분석 가동.
- **Phase 5: 포스트 양자 암호화(PQC) 하이브리드 네이티브 릴리즈 (차년도)**
  - 외부 네트워크 Ingress 인프라 구간에 대한 타원곡선 + ML-KEM-768 하이브리드 키 교환 알파 필드 테스트 집행.
  - Token Service 컴포넌트 하부에 ML-DSA-65 인터페이스 플러그인을 최종 주입하여 차세대 양자 내성 이중 서명 인프라 가동.

## 7. 아키텍처 장애 회복 및 고가용성 전략 (Resilience)
- **Circuit Breaker 격리 차단막 패턴**: MicroProfile Fault Tolerance 기술 명세 가이드를 Quarkus 엔진에 직접 바인딩하여, Audit Service나 부차적 로그 수집 파이프라인의 일시적 장애가 전체 통합 주 로그인 인증 세션을 오염시키고 중단하는 연쇄 고장 스파이럴(Cascading Failure) 현상을 전면 밀폐 격리 차단한다.
- **Graceful Shutdown 트랜잭션 안전 유예**: 컨테이너 인프라 무중단 롤링 배포 스케줄러 가동 중 중도 폐기 신호(SIGTERM)가 백엔드 서버에 전달되면, 연산 중이던 대형 토큰 암호화 트랜잭션의 파손 및 디스크 감사 로그 데이터 소실을 예방하기 위해 시스템 실제 물리 종료 프로세스를 최대 30초간 강제 유예 및 보존 제어한다.
- **비밀 데이터 실시간 무중단 로테이션**: 하드코딩 환경 변수를 전면 탈피하고, 데이터베이스 접속 비밀번호 및 비대칭 서명 마스터 프라이빗 키 인프라를 HashiCorp Vault 자격 증명 솔루션과 직결 동기화 가동한다. 주기적 크론 탭에 의해 90일 주기로 자격 증명이 인적 개입 없이 완전 자동 갱신되는 클라우드 네이티브 상시 무중단 비밀 보안 체계를 확립한다.
