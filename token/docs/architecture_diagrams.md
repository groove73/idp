# Token Service Architecture Diagrams

이 문서는 **Token Service**의 핵심 컴포넌트 구조(클래스 다이어그램) 및 주요 런타임 상호작용(시퀀스 다이어그램)을 시각화합니다.

---

## 1. 클래스 다이어그램 (Class Diagram)

Token Service는 Quarkus 의존성 주입(CDI)을 통해 암호화 엔진(`CryptoAgilityCore`), Redis 캐시 커넥터, 그리고 REST/gRPC 진입점을 유기적으로 바인딩합니다.

```mermaid
classDiagram
    class JwksResource {
        -CryptoAgilityCore cryptoAgilityCore
        +getJwks() Map
        +getWellKnownJwks() Map
        -buildJwks() Map
    }

    class TokenInternalServiceImpl {
        -CryptoAgilityCore cryptoAgilityCore
        -ValueCommands~String, String~ valueCommands
        +issueInternalTokens(TokenIssuanceRequest, StreamObserver) void
        +invalidateUserSessions(SessionInvalidateRequest, StreamObserver) void
    }

    class CryptoAgilityCore {
        -boolean pqcEnabled
        -String pqcAlgorithm
        -KeyPair rsaKeyPair
        -KeyPair mldsaKeyPair
        -String rsaKeyId
        -String mldsaKeyId
        +init() void
        +issueAccessToken(String, String, List, long) String
        +issueRefreshToken(String, String, List, long) String
        -signMldsa(byte[]) byte[]
        +verifyMldsa(byte[], byte[]) boolean
    }

    class TokenInternalServiceImplBase {
        <<Abstract gRPC Stub>>
    }

    TokenInternalServiceImpl --|> TokenInternalServiceImplBase : Extends
    TokenInternalServiceImpl --> CryptoAgilityCore : Uses
    JwksResource --> CryptoAgilityCore : Uses
```

---

## 2. 시퀀스 다이어그램 (Sequence Diagram)

### 토큰 발행 및 PQC 하이브리드 이중 서명 시퀀스
인증 완료 후 내부 `Auth Core Service`가 gRPC를 통해 토큰 발행을 요청할 때 수행되는 비즈니스 로직 및 서명 파이프라인 흐름입니다.

```mermaid
sequenceDiagram
    autonumber
    participant AuthCore as Auth Core Service (Client)
    participant GrpcImpl as TokenInternalServiceImpl
    participant Redis as Redis (Session Store)
    participant Crypto as CryptoAgilityCore

    AuthCore->>GrpcImpl: IssueInternalTokens(userId, clientId, scopes)
    
    rect rgb(240, 248, 255)
        Note over GrpcImpl, Redis: 1. 세션 만료 여부 확인 (RTR & 블랙리스트)
        GrpcImpl->>Redis: GET "revoked:user:{userId}"
        Redis-->>GrpcImpl: return (null / reasonCode)
    end

    alt 만료/무효화된 세션인 경우
        GrpcImpl-->>AuthCore: return ERROR (PERMISSION_DENIED)
    else 유효한 세션인 경우
        rect rgb(245, 245, 245)
            Note over GrpcImpl, Crypto: 2. PQC 하이브리드 JWT 생성 및 이중 서명
            GrpcImpl->>Crypto: issueAccessToken(userId, clientId, scopes, ttl)
            
            opt PQC Enabled (ML-DSA-65)
                Crypto->>Crypto: Sign JWT claims with ML-DSA Private Key
                Crypto->>Crypto: Insert ML-DSA signature as 'pqc_sig' in JWS Header
            end
            
            Crypto->>Crypto: Sign JWS (Header + Payload) with RSA Private Key (RS256)
            Crypto-->>GrpcImpl: return Access Token (Serialized JWT)
        end

        GrpcImpl->>Crypto: issueRefreshToken(userId, clientId, scopes, ttl)
        Crypto-->>GrpcImpl: return Refresh Token (Standard RS256 JWT)

        GrpcImpl-->>AuthCore: return TokenIssuanceResponse(accessToken, refreshToken, expiresIn)
    end
```

### 세션 강제 무효화 및 회수 시퀀스
사용자의 로그아웃 요청 또는 시스템 이상 징후 감지 시 세션을 무효화하는 흐름입니다.

```mermaid
sequenceDiagram
    autonumber
    participant AuthCore as Auth Core / Security Service
    participant GrpcImpl as TokenInternalServiceImpl
    participant Redis as Redis (Session Store)

    AuthCore->>GrpcImpl: InvalidateUserSessions(userId, reasonCode)
    GrpcImpl->>Redis: SETEX "revoked:user:{userId}" TTL=30days (reasonCode)
    Redis-->>GrpcImpl: Ack
    GrpcImpl-->>AuthCore: return SessionInvalidateResponse(success=true)
```
