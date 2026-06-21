# Auth-Core 서비스 다이어그램 정의서

`auth-core` 마이크로서비스의 내부 구조를 설명하는 클래스 다이어그램과 OAuth 2.1 인가(Authorization Code) 흐름을 설명하는 시퀀스 다이어그램입니다.

---

## 1. 클래스 다이어그램 (Class Diagram)

`auth-core` 모듈 내 주요 구성요소 간의 관계 및 의존성을 나타냅니다.

```mermaid
classDiagram
    direction TB

    %% REST Resources (API Endpoints)
    class AuthorizationResource {
        +authorize(clientId, redirectUri, scope, state, codeChallenge, codeChallengeMethod, headers) Response
        +handleLogin(email, password, clientId, redirectUri, scope, state, codeChallenge) Response
        -redirectToClient(redirectUri, code, state) Response
        -renderLoginPage(clientId, redirectUri, scope, state, codeChallenge, error) String
    }

    class TokenResource {
        +token(grantType, clientId, code, redirectUri, codeVerifier, clientSecret, scope) Response
        -errorResponse(error, description) Response
        -verifyPkce(codeVerifier, codeChallenge) boolean
    }

    class UserInfoResource {
        %% OIDC UserInfo Endpoint
    }

    class OidcDiscoveryResource {
        %% OIDC Discovery Endpoint
    }

    %% Business Services
    class AuthCodeStore {
        -valueCommands ValueCommands
        +generateAndSaveCode(userId, clientId, redirectUri, codeChallenge) String
        +consumeCode(code) JsonObject
    }

    class SsoSessionManager {
        -valueCommands ValueCommands
        -SESSION_TTL long
        +createSession(userId) String
        +getUserIdFromSession(sessionId) String
        +invalidateSession(sessionId) void
    }

    %% Integration Clients
    class TokenServiceClient {
        -tokenService TokenInternalServiceBlockingStub
        +issueTokens(userId, clientId, scopes) TokenIssuanceResponse
    }

    %% JPA/Hibernate Panache Entities
    class User {
        +userId UUID
        +email String
        +passwordHash String
        +status String
        +createdAt OffsetDateTime
        +updatedAt OffsetDateTime
        +findByEmail(email) User$
    }

    class OAuthClient {
        +clientId String
        +clientSecretHash String
        +clientName String
        +redirectUris String[]
        +allowedScopes String[]
        +tokenSettings String
        +createdAt OffsetDateTime
        +findById(clientId) OAuthClient$
    }

    %% Relationships
    AuthorizationResource --> AuthCodeStore : Uses
    AuthorizationResource --> SsoSessionManager : Uses
    AuthorizationResource --> OAuthClient : Queries
    AuthorizationResource --> User : Queries

    TokenResource --> AuthCodeStore : Uses
    TokenResource --> TokenServiceClient : Uses
    TokenResource --> OAuthClient : Queries

    AuthCodeStore ..> Redis : Stores auth_code
    SsoSessionManager ..> Redis : Stores sso_session

    TokenServiceClient ..> TokenService_gRPC : Requests Token Issuance
```

---

## 2. 시퀀스 다이어그램 (Sequence Diagram)

OAuth 2.1 Authorization Code Flow with PKCE 시나리오 하에서 구성요소들이 상호작용하는 흐름입니다.

```mermaid
sequenceDiagram
    autonumber
    actor User as 사용자 (Resource Owner)
    actor Client as 클라이언트 앱
    participant AuthCore as Auth-Core 서비스
    participant DB as PostgreSQL
    participant Redis as Redis (Session/Code)
    participant TokenSvc as Token 서비스 (gRPC)

    %% Step 1: Authorization Code Request & Login Form
    rect rgb(20, 30, 45)
        Note over User, AuthCore: 1. 인가 코드 요청 및 로그인 폼 렌더링
        Client->>AuthCore: GET /authorize?client_id=...&code_challenge=...
        AuthCore->>DB: Client ID & Redirect URI 검증
        DB-->>AuthCore: 검증 성공
        AuthCore->>Redis: __Host-IdP-Session 세션 존재 여부 조회
        Redis-->>AuthCore: 세션 없음 (미인증)
        AuthCore-->>Client: HTML 로그인 화면 응답 (200 OK)
        Client-->>User: 로그인 화면 표출
    end

    %% Step 2: User Authentication & Auth Code Generation
    rect rgb(30, 40, 55)
        Note over User, AuthCore: 2. 사용자 로그인 및 인가 코드 생성
        User->>Client: 이메일 & 패스워드 입력 및 제출
        Client->>AuthCore: POST /authorize (Form Data)
        AuthCore->>DB: 사용자 정보 조회 및 패스워드 확인
        DB-->>AuthCore: 인증 성공
        AuthCore->>Redis: SSO 세션 신규 생성 및 적재
        AuthCore->>Redis: 인가 코드 정보 생성 및 적재 (TTL 1분)
        AuthCore-->>Client: Redirect to callback URI + code (303 See Other, Set-Cookie)
    end

    %% Step 3: Exchange Authorization Code for Access Token
    rect rgb(20, 40, 30)
        Note over Client, TokenSvc: 3. 인가 코드로 Access Token 교환
        Client->>AuthCore: POST /token (grant_type=authorization_code & code_verifier=...)
        AuthCore->>Redis: 인가 코드 검증 및 즉시 소모 (Replay 방지)
        Redis-->>AuthCore: 인가 코드 데이터 반환
        AuthCore->>AuthCore: PKCE 검증 (verifier 해시 값 == challenge 값)
        AuthCore->>TokenSvc: Token 발급 요청 (gRPC)
        TokenSvc-->>AuthCore: Access Token & Refresh Token 응답
        AuthCore-->>Client: 토큰 정보 반환 (200 OK, JSON)
    end
```
