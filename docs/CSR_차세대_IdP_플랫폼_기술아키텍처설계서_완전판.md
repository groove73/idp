# CSR 차세대 IdP 플랫폼 기술 아키텍처 설계서

## 1. 문서 개요
본 문서는 CSR 차세대 IdP 플랫폼의 기술 아키텍처를 정의한다.

## 2. 목표
- OAuth2.1 Authorization Server
- OIDC Provider
- SSO
- Passkey(WebAuthn)
- MFA
- Step-Up Authentication
- Risk-Based Authentication
- PQC 대응

## 3. 기술 스택
- Java 25
- Quarkus 4.x
- Gradle Kotlin DSL
- PostgreSQL 17
- Redis
- gRPC
- Docker Compose

## 4. 논리 아키텍처
Gateway / Identity / Auth Core / Security / Token / Audit

## 5. 마이크로서비스 설계
### Gateway Service
API Gateway, Rate Limit, JWT Validation

### Identity Service
사용자, 권한, 조직, 소셜 로그인

### Auth Core Service
OAuth2.1, OIDC, SSO, Session

### Security Service
Passkey, MFA, Passwordless, Step-Up, Risk Engine

### Token Service
JWT, JWKS, Revocation, Rotation

### Audit Service
Audit Log, Security Event

## 6. 데이터 모델
### users
### roles
### permissions
### oauth_clients
### passkeys
### audit_logs

## 7. OAuth2.1 설계
Authorization Code + PKCE
Client Credentials
Device Flow

## 8. OIDC 설계
/.well-known/openid-configuration
/userinfo
/jwks

## 9. SSO 설계
중앙 세션 기반 인증

## 10. Passkey 설계
등록 → Challenge → Public Key 저장
인증 → Challenge → Signature 검증

## 11. MFA 설계
TOTP
Email OTP
Backup Code

## 12. Step-Up Authentication
LOA1
LOA2
LOA3

## 13. Risk-Based Authentication
IP
Geo Location
Device Fingerprint
Behavior Analysis

## 14. JWT 설계
Access Token 15분
Refresh Token 30일

## 15. PQC 설계
ML-KEM
ML-DSA
Hybrid Signature

## 16. gRPC 인터페이스
UserService
SecurityService
TokenService

## 17. Docker Compose 배포
gateway
identity
auth-core
security
token
audit
postgres
redis

## 18. 모니터링
OpenTelemetry
Prometheus
Grafana

## 19. 보안 고려사항
Argon2id
Secret Rotation
TLS

## 20. 장애 대응 전략
Retry
Circuit Breaker
Graceful Shutdown

## 21. 확장 전략
SCIM 2.0
Dynamic Client Registration
Kubernetes 전환

## 22. 결론
Auth0 수준 기능과 Passkey First, PQC Ready 전략을 구현한다.
