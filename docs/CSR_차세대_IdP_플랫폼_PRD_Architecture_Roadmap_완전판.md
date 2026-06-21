# CSR 차세대 IdP 플랫폼 PRD + Architecture + Roadmap

## 1. Product Vision
기업 및 SaaS 환경을 위한 차세대 인증 플랫폼 구축

## 2. Product Goals
- OAuth2.1
- OIDC
- SSO
- Passkey
- MFA
- Multi Tenant

## 3. Target Customer
- SaaS 기업
- 제조업
- 금융
- 공공

## 4. Personas
### 관리자
### 개발자
### 일반 사용자

## 5. Functional Requirements
FR-001 사용자 관리
FR-002 OAuth Client 관리
FR-003 OIDC 로그인
FR-004 Passkey 등록
FR-005 MFA

## 6. Non Functional Requirements
99.9% SLA
수평 확장
감사 추적

## 7. Product Architecture
Gateway
Identity
Auth Core
Security
Token
Audit

## 8. Epic
### Identity Management
### Authentication
### Authorization
### Security
### Audit

## 9. User Stories
사용자는 Passkey로 로그인할 수 있다.
관리자는 OAuth Client를 생성할 수 있다.

## 10. MVP Scope
OAuth2.1
OIDC
JWT
SSO

## 11. Release Plan

### Phase 1
Identity
Auth
Token

### Phase 2
Passkey
MFA
Audit

### Phase 3
Social Login
Admin Console

### Phase 4
Multi Tenant
RBAC
ABAC
Risk Engine

### Phase 5
PQC

## 12. KPI
인증 성공률
응답시간
MAU
Tenant 수

## 13. Risks
OIDC 호환성
Passkey UX
PQC 표준 변화

## 14. Mitigation
표준 준수
자동화 테스트
보안 리뷰

## 15. Roadmap
2026 MVP
2027 Enterprise
2028 PQC Native

## 16. Success Criteria
Auth0 수준 기능 제공
Passkey First 전략 달성
