# 👤 Identity Service (SVC-002)

Identity Service는 CSR 차세대 IdP 플랫폼의 핵심 마이크로서비스로, 사용자 신원 정보(Identity) 통합 관리, RBAC/ABAC 권한 제어, 외부 소셜 계정 연동(Account Linking) 및 엔터프라이즈 프로비저닝을 위한 SCIM 2.0 규격을 제공합니다.

---

## 🚀 주요 기능 (Core Features)

1. **고안전성 비밀번호 보안 (Argon2id)**
   - OWASP 컴플라이언스 권장 파라미터 적용 (`m=65536` (64MB), `t=3`, `p=4`)
   - Bouncy Castle 기반의 순수 자바 고속 단방향 암호 해싱 처리

2. **RBAC & ABAC 정책 매핑**
   - **RBAC**: 사용자 역할(Role) 할당 및 권한 관리
   - **ABAC**: 부서(Department), 지역(Region) 등 사용자 속성(Attribute) 정보와 결합한 세분화된 접근 제어 및 실시간 권한 대조 검증

3. **계정 통합 연동 허브 (Identity Federation)**
   - Google, Apple 등 외부 소셜 IdP 공급자 계정과 연동할 수 있는 계정 연동(Account Linking) 허브 기능

4. **SCIM 2.0 표준 API 내장**
   - 엔터프라이즈 고객의 HR 시스템 등과 유기적인 사용자 정보 동기화를 지원하기 위한 RFC 7643/RFC 7644 표준 스펙 (`/scim/v2/Users`) 탑재

---

## 🛠 기술 스택 (Tech Stack)

- **Language**: Java 25
- **Framework**: Quarkus 4.x (REST, Jackson, Hibernate ORM with Panache)
- **Database**: PostgreSQL 17 (Production/Dev), H2 Database (Test Profile)
- **Security & Crypto**: Bouncy Castle (Argon2id implementation)

---

## 🔌 API 명세 (API Specification)

### 1. User Profile Management (`/users`)
- **POST `/users`**: 신규 사용자 등록 (Argon2id 패스워드 암호화 적용)
  - *Request Body*: `{"email": "user@example.com", "password": "securePassword123!"}`
- **GET `/users/{id}`**: ID 기준 사용자 정보 검색
- **GET `/users/email/{email}`**: 이메일 기준 사용자 정보 검색
- **PUT `/users/{id}`**: 사용자 메타데이터 및 상태 업데이트
- **DELETE `/users/{id}`**: 사용자 계정 삭제

### 2. RBAC & ABAC (`/rbac`)
- **POST `/rbac/roles`**: 새로운 역할 생성 (`{"name": "ADMIN", "description": "Administrator Role"}`)
- **GET `/rbac/roles`**: 전체 역할 목록 조회
- **POST `/rbac/users/{userId}/roles`**: 사용자에게 역할 부여 (`{"roleName": "ADMIN"}`)
- **DELETE `/rbac/users/{userId}/roles/{roleName}`**: 사용자의 역할 박탈
- **POST `/rbac/users/{userId}/attributes`**: ABAC 속성 저장 (`{"key": "department", "value": "engineering"}`)
- **GET `/rbac/users/{userId}/check-permission`**: 실시간 권한 및 속성 검증
  - *Query Parameters*: `?role=ADMIN&attrKey=department&attrValue=engineering`
  - *Response*: `{"allowed": true}`

### 3. Identity Federation (`/social`)
- **POST `/social/link`**: 소셜 공급자 계정과 로컬 사용자 계정 연결
  - *Request Body*: `{"userId": "<UUID>", "provider": "google", "providerUserId": "google-user-12345"}`
- **GET `/social/users/{userId}`**: 사용자에 연결된 모든 소셜 계정 목록 조회
- **POST `/social/login`**: 연동된 소셜 계정 기반 로그인 처리 및 사용자 매칭

### 4. SCIM 2.0 Provisioning (`/scim/v2/Users`)
- **GET `/scim/v2/Users`**: SCIM 사용자 목록 및 필터링 검색 (`?filter=userName eq "user@example.com"`)
- **GET `/scim/v2/Users/{id}`**: 특정 SCIM 사용자 상세 정보 조회
- **POST `/scim/v2/Users`**: SCIM 규격 기반 신규 사용자 생성
- **PUT `/scim/v2/Users/{id}`**: SCIM 규격 기반 사용자 정보 전체 수정/교체
- **DELETE `/scim/v2/Users/{id}`**: SCIM 사용자 삭제

---

## 🏃 실행 및 테스트 방법 (How to Run & Test)

### 1. 사전 환경 구성 (PostgreSQL & Redis 기동)
개발/운영 모드 실행을 위해 root 폴더의 `docker-compose.yml`을 사용하여 데이터베이스와 캐시 서버를 기동합니다.
```bash
# 프로젝트 root 경로에서 실행
docker compose up -d idp-postgres idp-redis
```

### 2. 서비스 기동 방법
Quarkus Dev Mode를 사용하여 Identity Service를 기동합니다. (기본 포트: `8081`)
```bash
# 프로젝트 root 경로에서 실행
./gradlew :identity:quarkusDev
```

### 3. 테스트 실행 방법
JUnit 5와 H2 인메모리 데이터베이스를 통해 외부 인프라(PostgreSQL, Redis) 의존성 없이 독립적으로 테스트를 검증할 수 있습니다.
```bash
# 프로젝트 root 경로에서 실행
./gradlew :identity:test
```

### 4. API 통합 검증 스크립트 실행
서비스가 실행 중인 상태(`8081` 포트 활성화)에서 다음 스크립트를 사용하여 사용자 생성, RBAC/ABAC 매핑, Account Linking, SCIM 2.0 규격까지의 통합 검증을 진행할 수 있습니다.
```bash
# 프로젝트 root 경로에서 실행
./identity/test-endpoints.sh
```
스크립트는 순차적으로 cURL 요청을 전달하며, 성공 시 녹색 체크 기호(`✓`)와 함께 API 결과값을 터미널에 출력합니다.
