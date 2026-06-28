# Token Service

CSR 차세대 IdP 플랫폼의 핵심 **토큰 전담 마이크로서비스(Token Service)** 입니다.
전통적인 비대칭 암호화 키 방식(RS256)과 차세대 양자 내성 암호 알고리즘(ML-DSA-65, Dilithium)을 결합한 **하이브리드 이중 서명(PQC Hybrid Signature)** 체계를 기반으로 JWT의 발급, 서명, 로테이션(JWKS), 세션 무효화 처리를 수행합니다.

---

## 핵심 기능 (Key Features)

1. **하이브리드 JWT 발급 및 서명 (RS256 + ML-DSA-65)**
   - Access Token: 유효기간 15분. 전통적인 RS256 서명과 더불어, PQC가 활성화되었을 때 ML-DSA-65로 JWT Payload를 2차 서명한 값(`pqc_sig`)을 JWS 헤더에 탑재합니다.
   - Refresh Token: 유효기간 30일. DB 조회 오버헤드를 유발하지 않도록 자체 검증 가능한 대칭/비대칭 서명 구조의 JWT 형식으로 교부합니다.
2. **JWT 오디언스(Audience) 클레임 대응**
   - 발급되는 Access Token 및 Refresh Token 내부 `aud` 필드에 클라이언트 설정에 지정된 다중 오디언스 정보를 정확히 주입하여 발급합니다.
3. **gRPC 핸들러 비동기 스레드 최적화 (Vert.x executeBlocking)**
   - Redis 조회 등의 동기 차단(Blocking) 작업 시 gRPC Netty 이벤트 루프 스레드(`vert.x-eventloop-thread-0`)의 잠김을 방지하기 위해, Vert.x의 `executeBlocking` API를 연동하여 강제적으로 워커 스레드 풀에서 비동기 처리되도록 구현을 최적화했습니다.
4. **JWKS (JSON Web Key Set) 서버**
   - 타 마이크로서비스(Gateway, Auth Core 등)가 JWT 서명을 즉시 검증할 수 있도록 `/jwks` 및 `/.well-known/jwks.json` 규격의 REST API 엔드포인트를 노출합니다.
5. **gRPC 내부 서비스 인터페이스**
   - `TokenInternalService` 프로토콜 스펙을 구현하여 타 서비스 간 초고속 내부 통신(mTLS)을 지원합니다.

---

## 서비스 기동 및 테스트 방법 (Run & Test Guide)

### 1. 사전 요구사항
- **Java**: JDK 24 이상 설치 및 `JAVA_HOME` 설정
- **Gradle**: Gradle 8.x 이상 (프로젝트 루트의 `./gradlew` 래퍼 권장)

---

### 2. 서비스 기동 방법 (Running the Service)

#### 개발 모드 기동 (Quarkus Dev Mode)
핫 리로딩 및 개발자 콘솔이 활성화된 상태로 개발 서버를 구동합니다:
```bash
./gradlew :token:quarkusDev
```
- **REST API 포트**: `http://localhost:8084`
- **gRPC 서버 포트**: `localhost:9003`

#### 프로덕션 패키징 및 실행 (Production Build)
```bash
./gradlew :token:build
java -jar token/build/quarkus-app/quarkus-run.jar
```

---

### 3. 테스트 방법 (Testing the Service)

#### A. 자동화된 유닛 테스트 실행 (JUnit & Mockito)
```bash
./gradlew :token:test
```

#### B. 통합 엔드포인트 수동 테스트 (Shell Script)
```bash
./token/test-endpoints.sh
```

---

## 설정 파일 (`application.yaml`)

```yaml
quarkus:
  http:
    port: 8084
  grpc:
    server:
      port: 9003
  redis:
    devservices:
      enabled: false
    hosts: redis://localhost:6379

pqc:
  enabled: true
  hybrid:
    algorithm: ML-DSA-65
```

---

## gRPC 인터페이스 사양 (`internal_services.proto`)

```protobuf
service TokenInternalService {
  // 사용자의 고유 컨텍스트 기반 Access/Refresh 토큰 묶음 발행
  rpc IssueInternalTokens (TokenIssuanceRequest) returns (TokenIssuanceResponse);
  
  // 특정 사용자의 세션 즉각 블랙리스트 처리 및 무효화
  rpc InvalidateUserSessions (SessionInvalidateRequest) returns (SessionInvalidateResponse);
}
```
- **토큰 발행 요청 파라미터**: `user_id`, `client_id`, `scopes`, `audiences`
- **세션 무효화 요청 파라미터**: `user_id`, `reason_code`
